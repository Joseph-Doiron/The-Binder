// =============================================================================
// TESTS — app/api/cards/search/yugioh/route.ts
// =============================================================================
// Verifies GET /api/cards/search/yugioh:
//   - Validates the required `q` query parameter
//   - Delegates to the yugioh adapter
//   - Returns a cached result on repeated identical queries
//   - Re-fetches after the cache TTL has expired
//   - Returns ApiError shapes on failure
//
// The adapter is mocked via vi.mock — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

// Mock the adapter before importing the route so the route picks up the mock
vi.mock('@/lib/tcg-apis/yugioh', () => ({
  searchYugiohCards: vi.fn(),
}));

import { GET, clearSearchCache } from '@/app/api/cards/search/yugioh/route';
import { searchYugiohCards } from '@/lib/tcg-apis/yugioh';
import type { ExternalCard } from '@/types';

const mockSearchYugiohCards = vi.mocked(searchYugiohCards);

// A minimal normalised card returned by the mocked adapter
const MOCK_CARD: ExternalCard = {
  id: '89631139',
  name: 'Blue-Eyes White Dragon',
  game: 'yugioh',
  type: 'Normal Monster',
  description: 'This legendary dragon is a powerful engine of destruction.',
  imageUrl: 'https://images.ygoprodeck.com/images/cards/89631139.jpg',
  setName: 'Legend of Blue Eyes White Dragon',
  setCode: 'LOB-EN001',
  cardNumber: 'LOB-EN001',
  attributes: { atk: 3000, def: 2500, level: 8, race: 'Dragon' },
};

function makeRequest(searchParams: Record<string, string> = {}) {
  const url = new URL('http://localhost:3000/api/cards/search/yugioh');
  for (const [key, value] of Object.entries(searchParams)) {
    url.searchParams.set(key, value);
  }
  return new NextRequest(url);
}

describe('GET /api/cards/search/yugioh', () => {
  beforeEach(() => {
    clearSearchCache();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ---------------------------------------------------------------------------
  // Input validation
  // ---------------------------------------------------------------------------

  it('returns 400 ApiError when `q` param is missing', async () => {
    const res = await GET(makeRequest());
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.statusCode).toBe(400);
  });

  it('returns 400 ApiError when `q` param is an empty string', async () => {
    const res = await GET(makeRequest({ q: '   ' }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.statusCode).toBe(400);
  });

  it('returns 400 ApiError when `page` has non-numeric suffixes', async () => {
    const res = await GET(makeRequest({ q: 'blue-eyes', page: '1abc' }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toBe('Query param page must be a positive integer');
  });

  it('returns 400 ApiError when `page` is zero', async () => {
    const res = await GET(makeRequest({ q: 'blue-eyes', page: '0' }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toBe('Query param page must be a positive integer');
  });

  // ---------------------------------------------------------------------------
  // Successful response
  // ---------------------------------------------------------------------------

  it('returns 200 ApiResponse<ExternalCard[]> with data from the adapter', async () => {
    mockSearchYugiohCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    const res = await GET(makeRequest({ q: 'blue-eyes' }));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.cards).toHaveLength(1);
    expect(body.data.cards[0].id).toBe('89631139');
    expect(body.data.cards[0].game).toBe('yugioh');
  });

  it('passes the query string to the adapter', async () => {
    mockSearchYugiohCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    await GET(makeRequest({ q: 'blue-eyes' }));

    expect(mockSearchYugiohCards).toHaveBeenCalledWith('blue-eyes', 1);
  });

  it('returns an empty data array when adapter returns no results', async () => {
    mockSearchYugiohCards.mockResolvedValue({ cards: [], hasMore: false });

    const res = await GET(makeRequest({ q: 'zzznoresults' }));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data).toEqual({ cards: [], hasMore: false });
  });

  // ---------------------------------------------------------------------------
  // Caching
  // ---------------------------------------------------------------------------

  it('serves a cache hit without calling the adapter a second time', async () => {
    mockSearchYugiohCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    await GET(makeRequest({ q: 'blue-eyes' }));
    await GET(makeRequest({ q: 'blue-eyes' }));

    // Adapter should only have been called once
    expect(mockSearchYugiohCards).toHaveBeenCalledOnce();
  });

  it('is case-insensitive for the cache key', async () => {
    mockSearchYugiohCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    await GET(makeRequest({ q: 'Blue-Eyes' }));
    await GET(makeRequest({ q: 'blue-eyes' }));

    expect(mockSearchYugiohCards).toHaveBeenCalledOnce();
  });

  it('re-calls the adapter after the cache TTL has expired', async () => {
    vi.useFakeTimers();
    mockSearchYugiohCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    await GET(makeRequest({ q: 'blue-eyes' }));

    // Advance time by just over 5 minutes
    vi.advanceTimersByTime(5 * 60 * 1000 + 1);

    await GET(makeRequest({ q: 'blue-eyes' }));

    expect(mockSearchYugiohCards).toHaveBeenCalledTimes(2);
  });

  // ---------------------------------------------------------------------------
  // Error handling
  // ---------------------------------------------------------------------------

  it('returns 500 ApiError when the adapter throws', async () => {
    mockSearchYugiohCards.mockRejectedValue(new Error('YGOPRODeck unavailable'));

    const res = await GET(makeRequest({ q: 'blue-eyes' }));
    expect(res.status).toBe(500);

    const body = await res.json();
    expect(body.error).toBe('Internal Server Error');
    expect(body.statusCode).toBe(500);
  });
});
