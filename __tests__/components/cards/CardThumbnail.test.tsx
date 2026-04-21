// =============================================================================
// TESTS — components/cards/CardThumbnail.tsx
// =============================================================================
// NEW — added in consolidation sweep
//
// Verifies:
//   - Renders the card name and quantity
//   - Renders next/image when card_art is provided
//   - Falls back to text when card_art is null
//   - Calls onClick when the button is clicked
//   - Falls back to card_id when card_name is null
//
// next/image is auto-mocked by the vitest config (renders <img>).
// =============================================================================

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CardThumbnail from '@/components/collection/CardThumbnail';
import type { CollectionCardWithGame } from '@/types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const baseCard: CollectionCardWithGame = {
  card_id: 'mtg:abc-123',
  card_name: 'Lightning Bolt',
  card_art: 'https://example.com/bolt.jpg',
  card_set: 'Alpha',
  card_number: '161',
  notes: null,
  game: 'mtg',
  quantity: 3,
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

// NEW — added in consolidation sweep
describe('CardThumbnail', () => {
  it('renders the card name and quantity', () => {
    render(<CardThumbnail card={baseCard} onClick={vi.fn()} />);

    expect(screen.getByText('Lightning Bolt')).toBeInTheDocument();
    expect(screen.getByText('# Owned: 3')).toBeInTheDocument();
  });

  it('renders an image when card_art is provided', () => {
    render(<CardThumbnail card={baseCard} onClick={vi.fn()} />);

    const img = screen.getByRole('img', { name: 'Lightning Bolt' });
    expect(img).toBeInTheDocument();
  });

  it('renders fallback text when card_art is null', () => {
    const noArtCard: CollectionCardWithGame = { ...baseCard, card_art: null };
    render(<CardThumbnail card={noArtCard} onClick={vi.fn()} />);

    // No image should render; the name appears in both the fallback div and the label
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    // Two instances of the card name: one in the fallback area, one in the label
    expect(screen.getAllByText('Lightning Bolt')).toHaveLength(2);
  });

  it('calls onClick when the card button is clicked', async () => {
    const handleClick = vi.fn();
    const user = userEvent.setup();

    render(<CardThumbnail card={baseCard} onClick={handleClick} />);
    await user.click(screen.getByRole('button'));

    expect(handleClick).toHaveBeenCalledOnce();
  });

  it('falls back to card_id when card_name is null', () => {
    const noNameCard: CollectionCardWithGame = { ...baseCard, card_name: null };
    render(<CardThumbnail card={noNameCard} onClick={vi.fn()} />);

    // The name slot should show the card_id
    expect(screen.getByText('mtg:abc-123')).toBeInTheDocument();
  });
});
