// =============================================================================
// TESTS — app/api/status/route.ts
// =============================================================================
// Verifies GET /api/status returns the correct aiAvailable flag based on
// whether GleamVision is reachable.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockIsAvailable } = vi.hoisted(() => ({
  mockIsAvailable: vi.fn(),
}));

vi.mock('@/lib/ai/gleamvision', () => ({
  isAvailable: mockIsAvailable,
}));

import { GET } from '@/app/api/status/route';

describe('GET /api/status', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('returns 200 with aiAvailable: true when GleamVision is reachable', async () => {
    mockIsAvailable.mockResolvedValue(true);
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.aiAvailable).toBe(true);
  });

  it('returns 200 with aiAvailable: false when GleamVision is offline', async () => {
    mockIsAvailable.mockResolvedValue(false);
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.aiAvailable).toBe(false);
  });
});
