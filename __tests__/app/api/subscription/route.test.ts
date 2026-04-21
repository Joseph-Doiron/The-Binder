// =============================================================================
// TESTS — app/api/subscription/route.ts
// =============================================================================
// Verifies:
//   GET /api/subscription — returns the authenticated user's current tier
//
// The POST handler has been removed. Tier updates are handled exclusively
// via the Stripe webhook (/api/webhooks/stripe).
//
// Supabase server client is mocked — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

// AI-assisted: vi.hoisted() keeps mock references available after vi.mock() hoisting
const { mockFromSubscription, mockGetAuthenticatedUserId } = vi.hoisted(() => {
  const mockFromSubscription = vi.fn();
  const mockGetAuthenticatedUserId = vi.fn();
  return { mockFromSubscription, mockGetAuthenticatedUserId };
});

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseClient: vi.fn(async () => ({
    auth: {},
    from: (table: string) => {
      if (table === 'Subscription') return mockFromSubscription();
      throw new Error(`Unexpected table in test mock: ${table}`);
    },
  })),
}));

vi.mock('@/lib/auth', () => ({
  getAuthenticatedUserId: mockGetAuthenticatedUserId,
}));

import { GET } from '@/app/api/subscription/route';

// ---------------------------------------------------------------------------
// Chain builder helpers
// ---------------------------------------------------------------------------

function selectEqSingle(data: unknown, error: unknown = null) {
  const single = vi.fn().mockResolvedValue({ data, error });
  const eq = vi.fn(() => ({ single }));
  const select = vi.fn(() => ({ eq }));
  return { select };
}

// ---------------------------------------------------------------------------
// Default happy-path values
// ---------------------------------------------------------------------------

const FREE_SUBSCRIPTION = { tier: 'free' };
const AUTHENTICATED_USER_ID = 42;
const PREMIUM_SUBSCRIPTION = { tier: 'premium' };
const NO_ROWS = { code: 'PGRST116', message: 'No rows found' };

// ===========================================================================
// GET /api/subscription
// ===========================================================================

describe('GET /api/subscription', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAuthenticatedUserId.mockResolvedValue(AUTHENTICATED_USER_ID);
    mockFromSubscription.mockReturnValue(selectEqSingle(FREE_SUBSCRIPTION));
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when the user is not authenticated', async () => {
    mockGetAuthenticatedUserId.mockResolvedValue(null);
    const res = await GET(new NextRequest('http://localhost/api/subscription'));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.statusCode).toBe(401);
  });

  it('returns 200 with tier: free when no subscription record exists', async () => {
    mockFromSubscription.mockReturnValue(selectEqSingle(null, NO_ROWS));
    const res = await GET(new NextRequest('http://localhost/api/subscription'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.tier).toBe('free');
  });

  it('returns 200 with the stored tier when a subscription record exists', async () => {
    mockFromSubscription.mockReturnValue(selectEqSingle(PREMIUM_SUBSCRIPTION));
    const res = await GET(new NextRequest('http://localhost/api/subscription'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.tier).toBe('premium');
  });

  it('returns 500 on an unexpected subscription query error', async () => {
    mockFromSubscription.mockReturnValue(
      selectEqSingle(null, { code: 'UNEXPECTED', message: 'db error' })
    );
    const res = await GET(new NextRequest('http://localhost/api/subscription'));
    expect(res.status).toBe(500);
  });
});
