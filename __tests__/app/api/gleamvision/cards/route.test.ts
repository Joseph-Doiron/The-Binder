// =============================================================================
// TESTS — app/api/gleamvision/cards/route.ts
// =============================================================================
// Verifies GET /api/gleamvision/cards:
//   - Returns 401 when the user is not signed in
//   - Returns 503 when GleamVision is unreachable
//   - Returns 200 with GleamVisionCardResult[] for any authenticated user
//   - Forwards query params to searchCards
//
// Supabase server client and lib/ai/gleamvision are mocked — no real calls.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetAuthenticatedUserId, mockIsAvailable, mockSearchCards } = vi.hoisted(() => {
  const mockGetAuthenticatedUserId = vi.fn();
  const mockIsAvailable = vi.fn();
  const mockSearchCards = vi.fn();
  return { mockGetAuthenticatedUserId, mockIsAvailable, mockSearchCards };
});

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseClient: vi.fn(async () => ({
    from: vi.fn(),
    auth: { getUser: vi.fn() },
  })),
}));

vi.mock('@/lib/auth', () => ({
  getAuthenticatedUserId: mockGetAuthenticatedUserId,
}));

vi.mock('@/lib/ai/gleamvision', () => ({
  isAvailable: mockIsAvailable,
  searchCards: mockSearchCards,
}));

import { GET } from '@/app/api/gleamvision/cards/route';
import type { GleamVisionCardResult } from '@/types';

const MOCK_CARDS: GleamVisionCardResult[] = [
  {
    card_id: 'base1-12',
    name: 'Ninetales',
    set_id: 'base1',
    number: '12',
    supertype: 'Pokémon',
    subtypes: ['Stage 1'],
    rarity: 'Rare Holo',
    types: ['Fire'],
    images: {
      small: 'https://assets.tcgdex.net/en/base/base1/12/low.png',
      large: 'https://assets.tcgdex.net/en/base/base1/12/high.png',
    },
  },
];

function makeRequest(params: Record<string, string> = {}): NextRequest {
  const url = new URL('http://localhost:3000/api/gleamvision/cards');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return new NextRequest(url);
}

describe('GET /api/gleamvision/cards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAuthenticatedUserId.mockResolvedValue(123);
    mockIsAvailable.mockResolvedValue(true);
    mockSearchCards.mockResolvedValue(MOCK_CARDS);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // ---------------------------------------------------------------------------
  // Authentication
  // ---------------------------------------------------------------------------

  it('returns 401 when no user is signed in', async () => {
    mockGetAuthenticatedUserId.mockResolvedValue(null);
    const res = await GET(makeRequest());
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('Unauthorized');
    expect(body.statusCode).toBe(401);
  });

  // ---------------------------------------------------------------------------
  // Availability
  // ---------------------------------------------------------------------------

  it('returns 503 when GleamVision is offline', async () => {
    mockIsAvailable.mockResolvedValue(false);
    const res = await GET(makeRequest());
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toBe('Service Unavailable');
    expect(body.statusCode).toBe(503);
  });

  // ---------------------------------------------------------------------------
  // Success
  // ---------------------------------------------------------------------------

  it('returns 200 with GleamVisionCardResult[] for an authenticated user', async () => {
    const res = await GET(makeRequest({ name: 'Ninetales' }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toEqual(MOCK_CARDS);
  });

  it('forwards all query params to searchCards', async () => {
    await GET(makeRequest({ name: 'Ninetales', set: 'base1' }));
    expect(mockSearchCards).toHaveBeenCalledWith({ name: 'Ninetales', set: 'base1' });
  });

  it('returns 200 with an empty array when searchCards returns nothing', async () => {
    mockSearchCards.mockResolvedValue([]);
    const res = await GET(makeRequest({ name: 'unknowncard' }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toEqual([]);
  });

  // ---------------------------------------------------------------------------
  // Error handling
  // ---------------------------------------------------------------------------

  it('returns 500 when searchCards throws', async () => {
    mockSearchCards.mockRejectedValue(new Error('upstream failure'));
    const res = await GET(makeRequest({ name: 'Pikachu' }));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe('Internal Server Error');
    expect(body.statusCode).toBe(500);
  });
});
