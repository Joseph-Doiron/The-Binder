// =============================================================================
// TESTS — lib/tcg-apis/mtg.ts
// =============================================================================
// Verifies the Magic: The Gathering adapter fetches from Scryfall and normalises
// the raw API response into ExternalCard objects.
// Global fetch is mocked with vi.stubGlobal — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { searchMtgCards, getMtgPrintingsByExactName } from '@/lib/tcg-apis/mtg';
import type { ExternalCard } from '@/types';

// AI-assisted: stub global fetch so adapter never makes real HTTP requests
const mockFetch = vi.fn();

// Minimal raw card fixture matching the Scryfall response shape
const RAW_CARD_FIXTURE = {
  id: 'f2b2f96e-7f5c-4e8c-8b5d-5c9c9c8c8c8c',
  name: 'Lightning Bolt',
  type_line: 'Instant',
  oracle_text: 'Lightning Bolt deals 3 damage to any target.',
  mana_cost: '{R}',
  colors: ['R'],
  cmc: 1,
  collector_number: '166',
  set: 'lea',
  set_name: 'Limited Edition Alpha',
  image_uris: {
    normal: 'https://cards.scryfall.io/normal/front/e/6/e66f9fa2.jpg',
    small: 'https://cards.scryfall.io/small/front/e6/e66f9fa2.jpg',
  },
};

const RAW_CREATURE_FIXTURE = {
  id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  name: 'Grizzly Bears',
  type_line: 'Creature — Bear',
  oracle_text: '',
  mana_cost: '{1}{G}',
  colors: ['G'],
  power: '2',
  toughness: '2',
  cmc: 2,
  collector_number: '123',
  set: 'leg',
  set_name: 'Legends',
  image_uris: {
    normal: 'https://cards.scryfall.io/normal/front/a1/a1b2c3d4.jpg',
  },
};

const RAW_PLANESWALKER_FIXTURE = {
  id: 'b5c6d7e8-f9a0-1234-5678-9abcdef01234',
  name: 'Jace, the Mind Sculptor',
  type_line: 'Planeswalker — Jace',
  oracle_text: '',
  mana_cost: '{1}{U}{U}{U}',
  colors: ['U'],
  loyalty: '3',
  cmc: 4,
  collector_number: '76',
  set: 'wwk',
  set_name: 'Worldwake',
  image_uris: {
    normal: 'https://cards.scryfall.io/normal/front/b5/b5c6d7e8.jpg',
  },
};

const RAW_DOUBLE_FACED_FIXTURE = {
  id: '11111111-2222-3333-4444-555555555555',
  name: 'Optimus Prime, Hero // Optimus Prime, Autobot Leader',
  type_line: 'Legendary Artifact Creature — Robot // Legendary Artifact — Vehicle',
  oracle_text: 'Transformers',
  collector_number: '13',
  set: 'bot',
  set_name: 'Transformers',
  image_uris: undefined,
  card_faces: [
    {
      image_uris: {
        normal: 'https://cards.scryfall.io/normal/front/optimus-front.jpg',
      },
    },
  ],
};

const RAW_ARC_LIGHTNING_OLD = {
  id: 'arc-old',
  name: 'Arc Lightning',
  type_line: 'Sorcery',
  oracle_text:
    'Arc Lightning deals 3 damage divided as you choose among one, two, or three targets.',
  mana_cost: '{2}{R}',
  colors: ['R'],
  cmc: 3,
  collector_number: '87',
  set: 'usg',
  set_name: "Urza's Saga",
  released_at: '1998-10-12',
  image_uris: {
    normal: 'https://cards.scryfall.io/normal/front/arc-old.jpg',
  },
};

const RAW_ARC_LIGHTNING_NEW = {
  id: 'arc-new',
  name: 'Arc Lightning',
  type_line: 'Sorcery',
  oracle_text:
    'Arc Lightning deals 3 damage divided as you choose among one, two, or three targets.',
  mana_cost: '{2}{R}',
  colors: ['R'],
  cmc: 3,
  collector_number: '104',
  set: 'dmu',
  set_name: 'Dominaria United',
  released_at: '2022-09-09',
  image_uris: {
    normal: 'https://cards.scryfall.io/normal/front/arc-new.jpg',
  },
};

const RAW_CHAIN_LIGHTNING = {
  id: 'chain-1',
  name: 'Chain Lightning',
  type_line: 'Sorcery',
  oracle_text: 'Chain Lightning deals 3 damage to any target.',
  mana_cost: '{R}',
  colors: ['R'],
  cmc: 1,
  collector_number: '138',
  set: 'leg',
  set_name: 'Legends',
  released_at: '1994-06-01',
  image_uris: {
    normal: 'https://cards.scryfall.io/normal/front/chain.jpg',
  },
};

function makeSuccessResponse(cards: unknown[], totalCards = cards.length) {
  return {
    ok: true,
    status: 200,
    json: vi.fn().mockResolvedValue({
      object: 'list',
      total_cards: totalCards,
      has_more: totalCards > cards.length,
      data: cards,
    }),
  };
}

function makeNotFoundResponse() {
  return {
    ok: false,
    status: 404,
    statusText: 'Not Found',
    json: vi.fn().mockResolvedValue({
      object: 'error',
      code: 'not_found',
      status: 404,
      warnings: ['No cards were found matching your search.'],
    }),
  };
}

describe('searchMtgCards()', () => {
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

  it('calls the Scryfall API with the correct encoded URL', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_FIXTURE]));

    await searchMtgCards('lightning bolt');

    expect(mockFetch).toHaveBeenCalledOnce();
    const url: string = mockFetch.mock.calls[0][0];
    expect(url).toContain('api.scryfall.com/cards/search');
    expect(url).toContain('q=name:lightning%20bolt');
    expect(url).toContain('unique=prints');
  });

  it('URL-encodes special characters in the query', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_FIXTURE]));

    await searchMtgCards('chaos orb & lore seeker');

    const url: string = mockFetch.mock.calls[0][0];
    expect(url).toContain(encodeURIComponent('chaos orb & lore seeker'));
  });

  // ---------------------------------------------------------------------------
  // Successful response — normalisation
  // ---------------------------------------------------------------------------

  it('returns an array of ExternalCard on success', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_FIXTURE]));

    const result = await searchMtgCards('lightning');

    expect(Array.isArray(result.cards)).toBe(true);
    expect(result.cards).toHaveLength(1);
    expect(result.hasMore).toBe(false);
  });

  it('normalises mana cost, colors, and cmc attributes', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_FIXTURE]));

    const [card] = (await searchMtgCards('lightning')).cards;

    expect(card.id).toBe('f2b2f96e-7f5c-4e8c-8b5d-5c9c9c8c8c8c');
    expect(card.name).toBe('Lightning Bolt');
    expect(card.type).toBe('Instant');
    expect(card.description).toBe('Lightning Bolt deals 3 damage to any target.');
    expect(card.attributes.manaCost).toBe('{R}');
    expect(card.attributes.colors).toEqual(['R']);
    expect(card.attributes.cmc).toBe(1);
  });

  it('normalises creature power and toughness', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CREATURE_FIXTURE]));

    const [card] = (await searchMtgCards('grizzly')).cards;

    expect(card.type).toBe('Creature — Bear');
    expect(card.attributes.power).toBe('2');
    expect(card.attributes.toughness).toBe('2');
  });

  it('normalises planeswalker loyalty counter', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_PLANESWALKER_FIXTURE]));

    const [card] = (await searchMtgCards('jace')).cards;

    expect(card.type).toBe('Planeswalker — Jace');
    expect(card.attributes.loyalty).toBe('3');
  });

  it('handles missing oracle_text gracefully', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CREATURE_FIXTURE]));

    const [card] = (await searchMtgCards('bears')).cards;

    expect(card.description).toBe('');
  });

  it('handles missing image_uris gracefully', async () => {
    const cardWithoutImage = { ...RAW_CARD_FIXTURE, image_uris: undefined };
    mockFetch.mockResolvedValue(makeSuccessResponse([cardWithoutImage]));

    const [card] = (await searchMtgCards('no-image card')).cards;

    expect(card.imageUrl).toBe('');
  });

  it('falls back to card_faces image for double-faced cards', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_DOUBLE_FACED_FIXTURE]));

    const [card] = (await searchMtgCards('optimus prime')).cards;

    expect(card.imageUrl).toBe('https://cards.scryfall.io/normal/front/optimus-front.jpg');
  });

  it('returns set info (setName, setCode, cardNumber)', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_FIXTURE]));

    const [card] = (await searchMtgCards('lightning')).cards;

    expect(card.setName).toBe('Limited Edition Alpha');
    expect(card.setCode).toBe('lea');
    expect(card.cardNumber).toBe('166');
  });

  it('omits undefined attributes from the result', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CREATURE_FIXTURE]));

    const [card] = (await searchMtgCards('creature')).cards;

    // Creature has power/toughness but no loyalty/mana_cost
    expect(card.attributes.power).toBe('2');
    expect(card.attributes.toughness).toBe('2');
    expect(card.attributes.loyalty).toBeUndefined();
    expect(card.attributes.manaCost).toBe('{1}{G}');
  });

  it('limits results to 20 cards per search', async () => {
    const manyCards = Array(50)
      .fill(null)
      .map((_, i) => ({
        ...RAW_CARD_FIXTURE,
        id: `id-${i}`,
        name: `Card ${i}`,
      }));
    mockFetch.mockResolvedValue(makeSuccessResponse(manyCards, 50));

    const result = await searchMtgCards('card');

    expect(result.cards).toHaveLength(20);
    expect(result.hasMore).toBe(true);
  });

  it('backfills beyond the first 20 raw results to return 20 deduped cards when available', async () => {
    const firstTwentyHeavyDuplicates = [
      ...Array(10)
        .fill(null)
        .map((_, i) => ({
          ...RAW_ARC_LIGHTNING_NEW,
          id: `arc-dup-${i}`,
          set: `a${i}`,
          set_name: `Arc Set ${i}`,
          collector_number: String(i + 1),
        })),
      ...Array(10)
        .fill(null)
        .map((_, i) => ({
          ...RAW_CHAIN_LIGHTNING,
          id: `chain-dup-${i}`,
          set: `c${i}`,
          set_name: `Chain Set ${i}`,
          collector_number: String(i + 1),
        })),
    ];

    const additionalUniqueCards = Array(30)
      .fill(null)
      .map((_, i) => ({
        ...RAW_CARD_FIXTURE,
        id: `unique-${i}`,
        name: `Unique Lightning Card ${i}`,
        set: `u${i}`,
        set_name: `Unique Set ${i}`,
        collector_number: String(200 + i),
      }));

    mockFetch.mockResolvedValue(
      makeSuccessResponse([...firstTwentyHeavyDuplicates, ...additionalUniqueCards], 50)
    );

    const result = await searchMtgCards('lightning');

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(result.cards).toHaveLength(20);
    expect(result.cards.map((card) => card.name)).toContain('Arc Lightning');
    expect(result.cards.map((card) => card.name)).toContain('Chain Lightning');
    expect(result.cards.some((card) => card.name.startsWith('Unique Lightning Card'))).toBe(true);
  });

  it('merges cards across Scryfall page boundaries when a 20-card window spills over', async () => {
    const firstPageCards = Array(175)
      .fill(null)
      .map((_, i) => ({
        ...RAW_CARD_FIXTURE,
        id: `p1-${i}`,
        name: `First Page ${i}`,
      }));

    const secondPageCards = Array(175)
      .fill(null)
      .map((_, i) => ({
        ...RAW_CARD_FIXTURE,
        id: `p2-${i}`,
        name: `Second Page ${i}`,
      }));

    mockFetch
      .mockResolvedValueOnce(makeSuccessResponse(firstPageCards, 400))
      .mockResolvedValueOnce(makeSuccessResponse(secondPageCards, 400));

    // page=9 => requestedOffset=160, which should include 15 cards from page 1
    // and 5 cards from page 2.
    const result = await searchMtgCards('boundary-case', 9);

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(result.cards).toHaveLength(20);
    expect(result.cards.map((card) => card.id)).toContain('p1-160');
    expect(result.cards.map((card) => card.id)).toContain('p1-174');
    expect(result.cards.map((card) => card.id)).toContain('p2-0');
    expect(result.hasMore).toBe(true);
  });

  // ---------------------------------------------------------------------------
  // Error handling
  // ---------------------------------------------------------------------------

  it('returns empty array on 404 Not Found', async () => {
    mockFetch.mockResolvedValue(makeNotFoundResponse());

    const result = await searchMtgCards('nonexistent-card');

    expect(result).toEqual({ cards: [], hasMore: false });
  });

  it('throws on non-404 HTTP errors', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
    });

    await expect(searchMtgCards('card')).rejects.toThrow(
      'Scryfall API returned 500 Internal Server Error'
    );
  });

  it('throws on network failure', async () => {
    mockFetch.mockRejectedValue(new Error('Network timeout'));

    await expect(searchMtgCards('card')).rejects.toThrow('Network timeout');
  });

  it('throws on invalid JSON response', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockRejectedValue(new SyntaxError('Invalid JSON')),
    });

    await expect(searchMtgCards('card')).rejects.toThrow('Invalid JSON');
  });

  // ---------------------------------------------------------------------------
  // Multiple results
  // ---------------------------------------------------------------------------

  it('returns multiple normalised cards when search matches several', async () => {
    mockFetch.mockResolvedValue(makeSuccessResponse([RAW_CARD_FIXTURE, RAW_CREATURE_FIXTURE]));

    const result = await searchMtgCards('card');

    expect(result.cards).toHaveLength(2);
    expect(result.cards.map((card) => card.name)).toEqual(
      expect.arrayContaining(['Lightning Bolt', 'Grizzly Bears'])
    );
    expect(result.cards.every((card) => card.game === 'mtg')).toBe(true);
  });

  it('deduplicates same-name printings to the newest printing in search results', async () => {
    mockFetch.mockResolvedValue(
      makeSuccessResponse([RAW_ARC_LIGHTNING_OLD, RAW_ARC_LIGHTNING_NEW, RAW_CHAIN_LIGHTNING], 3)
    );

    const result = await searchMtgCards('lightning');

    expect(result.cards).toHaveLength(2);

    const arcLightning = result.cards.find((card) => card.name === 'Arc Lightning');
    expect(arcLightning).toBeDefined();
    expect(arcLightning?.id).toBe('arc-new');
    expect(arcLightning?.setName).toBe('Dominaria United');
  });

  it('includes all printings metadata on each deduped MTG card', async () => {
    mockFetch.mockResolvedValue(
      makeSuccessResponse([RAW_ARC_LIGHTNING_OLD, RAW_ARC_LIGHTNING_NEW, RAW_CHAIN_LIGHTNING], 3)
    );

    const result = await searchMtgCards('lightning');
    const arcLightning = result.cards.find((card) => card.name === 'Arc Lightning');

    expect(arcLightning?.printings).toBeDefined();
    expect(arcLightning?.printings).toHaveLength(2);
    expect(arcLightning?.printings?.[0]?.id).toBe('arc-new');
    expect(arcLightning?.printings?.[1]?.id).toBe('arc-old');
  });
});

describe('getMtgPrintingsByExactName()', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('returns all printings sorted newest to oldest for an exact card name', async () => {
    mockFetch.mockResolvedValue(
      makeSuccessResponse([RAW_ARC_LIGHTNING_OLD, RAW_ARC_LIGHTNING_NEW, RAW_CHAIN_LIGHTNING], 3)
    );

    const printings = await getMtgPrintingsByExactName('Arc Lightning');

    expect(printings).toHaveLength(2);
    expect(printings[0]?.id).toBe('arc-new');
    expect(printings[1]?.id).toBe('arc-old');
  });

  it('returns an empty array when the exact card has no printings', async () => {
    mockFetch.mockResolvedValue(makeNotFoundResponse());

    const printings = await getMtgPrintingsByExactName('Definitely Missing Card');

    expect(printings).toEqual([]);
  });
});
