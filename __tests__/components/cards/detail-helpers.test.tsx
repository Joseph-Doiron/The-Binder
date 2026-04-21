// =============================================================================
// TESTS — components/cards/detail-helpers.tsx
// =============================================================================
// NEW — added in consolidation sweep
//
// Verifies the shared detail display helpers used by MTG, Pokemon, and YGO
// card detail components.
// =============================================================================

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Detail, capitalize } from '@/components/collection/detail-helpers';

// NEW — added in consolidation sweep
describe('capitalize()', () => {
  it('capitalizes the first character of a lowercase string', () => {
    expect(capitalize('hello')).toBe('Hello');
  });

  it('returns an empty string unchanged', () => {
    expect(capitalize('')).toBe('');
  });

  it('leaves an already-capitalized string unchanged', () => {
    expect(capitalize('World')).toBe('World');
  });

  it('handles single-character strings', () => {
    expect(capitalize('a')).toBe('A');
  });
});

// NEW — added in consolidation sweep
describe('Detail', () => {
  it('renders the label and value in the correct structure', () => {
    render(<Detail label="Type" value="Creature" />);

    expect(screen.getByText('Type:')).toBeInTheDocument();
    expect(screen.getByText('Creature')).toBeInTheDocument();
  });

  it('renders the label with font-medium styling', () => {
    render(<Detail label="Rarity" value="Rare" />);

    const label = screen.getByText('Rarity:');
    expect(label).toHaveClass('font-medium');
  });

  it('renders the value with muted foreground styling', () => {
    render(<Detail label="Set" value="Base Set" />);

    const value = screen.getByText('Base Set');
    expect(value).toHaveClass('text-muted-foreground');
  });
});
