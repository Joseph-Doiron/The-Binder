// =============================================================================
// TESTS — app/api/cards/search/pokemon/route.ts
// =============================================================================
// Verifies GET /api/cards/search/pokemon:
//   - Validates the required `q` query parameter
//   - Delegates to the pokemon adapter (searchPokemonCards)
//   - Passes the raw query string to the adapter
//   - Returns a cached result on repeated identical queries
//   - Re-fetches after the cache TTL has expired
//   - Returns ApiError shapes on failure
//
// The adapter is mocked via vi.mock — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

// Mock the adapter before importing the route so the route picks up the mock
vi.mock('@/lib/tcg-apis/pokemontcg', () => ({
  searchPokemonCards: vi.fn(),
}));

import { GET, clearSearchCache } from '@/app/api/cards/search/pokemon/route';
import { searchPokemonCards } from '@/lib/tcg-apis/pokemontcg';
import type { ExternalCard } from '@/types';

const mockSearchPokemonCards = vi.mocked(searchPokemonCards);

// A minimal normalised card returned by the mocked adapter
const MOCK_CARD: ExternalCard = {
  id: 'swsh3-136',
  name: 'Furret',
  game: 'pokemon',
  type: 'Colorless',
  description: '',
  imageUrl: 'https://assets.tcgdex.net/en/swsh/swsh3/136/high.webp',
  setCode: 'swsh3',
  cardNumber: '136',
  attributes: { hp: '110', types: ['Colorless'], rarity: 'Uncommon' },
};

function makeRequest(searchParams: Record<string, string> = {}) {
  const url = new URL('http://localhost:3000/api/cards/search/pokemon');
  for (const [key, value] of Object.entries(searchParams)) {
    url.searchParams.set(key, value);
  }
  return new NextRequest(url);
}

describe('GET /api/cards/search/pokemon', () => {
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

  it('returns 400 ApiError when `page` has non-numeric characters', async () => {
    const res = await GET(makeRequest({ q: 'pikachu', page: '1abc' }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toBe('Query param page must be a positive integer');
  });

  it('returns 400 ApiError when `page` is zero', async () => {
    const res = await GET(makeRequest({ q: 'pikachu', page: '0' }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toBe('Query param page must be a positive integer');
  });

  // ---------------------------------------------------------------------------
  // Successful response
  // ---------------------------------------------------------------------------

  it('returns 200 ApiResponse<PaginatedCardResponse> with data from the adapter', async () => {
    mockSearchPokemonCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    const res = await GET(makeRequest({ q: 'furret' }));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.cards).toHaveLength(1);
    expect(body.data.cards[0].id).toBe('swsh3-136');
    expect(body.data.cards[0].game).toBe('pokemon');
    expect(body.data.hasMore).toBe(false);
  });

  it('passes the raw query string to the adapter', async () => {
    mockSearchPokemonCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    await GET(makeRequest({ q: 'furret' }));

    expect(mockSearchPokemonCards).toHaveBeenCalledWith('furret', 1);
  });

  it('passes localId-filter query string to the adapter unchanged', async () => {
    mockSearchPokemonCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    // '#' is URL-encoded as '%23'
    await GET(makeRequest({ q: '#136' }));

    expect(mockSearchPokemonCards).toHaveBeenCalledWith('#136', 1);
  });

  it('returns an empty cards array when adapter returns no results', async () => {
    mockSearchPokemonCards.mockResolvedValue({ cards: [], hasMore: false });

    const res = await GET(makeRequest({ q: 'zzznoresults' }));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data).toEqual({ cards: [], hasMore: false });
  });

  it('returns 500 ApiError when the adapter throws', async () => {
    mockSearchPokemonCards.mockRejectedValue(new Error('TCGdex unavailable'));

    const res = await GET(makeRequest({ q: 'pikachu' }));
    expect(res.status).toBe(500);

    const body = await res.json();
    expect(body.error).toBe('Internal Server Error');
    expect(body.statusCode).toBe(500);
  });

  // ---------------------------------------------------------------------------
  // Pagination
  // ---------------------------------------------------------------------------

  it('passes the page param to the adapter', async () => {
    mockSearchPokemonCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: true });

    await GET(makeRequest({ q: 'pikachu', page: '2' }));

    expect(mockSearchPokemonCards).toHaveBeenCalledWith('pikachu', 2);
  });

  // ---------------------------------------------------------------------------
  // Caching
  // ---------------------------------------------------------------------------

  it('serves a cache hit without calling the adapter a second time', async () => {
    mockSearchPokemonCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    await GET(makeRequest({ q: 'furret' }));
    await GET(makeRequest({ q: 'furret' }));

    expect(mockSearchPokemonCards).toHaveBeenCalledOnce();
  });

  it('is case-insensitive for the cache key', async () => {
    mockSearchPokemonCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    await GET(makeRequest({ q: 'Furret' }));
    await GET(makeRequest({ q: 'furret' }));

    expect(mockSearchPokemonCards).toHaveBeenCalledOnce();
  });

  it('re-calls the adapter after the cache TTL has expired', async () => {
    vi.useFakeTimers();
    mockSearchPokemonCards.mockResolvedValue({ cards: [MOCK_CARD], hasMore: false });

    await GET(makeRequest({ q: 'furret' }));

    // Advance past the 5-minute TTL
    vi.advanceTimersByTime(5 * 60 * 1000 + 1);

    await GET(makeRequest({ q: 'furret' }));

    expect(mockSearchPokemonCards).toHaveBeenCalledTimes(2);
  });
});
