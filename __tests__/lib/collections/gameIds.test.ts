// =============================================================================
// TESTS — lib/collections/gameIds.ts
// =============================================================================
// NEW — added in consolidation sweep
//
// Verifies the canonical game ID ↔ slug mappings used throughout the app.
// =============================================================================

import { describe, it, expect } from 'vitest';
import { GAME_SLUG_BY_ID, gameToGameId } from '@/lib/collections/gameIds';

// NEW — added in consolidation sweep
describe('GAME_SLUG_BY_ID', () => {
  it('maps 1 to mtg', () => {
    expect(GAME_SLUG_BY_ID[1]).toBe('mtg');
  });

  it('maps 2 to yugioh', () => {
    expect(GAME_SLUG_BY_ID[2]).toBe('yugioh');
  });

  it('maps 3 to pokemon', () => {
    expect(GAME_SLUG_BY_ID[3]).toBe('pokemon');
  });

  it('returns undefined for an unknown game ID', () => {
    expect(GAME_SLUG_BY_ID[99]).toBeUndefined();
  });
});

// NEW — added in consolidation sweep
describe('gameToGameId()', () => {
  it('returns 1 for mtg', () => {
    expect(gameToGameId('mtg')).toBe(1);
  });

  it('returns 2 for yugioh', () => {
    expect(gameToGameId('yugioh')).toBe(2);
  });

  it('returns 3 for pokemon', () => {
    expect(gameToGameId('pokemon')).toBe(3);
  });
});
