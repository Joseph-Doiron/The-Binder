// =============================================================================
// TESTS — app/api/admin/ai-usage/route.ts
// =============================================================================
// Verifies GET /api/admin/ai-usage:
//   - Returns 403 when the caller is not an admin
//   - Defaults to 7 days when no `days` param is provided
//   - Accepts ?days=7, ?days=30, ?days=90
//   - Falls back to 7 days for an unsupported value
//   - Returns one point per day in the range, oldest first
//   - Fills zeros for days with no DB rows
//   - Merges real DB rows into the date range
//   - Returns 500 when the DB query fails
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockIsCurrentUserAdmin, mockOrder } = vi.hoisted(() => ({
  mockIsCurrentUserAdmin: vi.fn(),
  mockOrder: vi.fn(),
}));

vi.mock('@/lib/admin', () => ({
  isCurrentUserAdmin: mockIsCurrentUserAdmin,
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: () => ({
      select: () => ({
        gte: () => ({
          lte: () => ({
            order: mockOrder,
          }),
        }),
      }),
    }),
  })),
}));

import { GET } from '@/app/api/admin/ai-usage/route';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRequest(days?: number): NextRequest {
  const url =
    days !== undefined
      ? `http://localhost/api/admin/ai-usage?days=${days}`
      : 'http://localhost/api/admin/ai-usage';
  return new NextRequest(url);
}

describe('GET /api/admin/ai-usage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsCurrentUserAdmin.mockResolvedValue(true);
    mockOrder.mockResolvedValue({ data: [], error: null });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // ── Auth ──────────────────────────────────────────────────────────────────

  it('returns 403 when the caller is not an admin', async () => {
    mockIsCurrentUserAdmin.mockResolvedValue(false);
    const res = await GET(makeRequest(7));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe('Forbidden');
  });

  // ── Days parameter ────────────────────────────────────────────────────────

  it('returns 7 points when no days param is provided', async () => {
    const res = await GET(makeRequest());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveLength(7);
  });

  it('returns 7 points for ?days=7', async () => {
    const res = await GET(makeRequest(7));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveLength(7);
  });

  it('returns 30 points for ?days=30', async () => {
    const res = await GET(makeRequest(30));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveLength(30);
  });

  it('returns 90 points for ?days=90', async () => {
    const res = await GET(makeRequest(90));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveLength(90);
  });

  it('falls back to 7 points for an unsupported days value', async () => {
    const res = await GET(makeRequest(14));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveLength(7);
  });

  // ── Date range & zero-fill ────────────────────────────────────────────────

  it('returns points in ascending date order', async () => {
    const res = await GET(makeRequest(7));
    const body: { date: string }[] = await res.json();
    const dates = body.map((p) => p.date);
    expect(dates).toEqual([...dates].sort());
  });

  it('fills zeros for days with no DB rows', async () => {
    mockOrder.mockResolvedValue({ data: [], error: null });
    const res = await GET(makeRequest(7));
    const body: { images_sent: number; cards_matched: number }[] = await res.json();
    expect(body.every((p) => p.images_sent === 0 && p.cards_matched === 0)).toBe(true);
  });

  it('merges DB rows into the date range', async () => {
    const today = new Date().toISOString().slice(0, 10);
    mockOrder.mockResolvedValue({
      data: [{ date: today, total_count: 12, cards_matched: 8 }],
      error: null,
    });
    const res = await GET(makeRequest(7));
    const body: { date: string; images_sent: number; cards_matched: number }[] = await res.json();
    const todayPoint = body.find((p) => p.date === today);
    expect(todayPoint).toBeDefined();
    expect(todayPoint?.images_sent).toBe(12);
    expect(todayPoint?.cards_matched).toBe(8);
    // All other days should still be zero
    const otherPoints = body.filter((p) => p.date !== today);
    expect(otherPoints.every((p) => p.images_sent === 0)).toBe(true);
  });

  it('returns points with the correct shape', async () => {
    const res = await GET(makeRequest(7));
    const body: unknown[] = await res.json();
    for (const point of body) {
      expect(point).toMatchObject({
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        images_sent: expect.any(Number),
        cards_matched: expect.any(Number),
      });
    }
  });

  // ── Error handling ────────────────────────────────────────────────────────

  it('returns 500 when the DB query fails', async () => {
    mockOrder.mockResolvedValue({ data: null, error: { message: 'connection refused' } });
    const res = await GET(makeRequest(7));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe('Internal Server Error');
  });
});
