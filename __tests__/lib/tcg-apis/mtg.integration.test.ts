// =============================================================================
// INTEGRATION TEST — MTG (Live Scryfall API)
// =============================================================================
// This test makes a real HTTP request to Scryfall's API (no mocking).
// It demonstrates that the adapter works end-to-end with the real service.
//
// Usage: pnpm test run mtg.integration
// (Only runs when explicitly selected — not included in CI by default)
// =============================================================================

import { describe, it, expect } from 'vitest';
import { searchMtgCards } from '@/lib/tcg-apis/mtg';

describe('MTG Integration (Live Scryfall API)', () => {
  it('fetches real cards by name and logs details', async () => {
    const result = await searchMtgCards('Lightning Bolt');
    const cards = result.cards;

    expect(cards).toBeInstanceOf(Array);
    expect(cards.length).toBeGreaterThan(0);

    const firstCard = cards[0];

    // Log card details like TCGdex integration test does
    console.log('Scryfall card details:', {
      id: firstCard.id,
      name: firstCard.name,
      type: firstCard.type,
      description: firstCard.description,
      imageUrl: firstCard.imageUrl,
      setName: firstCard.setName,
      setCode: firstCard.setCode,
      cardNumber: firstCard.cardNumber,
      attributes: firstCard.attributes,
    });

    // Verify the card has expected properties
    expect(firstCard.id).toBeDefined();
    expect(firstCard.name).toBeDefined();
    expect(firstCard.game).toBe('mtg');
    expect(firstCard.type).toBeDefined();
    expect(firstCard.imageUrl).toBeDefined();
  });

  it('returns multiple cards for a broad search', async () => {
    const result = await searchMtgCards('creature');
    const cards = result.cards;

    expect(cards.length).toBeGreaterThan(1);
    expect(cards.length).toBeLessThanOrEqual(20); // Limited to 20 results

    // All results should be normalized correctly
    cards.forEach((card) => {
      expect(card.game).toBe('mtg');
      expect(card.name).toBeDefined();
      expect(card.type).toBeDefined();
    });
  });

  it('returns empty array for non-existent card', async () => {
    const result = await searchMtgCards('xyzabc123nonexistentcard');

    expect(result).toEqual({ cards: [], hasMore: false });
  });
});
