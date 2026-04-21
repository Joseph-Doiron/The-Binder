import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

// Mock the tcgdex search module
vi.mock('@/lib/tcg-apis/tcgdex', () => ({
  searchPokemonCards: vi.fn(async (query: string) => {
    if (query.toLowerCase() === 'pikachu') {
      return {
        cards: [
          {
            id: 'pikachu-001',
            name: 'Pikachu',
            game: 'pokemon' as const,
            type: 'Electric',
            description: 'HP: 40',
            imageUrl: 'https://example.com/pikachu.jpg',
            setName: 'Base Set',
            setCode: 'base1',
            attributes: {
              hp: '40',
              types: ['Electric'],
            },
          },
        ],
        hasMore: false,
      };
    }
    if (query.toLowerCase() === 'charizard') {
      return {
        cards: [
          {
            id: 'charizard-001',
            name: 'Charizard',
            game: 'pokemon' as const,
            type: 'Fire',
            description: 'HP: 120',
            imageUrl: 'https://example.com/charizard.jpg',
            setName: 'Base Set',
            setCode: 'base1',
            attributes: {
              hp: '120',
              types: ['Fire'],
            },
          },
        ],
        hasMore: false,
      };
    }
    return { cards: [], hasMore: false };
  }),
}));

// Import the route handler after mocks are set up
import { GET, clearSearchCache } from '@/app/api/cards/search/pokemon/route';

describe('GET /api/cards/search/pokemon', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearSearchCache();
  });

  it('should return cards when valid query is provided', async () => {
    const request = new NextRequest(
      new URL('http://localhost:3000/api/cards/search/pokemon?q=pikachu')
    );

    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.data).toBeDefined();
    expect(data.data.cards.length).toBeGreaterThan(0);
    expect(data.data.cards[0].name).toBe('Pikachu');
  });

  it('should return empty array when no cards match', async () => {
    const request = new NextRequest(
      new URL('http://localhost:3000/api/cards/search/pokemon?q=nonexistent')
    );

    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.data).toEqual({ cards: [], hasMore: false });
  });

  it('should return 400 when query parameter is missing', async () => {
    const request = new NextRequest(new URL('http://localhost:3000/api/cards/search/pokemon'));

    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('Bad Request');
  });

  it('should return 400 when query parameter is empty', async () => {
    const request = new NextRequest(new URL('http://localhost:3000/api/cards/search/pokemon?q='));

    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('Bad Request');
  });

  it('should return 400 when page has non-numeric suffixes', async () => {
    const request = new NextRequest(
      new URL('http://localhost:3000/api/cards/search/pokemon?q=pikachu&page=1abc')
    );

    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('Bad Request');
    expect(data.message).toBe('Query param page must be a positive integer');
  });

  it('should return 400 when page is zero', async () => {
    const request = new NextRequest(
      new URL('http://localhost:3000/api/cards/search/pokemon?q=pikachu&page=0')
    );

    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('Bad Request');
    expect(data.message).toBe('Query param page must be a positive integer');
  });

  it('should be case-insensitive', async () => {
    const request = new NextRequest(
      new URL('http://localhost:3000/api/cards/search/pokemon?q=CHARIZARD')
    );

    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.data.cards.length).toBeGreaterThan(0);
    expect(data.data.cards[0].name).toBe('Charizard');
  });
});
