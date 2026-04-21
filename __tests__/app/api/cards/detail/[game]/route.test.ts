// =============================================================================
// TESTS — app/api/cards/detail/[game]/route.ts
// =============================================================================
// Verifies GET /api/cards/detail/[game]:
//   - Validates the game path param (mtg | pokemon | yugioh only)
//   - Enforces authentication
//   - Requires the correct query param for each game (name vs id)
//   - Delegates to the correct TCG API adapter
//   - Returns 404 when adapter returns null (card not found)
//   - Returns 500 on adapter errors
//   - Caches results and re-fetches after TTL expiry
//
// All adapters and Supabase are mocked — no real network calls are made.
// =============================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

// ---------------------------------------------------------------------------
// Hoist mocks before any imports
// ---------------------------------------------------------------------------

const {
  mockGetAuthenticatedUserId,
  mockGetMtgCardByName,
  mockGetFullCardById,
  mockGetYugiohCardByName,
} = vi.hoisted(() => {
  return {
    mockGetAuthenticatedUserId: vi.fn(),
    mockGetMtgCardByName: vi.fn(),
    mockGetFullCardById: vi.fn(),
    mockGetYugiohCardByName: vi.fn(),
  };
});

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseClient: vi.fn(async () => ({ from: vi.fn() })),
}));

vi.mock('@/lib/auth', () => ({
  getAuthenticatedUserId: mockGetAuthenticatedUserId,
}));

vi.mock('@/lib/tcg-apis/mtg', () => ({
  getMtgCardByName: mockGetMtgCardByName,
}));

vi.mock('@/lib/tcg-apis/tcgdex', () => ({
  getFullCardById: mockGetFullCardById,
}));

vi.mock('@/lib/tcg-apis/yugioh', () => ({
  getYugiohCardByName: mockGetYugiohCardByName,
}));

import { GET, clearDetailCache } from '@/app/api/cards/detail/[game]/route';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRequest(game: string, params: Record<string, string> = {}) {
  const url = new URL(`http://localhost:3000/api/cards/detail/${game}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return new NextRequest(url);
}

function makeContext(game: string) {
  return { params: Promise.resolve({ game }) };
}

const MOCK_MTG_CARD: Record<string, unknown> = {
  id: 'abc-123',
  name: 'Lightning Bolt',
  mana_cost: '{R}',
  type_line: 'Instant',
  oracle_text: 'Lightning Bolt deals 3 damage to any target.',
};

const MOCK_POKEMON_CARD: Record<string, unknown> = {
  id: 'swsh3-136',
  name: 'Pikachu V',
  hp: '190',
  types: ['Lightning'],
};

const MOCK_YGO_CARD: Record<string, unknown> = {
  id: 89631139,
  name: 'Blue-Eyes White Dragon',
  type: 'Normal Monster',
  atk: 3000,
  def: 2500,
};

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  clearDetailCache();
  vi.clearAllMocks();
  mockGetAuthenticatedUserId.mockResolvedValue(7);
});

// ---------------------------------------------------------------------------
// Game param validation
// ---------------------------------------------------------------------------

describe('GET /api/cards/detail/[game] — game param validation', () => {
  it('returns 400 for an invalid game slug', async () => {
    const res = await GET(
      makeRequest('hearthstone', { name: 'Fireball' }),
      makeContext('hearthstone')
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toContain('hearthstone');
  });

  it('accepts mtg as a valid game', async () => {
    mockGetMtgCardByName.mockResolvedValue(MOCK_MTG_CARD);
    const res = await GET(makeRequest('mtg', { name: 'Lightning Bolt' }), makeContext('mtg'));
    expect(res.status).toBe(200);
  });

  it('accepts pokemon as a valid game', async () => {
    mockGetFullCardById.mockResolvedValue(MOCK_POKEMON_CARD);
    const res = await GET(makeRequest('pokemon', { id: 'swsh3-136' }), makeContext('pokemon'));
    expect(res.status).toBe(200);
  });

  it('accepts yugioh as a valid game', async () => {
    mockGetYugiohCardByName.mockResolvedValue(MOCK_YGO_CARD);
    const res = await GET(
      makeRequest('yugioh', { name: 'Blue-Eyes White Dragon' }),
      makeContext('yugioh')
    );
    expect(res.status).toBe(200);
  });
});

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

describe('GET /api/cards/detail/[game] — authentication', () => {
  it('returns 401 when the user is not authenticated', async () => {
    mockGetAuthenticatedUserId.mockResolvedValue(null);
    const res = await GET(makeRequest('mtg', { name: 'Lightning Bolt' }), makeContext('mtg'));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('Unauthorized');
  });
});

// ---------------------------------------------------------------------------
// Query param validation
// ---------------------------------------------------------------------------

describe('GET /api/cards/detail/[game] — query param validation', () => {
  it('returns 400 for MTG when name param is missing', async () => {
    const res = await GET(makeRequest('mtg'), makeContext('mtg'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toMatch(/name/);
  });

  it('returns 400 for MTG when name param is empty', async () => {
    const res = await GET(makeRequest('mtg', { name: '   ' }), makeContext('mtg'));
    expect(res.status).toBe(400);
  });

  it('returns 400 for Yu-Gi-Oh! when name param is missing', async () => {
    const res = await GET(makeRequest('yugioh'), makeContext('yugioh'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toMatch(/name/);
  });

  it('returns 400 for Pokémon when id param is missing', async () => {
    const res = await GET(makeRequest('pokemon'), makeContext('pokemon'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toMatch(/id/);
  });

  it('returns 400 for Pokémon when id param is empty', async () => {
    const res = await GET(makeRequest('pokemon', { id: '   ' }), makeContext('pokemon'));
    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// Successful responses
// ---------------------------------------------------------------------------

describe('GET /api/cards/detail/[game] — successful responses', () => {
  it('returns 200 with MTG card data from the adapter', async () => {
    mockGetMtgCardByName.mockResolvedValue(MOCK_MTG_CARD);

    const res = await GET(makeRequest('mtg', { name: 'Lightning Bolt' }), makeContext('mtg'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.name).toBe('Lightning Bolt');
    expect(mockGetMtgCardByName).toHaveBeenCalledWith('Lightning Bolt');
  });

  it('returns 200 with Pokémon card data from the adapter', async () => {
    mockGetFullCardById.mockResolvedValue(MOCK_POKEMON_CARD);

    const res = await GET(makeRequest('pokemon', { id: 'swsh3-136' }), makeContext('pokemon'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.name).toBe('Pikachu V');
    expect(mockGetFullCardById).toHaveBeenCalledWith('swsh3-136');
  });

  it('returns 200 with Yu-Gi-Oh! card data from the adapter', async () => {
    mockGetYugiohCardByName.mockResolvedValue(MOCK_YGO_CARD);

    const res = await GET(
      makeRequest('yugioh', { name: 'Blue-Eyes White Dragon' }),
      makeContext('yugioh')
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.name).toBe('Blue-Eyes White Dragon');
    expect(mockGetYugiohCardByName).toHaveBeenCalledWith('Blue-Eyes White Dragon');
  });
});

// ---------------------------------------------------------------------------
// Not Found
// ---------------------------------------------------------------------------

describe('GET /api/cards/detail/[game] — not found', () => {
  it('returns 404 when MTG adapter returns null', async () => {
    mockGetMtgCardByName.mockResolvedValue(null);

    const res = await GET(makeRequest('mtg', { name: 'NoSuchCard' }), makeContext('mtg'));
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe('Not Found');
  });

  it('returns 404 when Pokémon adapter returns null', async () => {
    mockGetFullCardById.mockResolvedValue(null);

    const res = await GET(makeRequest('pokemon', { id: 'fake-id' }), makeContext('pokemon'));
    expect(res.status).toBe(404);
  });

  it('returns 404 when Yu-Gi-Oh! adapter returns null', async () => {
    mockGetYugiohCardByName.mockResolvedValue(null);

    const res = await GET(makeRequest('yugioh', { name: 'NoSuchCard' }), makeContext('yugioh'));
    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------

describe('GET /api/cards/detail/[game] — error handling', () => {
  it('returns 500 when the MTG adapter throws', async () => {
    mockGetMtgCardByName.mockRejectedValue(new Error('Network error'));

    const res = await GET(makeRequest('mtg', { name: 'Lightning Bolt' }), makeContext('mtg'));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe('Internal Server Error');
  });

  it('returns 500 when the Pokémon adapter throws', async () => {
    mockGetFullCardById.mockRejectedValue(new Error('TCGdex down'));

    const res = await GET(makeRequest('pokemon', { id: 'swsh3-136' }), makeContext('pokemon'));
    expect(res.status).toBe(500);
  });

  it('returns 500 when the Yu-Gi-Oh! adapter throws', async () => {
    mockGetYugiohCardByName.mockRejectedValue(new Error('API unavailable'));

    const res = await GET(
      makeRequest('yugioh', { name: 'Blue-Eyes White Dragon' }),
      makeContext('yugioh')
    );
    expect(res.status).toBe(500);
  });
});

// ---------------------------------------------------------------------------
// Caching
// ---------------------------------------------------------------------------

describe('GET /api/cards/detail/[game] — caching', () => {
  it('serves cached result on second identical request without calling the adapter again', async () => {
    mockGetMtgCardByName.mockResolvedValue(MOCK_MTG_CARD);

    await GET(makeRequest('mtg', { name: 'Lightning Bolt' }), makeContext('mtg'));
    await GET(makeRequest('mtg', { name: 'Lightning Bolt' }), makeContext('mtg'));

    expect(mockGetMtgCardByName).toHaveBeenCalledTimes(1);
  });

  it('uses the same cache entry for queries that differ only in case', async () => {
    mockGetMtgCardByName.mockResolvedValue(MOCK_MTG_CARD);

    await GET(makeRequest('mtg', { name: 'Lightning Bolt' }), makeContext('mtg'));
    await GET(makeRequest('mtg', { name: 'lightning bolt' }), makeContext('mtg'));

    expect(mockGetMtgCardByName).toHaveBeenCalledTimes(1);
  });

  it('treats different card names as separate cache entries', async () => {
    mockGetMtgCardByName.mockResolvedValue(MOCK_MTG_CARD);

    await GET(makeRequest('mtg', { name: 'Lightning Bolt' }), makeContext('mtg'));
    await GET(makeRequest('mtg', { name: 'Grizzly Bears' }), makeContext('mtg'));

    expect(mockGetMtgCardByName).toHaveBeenCalledTimes(2);
  });

  it('serves from cache when still within the 5-minute TTL', async () => {
    let mockTime = 1_000_000;
    const dateSpy = vi.spyOn(Date, 'now').mockImplementation(() => mockTime);

    mockGetMtgCardByName.mockResolvedValue(MOCK_MTG_CARD);

    await GET(makeRequest('mtg', { name: 'Lightning Bolt' }), makeContext('mtg'));

    // Advance to 4 min 59 sec — still within TTL
    mockTime += 4 * 60 * 1000 + 59 * 1000;
    await GET(makeRequest('mtg', { name: 'Lightning Bolt' }), makeContext('mtg'));

    expect(mockGetMtgCardByName).toHaveBeenCalledTimes(1);
    dateSpy.mockRestore();
  });

  it('re-fetches after the 5-minute TTL expires', async () => {
    let mockTime = 1_000_000;
    const dateSpy = vi.spyOn(Date, 'now').mockImplementation(() => mockTime);

    mockGetMtgCardByName.mockResolvedValue(MOCK_MTG_CARD);

    // First request — populates cache at mockTime
    await GET(makeRequest('mtg', { name: 'Lightning Bolt' }), makeContext('mtg'));
    expect(mockGetMtgCardByName).toHaveBeenCalledTimes(1);

    // Jump directly past 5 min TTL — no intermediate requests (which would refresh timestamp)
    mockTime += 5 * 60 * 1000 + 1 * 1000;
    await GET(makeRequest('mtg', { name: 'Lightning Bolt' }), makeContext('mtg'));
    expect(mockGetMtgCardByName).toHaveBeenCalledTimes(2);

    dateSpy.mockRestore();
  });
});
