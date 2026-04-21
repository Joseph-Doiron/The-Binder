// =============================================================================
// TESTS — lib/tcg-apis/pokemontcg.ts
// =============================================================================
// Unit tests for parseQueryFilters — the query parser that extracts an optional
// card number token (#136) from the search query string.
// =============================================================================

import { describe, it, expect } from 'vitest';
import { parseQueryFilters } from '@/lib/tcg-apis/pokemontcg';

describe('parseQueryFilters', () => {
  // ---------------------------------------------------------------------------
  // Name only
  // ---------------------------------------------------------------------------

  it('returns name with null number when no tokens present', () => {
    expect(parseQueryFilters('Pikachu')).toEqual({
      name: 'Pikachu',
      number: null,
    });
  });

  it('handles multi-word names with no tokens', () => {
    expect(parseQueryFilters('Charizard ex')).toEqual({
      name: 'Charizard ex',
      number: null,
    });
  });

  // ---------------------------------------------------------------------------
  // Number token
  // ---------------------------------------------------------------------------

  it('parses "#136" into number: "136" with empty name', () => {
    expect(parseQueryFilters('#136')).toEqual({
      name: '',
      number: '136',
    });
  });

  it('parses name + number together', () => {
    expect(parseQueryFilters('Pikachu #25')).toEqual({
      name: 'Pikachu',
      number: '25',
    });
  });

  // ---------------------------------------------------------------------------
  // Edge cases
  // ---------------------------------------------------------------------------

  it('trims whitespace from the remaining name', () => {
    const result = parseQueryFilters('  Pikachu  #25  ');
    expect(result.name).toBe('Pikachu');
    expect(result.number).toBe('25');
  });

  it('returns empty name when only the number token is provided', () => {
    expect(parseQueryFilters('#25')).toEqual({
      name: '',
      number: '25',
    });
  });

  it('does not treat numbers without a # prefix as number', () => {
    expect(parseQueryFilters('Pikachu 136')).toEqual({
      name: 'Pikachu 136',
      number: null,
    });
  });
});
