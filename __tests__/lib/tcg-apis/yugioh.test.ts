// =============================================================================
// TESTS — lib/tcg-apis/yugioh.ts
// =============================================================================
// Verifies the Yu-Gi-Oh! adapter fetches from YGOPRODeck v7 and normalises
// the raw API response into ExternalCard objects.
// Global fetch is mocked with vi.stubGlobal — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { searchYugiohCards } from '@/lib/tcg-apis/yugioh';
import type { ExternalCard } from '@/types';

// AI-assisted: stub global fetch so adapter never makes real HTTP requests
const mockFetch = vi.fn();

// Minimal raw card fixture matching the YGOPRODeck v7 response shape
const RAW_CARD_FIXTURE = {
  id: 89631139,
  name: 'Blue-Eyes White Dragon',
  type: 'Normal Monster',
  desc: 'This legendary dragon is a powerful engine of destruction.',
  race: 'Dragon',
  attribute: 'LIGHT',
  atk: 3000,
  def: 2500,
  level: 8,
  frameType: 'normal',
  card_images: [
    {
      image_url: 'https://images.ygoprodeck.com/images/cards/89631139.jpg',
      image_url_small: 'https://images.ygoprodeck.com/images/cards/small/89631139.jpg',
    },
  ],
  card_sets: [
    {
      set_name: 'Legend of Blue Eyes White Dragon',
      set_code: 'LOB-EN001',
      set_rarity: 'Ultra Rare',
    },
  ],
};

// Multi-set fixture — Blue-Eyes printed in several sets across different rarities
const RAW_CARD_MULTI_SETS = {
  ...RAW_CARD_FIXTURE,
  card_sets: [
    {
      set_name: 'Legend of Blue Eyes White Dragon',
      set_code: 'LOB-EN001',
      set_rarity: 'Ultra Rare',
    },
    {
      set_name: 'Starter Deck: Kaiba',
      set_code: 'SDK-001',
      set_rarity: 'Ultra Rare',
    },
    {
      set_name: 'Legendary Collection',
      set_code: 'LC01-EN004',
      set_rarity: 'Ultra Rare',
    },
  ],
};

function makeSuccessResponse(cards: unknown[]) {
  return {
    ok: true,
    status: 200,
    json: vi.fn().mockResolvedValue({ data: cards }),
  };
}

function makeNotFoundResponse() {
  return {
    ok: false,
    status: 400,
    json: vi.fn().mockResolvedValue({
      error: 'No card matching your query was found in the database.',
    }),
  };
}

describe('searchYugiohCards()', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  // ---------------------------------------------------------------------------
  // URL construction
  // ---------------------------------------------------------------------------

  it('calls the YGOPRODeck API with the correct encoded URL', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_FIXTURE]));

    await searchYugiohCards('blue eyes');

    expect(mockFetch).toHaveBeenCalledOnce();
    const url: string = mockFetch.mock.calls[0][0];
    expect(url).toContain('db.ygoprodeck.com/api/v7/cardinfo.php');
    expect(url).toContain('fname=blue%20eyes');
  });

  it('URL-encodes special characters in the query', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_FIXTURE]));

    await searchYugiohCards('dark magician & girl');

    const url: string = mockFetch.mock.calls[0][0];
    expect(url).toContain(encodeURIComponent('dark magician & girl'));
  });

  // ---------------------------------------------------------------------------
  // Successful response — normalisation
  // ---------------------------------------------------------------------------

  it('returns an array of ExternalCard on success', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_FIXTURE]));

    const result = await searchYugiohCards('blue-eyes');

    expect(result.cards).toHaveLength(1);
    expect(result.hasMore).toBe(false);
    const card: ExternalCard = result.cards[0];

    expect(card.id).toBe('89631139');
    expect(card.name).toBe('Blue-Eyes White Dragon');
    expect(card.game).toBe('yugioh');
    expect(card.type).toBe('Normal Monster');
    expect(card.description).toBe('This legendary dragon is a powerful engine of destruction.');
    expect(card.imageUrl).toBe('https://images.ygoprodeck.com/images/cards/89631139.jpg');
  });

  it('maps set fields from the first entry of card_sets', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_FIXTURE]));

    const [card] = (await searchYugiohCards('blue-eyes')).cards;

    expect(card.setName).toBe('Legend of Blue Eyes White Dragon');
    expect(card.setCode).toBe('LOB-EN001');
    expect(card.cardNumber).toBe('LOB-EN001');
  });

  it('maps Yu-Gi-Oh! specific attributes', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_FIXTURE]));

    const [card] = (await searchYugiohCards('blue-eyes')).cards;

    expect(card.attributes).toMatchObject({
      atk: 3000,
      def: 2500,
      level: 8,
      race: 'Dragon',
      attribute: 'LIGHT',
      frameType: 'normal',
    });
  });

  it('handles a card with no card_sets gracefully', async () => {
    const cardWithoutSets = { ...RAW_CARD_FIXTURE, card_sets: undefined };
    mockFetch.mockResolvedValue(makeSuccessResponse([cardWithoutSets]));

    const [card] = (await searchYugiohCards('blue-eyes')).cards;

    expect(card.setName).toBeUndefined();
    expect(card.setCode).toBeUndefined();
    expect(card.cardNumber).toBeUndefined();
  });

  it('handles a card with no card_images gracefully', async () => {
    const cardWithoutImages = { ...RAW_CARD_FIXTURE, card_images: [] };
    mockFetch.mockResolvedValue(makeSuccessResponse([cardWithoutImages]));

    const [card] = (await searchYugiohCards('blue-eyes')).cards;

    expect(card.imageUrl).toBe('');
  });

  it('returns multiple normalised cards when API returns multiple results', async () => {
    const secondCard = { ...RAW_CARD_FIXTURE, id: 12345, name: 'Dark Magician' };
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_FIXTURE, secondCard]));

    const result = await searchYugiohCards('dragon');

    expect(result.cards).toHaveLength(2);
    expect(result.cards[0].name).toBe('Blue-Eyes White Dragon');
    expect(result.cards[1].name).toBe('Dark Magician');
  });

  // ---------------------------------------------------------------------------
  // 404 / no results
  // ---------------------------------------------------------------------------

  it('returns an empty array when the API returns a 400 "no card" error', async () => {
    mockFetch.mockResolvedValue(makeNotFoundResponse());

    const result = await searchYugiohCards('zzznoresults');

    expect(result).toEqual({ cards: [], hasMore: false });
  });

  // ---------------------------------------------------------------------------
  // Network / fetch errors
  // ---------------------------------------------------------------------------

  it('propagates network errors as thrown exceptions', async () => {
    mockFetch.mockRejectedValue(new Error('Network failure'));

    await expect(searchYugiohCards('blue-eyes')).rejects.toThrow('Network failure');
  });

  // ---------------------------------------------------------------------------
  // Printings — card_sets mapped to ExternalCardPrinting[]
  // ---------------------------------------------------------------------------

  it('populates a printings array from card_sets', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_MULTI_SETS]));

    const [card] = (await searchYugiohCards('blue-eyes')).cards;

    expect(card.printings).toBeDefined();
    expect(card.printings).toHaveLength(3);
  });

  it('uses set_code as the printing id', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_MULTI_SETS]));

    const [card] = (await searchYugiohCards('blue-eyes')).cards;

    expect(card.printings?.[0]?.id).toBe('LOB-EN001');
    expect(card.printings?.[1]?.id).toBe('SDK-001');
    expect(card.printings?.[2]?.id).toBe('LC01-EN004');
  });

  it('includes rarity in the printing setName', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_MULTI_SETS]));

    const [card] = (await searchYugiohCards('blue-eyes')).cards;

    expect(card.printings?.[0]?.setName).toBe('Legend of Blue Eyes White Dragon (Ultra Rare)');
    expect(card.printings?.[1]?.setName).toBe('Starter Deck: Kaiba (Ultra Rare)');
  });

  it('all printings share the same card imageUrl', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_MULTI_SETS]));

    const [card] = (await searchYugiohCards('blue-eyes')).cards;

    const expectedImage = 'https://images.ygoprodeck.com/images/cards/89631139.jpg';
    expect(card.printings?.every((p) => p.imageUrl === expectedImage)).toBe(true);
  });

  it('sets printings to undefined when card has no card_sets', async () => {
    const cardWithoutSets = { ...RAW_CARD_FIXTURE, card_sets: undefined };
    mockFetch.mockResolvedValue(makeSuccessResponse([cardWithoutSets]));

    const [card] = (await searchYugiohCards('blue-eyes')).cards;

    expect(card.printings).toBeUndefined();
  });

  it('card-level set fields still reflect the first card_set', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_MULTI_SETS]));

    const [card] = (await searchYugiohCards('blue-eyes')).cards;

    expect(card.setName).toBe('Legend of Blue Eyes White Dragon');
    expect(card.setCode).toBe('LOB-EN001');
    expect(card.cardNumber).toBe('LOB-EN001');
  });
});
