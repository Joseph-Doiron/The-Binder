// =============================================================================
// TESTS — app/api/cards/search/mtg/route.ts
// =============================================================================
// Verifies GET /api/cards/search/mtg:
//   - Validates the required `q` query parameter
//   - Delegates to the mtg adapter
//   - Returns a cached result on repeated identical queries
//   - Re-fetches after the cache TTL has expired
//   - Returns ApiError shapes on failure
//
// The adapter is mocked via vi.mock — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

// Mock the adapter before importing the route so the route picks up the mock
vi.mock('@/lib/tcg-apis/mtg', () => ({
  searchMtgCards: vi.fn(),
}));

import { GET, clearSearchCache } from '@/app/api/cards/search/mtg/route';
import { searchMtgCards } from '@/lib/tcg-apis/mtg';
import type { ExternalCard } from '@/types';

const mockSearchMtgCards = vi.mocked(searchMtgCards);

// A minimal normalised card returned by the mocked adapter
const MOCK_CARD: ExternalCard = {
  id: 'f2b2f96e-7f5c-4e8c-8b5d-5c9c9c8c8c8c',
  name: 'Lightning Bolt',
  game: 'mtg',
  type: 'Instant',
  description: 'Lightning Bolt deals 3 damage to any target.',
  imageUrl: 'https://cards.scryfall.io/normal/front/e/6/e66f9fa2.jpg',
  setName: 'Limited Edition Alpha',
  setCode: 'lea',
  cardNumber: '166',
  attributes: { manaCost: '{R}', colors: ['R'], cmc: 1 },
};

const MOCK_CREATURE: ExternalCard = {
  id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  name: 'Grizzly Bears',
  game: 'mtg',
  type: 'Creature — Bear',
  description: '',
  imageUrl: 'https://cards.scryfall.io/normal/front/a1/a1b2c3d4.jpg',
  setName: 'Legends',
  setCode: 'leg',
  cardNumber: '123',
  attributes: { manaCost: '{1}{G}', colors: ['G'], power: '2', toughness: '2' },
};

function makeRequest(searchParams: Record<string, string> = {}) {
  const url = new URL('http://localhost:3000/api/cards/search/mtg');
  for (const [key, value] of Object.entries(searchParams)) {
    url.searchParams.set(key, value);
  }
  return new NextRequest(url);
}

describe('GET /api/cards/search/mtg', () => {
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
    const res = await GET(makeRequest({ q: 'lightning', page: '1abc' }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toBe('Query param page must be a positive integer');
  });

  it('returns 400 ApiError when `page` is zero', async () => {
    const res = await GET(makeRequest({ q: 'lightning', page: '0' }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toBe('Query param page must be a positive integer');
  });

  // ---------------------------------------------------------------------------
  // Successful response
  // ---------------------------------------------------------------------------

  it('returns 200 ApiResponse<ExternalCard[]> with data from the adapter', async () => {
    mockSearchMtgCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    const res = await GET(makeRequest({ q: 'lightning' }));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.cards).toHaveLength(1);
    expect(body.data.cards[0].id).toBe('f2b2f96e-7f5c-4e8c-8b5d-5c9c9c8c8c8c');
    expect(body.data.cards[0].game).toBe('mtg');
  });

  it('passes the query string to the adapter', async () => {
    mockSearchMtgCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    await GET(makeRequest({ q: 'lightning bolt' }));

    expect(mockSearchMtgCards).toHaveBeenCalledWith('lightning bolt', 1);
  });

  it('trims and normalises the query before passing to the adapter', async () => {
    mockSearchMtgCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    await GET(makeRequest({ q: '  lightning  ' }));

    expect(mockSearchMtgCards).toHaveBeenCalledWith('lightning', 1);
  });

  it('returns multiple cards from the adapter', async () => {
    mockSearchMtgCards.mockResolvedValue({ cards: [MOCK_CARD, MOCK_CREATURE], hasMore: false });

    const res = await GET(makeRequest({ q: 'card' }));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.cards).toHaveLength(2);
    expect(body.data.cards[0].name).toBe('Lightning Bolt');
    expect(body.data.cards[1].name).toBe('Grizzly Bears');
  });

  it('returns printings metadata from the adapter payload', async () => {
    mockSearchMtgCards.mockResolvedValue({
      cards: [
        {
          ...MOCK_CARD,
          printings: [
            {
              id: MOCK_CARD.id,
              name: MOCK_CARD.name,
              imageUrl: MOCK_CARD.imageUrl,
              setName: MOCK_CARD.setName,
              setCode: MOCK_CARD.setCode,
              cardNumber: MOCK_CARD.cardNumber,
              releasedAt: '2022-09-09',
            },
          ],
        },
      ],
      hasMore: false,
    });

    const res = await GET(makeRequest({ q: 'lightning' }));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.cards[0].printings).toHaveLength(1);
    expect(body.data.cards[0].printings[0].id).toBe(MOCK_CARD.id);
  });

  // ---------------------------------------------------------------------------
  // Caching
  // ---------------------------------------------------------------------------

  it('caches the result on first request', async () => {
    mockSearchMtgCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    await GET(makeRequest({ q: 'lightning' }));

    expect(mockSearchMtgCards).toHaveBeenCalledTimes(1);
  });

  it('serves cached result on second identical request', async () => {
    mockSearchMtgCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    await GET(makeRequest({ q: 'lightning' }));
    await GET(makeRequest({ q: 'lightning' }));

    // Adapter called only once because second call uses cache
    expect(mockSearchMtgCards).toHaveBeenCalledTimes(1);
  });

  it('uses cache for case-insensitive queries', async () => {
    mockSearchMtgCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    await GET(makeRequest({ q: 'Lightning' }));
    await GET(makeRequest({ q: 'LIGHTNING' }));

    // Both queries normalize to the same cache key
    expect(mockSearchMtgCards).toHaveBeenCalledTimes(1);
  });

  it('treats different queries as separate cache entries', async () => {
    mockSearchMtgCards.mockResolvedValue({ cards: [MOCK_CARD, MOCK_CREATURE], hasMore: false });

    await GET(makeRequest({ q: 'lightning' }));
    await GET(makeRequest({ q: 'grizzly' }));

    expect(mockSearchMtgCards).toHaveBeenCalledTimes(2);
    expect(mockSearchMtgCards).toHaveBeenNthCalledWith(1, 'lightning', 1);
    expect(mockSearchMtgCards).toHaveBeenNthCalledWith(2, 'grizzly', 1);
  });

  it('expires cache after 5 minutes', async () => {
    vi.useFakeTimers();
    const now = new Date('2024-01-01T12:00:00Z');
    vi.setSystemTime(now);

    mockSearchMtgCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    // First request caches the result
    await GET(makeRequest({ q: 'lightning' }));
    expect(mockSearchMtgCards).toHaveBeenCalledTimes(1);

    // Advance time by 4 minutes 59 seconds — cache still fresh
    vi.setSystemTime(new Date(now.getTime() + 4 * 60 * 1000 + 59 * 1000));
    await GET(makeRequest({ q: 'lightning' }));
    expect(mockSearchMtgCards).toHaveBeenCalledTimes(1); // Still cached

    // Advance time to 5 minutes 1 second — cache expired
    vi.setSystemTime(new Date(now.getTime() + 5 * 60 * 1000 + 1 * 1000));
    mockSearchMtgCards.mockResolvedValue({ cards: [MOCK_CREATURE], hasMore: false }); // Return different card
    await GET(makeRequest({ q: 'lightning' }));
    expect(mockSearchMtgCards).toHaveBeenCalledTimes(2); // Cache expired, re-fetched

    vi.useRealTimers();
  });

  // ---------------------------------------------------------------------------
  // Error handling
  // ---------------------------------------------------------------------------

  it('returns 500 ApiError when adapter throws', async () => {
    mockSearchMtgCards.mockRejectedValue(new Error('Network error'));

    const res = await GET(makeRequest({ q: 'lightning' }));
    expect(res.status).toBe(500);

    const body = await res.json();
    expect(body.error).toBe('Internal Server Error');
    expect(body.statusCode).toBe(500);
  });

  it('returns 500 ApiError for unexpected adapter errors', async () => {
    mockSearchMtgCards.mockRejectedValue(new TypeError('Something went wrong'));

    const res = await GET(makeRequest({ q: 'card' }));
    expect(res.status).toBe(500);

    const body = await res.json();
    expect(body.error).toBe('Internal Server Error');
    expect(body.message).toBe('An unexpected error occurred while searching for cards.');
  });

  it('returns empty array when adapter returns empty results', async () => {
    mockSearchMtgCards.mockResolvedValue({ cards: [], hasMore: false });

    const res = await GET(makeRequest({ q: 'nonexistent-card' }));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data).toEqual({ cards: [], hasMore: false });
  });
});
