// =============================================================================
// TESTS — components/cards/CardDetailModal.tsx
// =============================================================================
// NEW — added in consolidation sweep
//
// Verifies:
//   - Shows loading state while fetching card details
//   - Fetches the correct detail URL based on game type (MTG by name, Pokemon by ID)
//   - Renders MTGCardDetail or PokemonCardDetail on success
//   - Shows an error message when the API returns a non-OK response
//   - Shows a generic error when fetch rejects
//   - Close button calls onClose
//   - Escape key calls onClose
//   - Remove button flow: idle → confirming → removing → calls onRemoved
//   - Quantity save flow: change → save → calls onQuantityUpdated
//
// fetch is stubbed globally. Sub-components are mocked to simplify rendering.
// =============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CollectionCardWithGame } from '@/types';

// ---------------------------------------------------------------------------
// Mock child detail components — we only need to verify which one renders
// ---------------------------------------------------------------------------

vi.mock('@/components/collection/MTGCardDetail', () => ({
  default: ({ quantitySlot }: { data: unknown; quantitySlot: React.ReactNode }) => (
    <div data-testid="mtg-detail">{quantitySlot}</div>
  ),
}));

vi.mock('@/components/collection/PokemonCardDetail', () => ({
  default: ({ quantitySlot }: { data: unknown; quantitySlot: React.ReactNode }) => (
    <div data-testid="pokemon-detail">{quantitySlot}</div>
  ),
}));

vi.mock('@/components/collection/YGOCardDetail', () => ({
  default: ({ quantitySlot }: { data: unknown; quantitySlot: React.ReactNode }) => (
    <div data-testid="ygo-detail">{quantitySlot}</div>
  ),
}));

import CardDetailModal from '@/components/collection/CardDetailModal';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const mtgCard: CollectionCardWithGame = {
  card_id: 'scryfall:abc-123',
  card_name: 'Lightning Bolt',
  card_art: 'https://example.com/bolt.jpg',
  card_set: 'Alpha',
  card_number: '161',
  notes: null,
  game: 'mtg',
  quantity: 2,
};

const pokemonCard: CollectionCardWithGame = {
  card_id: 'pokemon:base1-25',
  card_name: 'Pikachu',
  card_art: null,
  card_set: 'Base Set',
  card_number: '25',
  notes: null,
  game: 'pokemon',
  quantity: 1,
};

function detailResponse(data: Record<string, unknown>): Response {
  return new Response(JSON.stringify({ data }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function errorDetailResponse(status: number, message: string): Response {
  return new Response(JSON.stringify({ message }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function okPatchResponse(): Response {
  return new Response(JSON.stringify({ data: {} }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function okDeleteResponse(): Response {
  return new Response(JSON.stringify({ data: {} }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

const defaultProps = {
  collectionId: 10,
  onClose: vi.fn(),
  onRemoved: vi.fn(),
  onQuantityUpdated: vi.fn(),
};

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  vi.restoreAllMocks();
  defaultProps.onClose = vi.fn();
  defaultProps.onRemoved = vi.fn();
  defaultProps.onQuantityUpdated = vi.fn();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

// NEW — added in consolidation sweep
describe('CardDetailModal', () => {
  describe('loading and fetching', () => {
    it('shows loading text while fetching card details', () => {
      vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => {}));

      render(<CardDetailModal card={mtgCard} {...defaultProps} />);

      expect(screen.getByText('Loading card details…')).toBeInTheDocument();
    });

    it('fetches MTG detail by card name', async () => {
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(detailResponse({ name: 'Lightning Bolt' }));

      render(<CardDetailModal card={mtgCard} {...defaultProps} />);

      await waitFor(() => {
        expect(fetchSpy).toHaveBeenCalledWith('/api/cards/detail/mtg?name=Lightning%20Bolt');
      });
    });

    it('fetches Pokemon detail by ID (strips pokemon: prefix)', async () => {
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(detailResponse({ name: 'Pikachu' }));

      render(<CardDetailModal card={pokemonCard} {...defaultProps} />);

      await waitFor(() => {
        expect(fetchSpy).toHaveBeenCalledWith('/api/cards/detail/pokemon?id=base1-25');
      });
    });
  });

  describe('rendering detail components', () => {
    it('renders MTGCardDetail for mtg cards', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(detailResponse({ name: 'Lightning Bolt' }));

      render(<CardDetailModal card={mtgCard} {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByTestId('mtg-detail')).toBeInTheDocument();
      });
    });

    it('renders PokemonCardDetail for pokemon cards', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(detailResponse({ name: 'Pikachu' }));

      render(<CardDetailModal card={pokemonCard} {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByTestId('pokemon-detail')).toBeInTheDocument();
      });
    });
  });

  describe('error states', () => {
    it('shows the API error message when fetch returns a non-OK response', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(errorDetailResponse(404, 'Card not found.'));

      render(<CardDetailModal card={mtgCard} {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Card not found.')).toBeInTheDocument();
      });
    });

    it('shows a generic error when fetch rejects', async () => {
      vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Network failure'));

      render(<CardDetailModal card={mtgCard} {...defaultProps} />);

      await waitFor(() => {
        expect(
          screen.getByText('An unexpected error occurred while fetching card details.')
        ).toBeInTheDocument();
      });
    });
  });

  describe('closing the modal', () => {
    it('calls onClose when the close button is clicked', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(detailResponse({ name: 'Lightning Bolt' }));
      const user = userEvent.setup();

      render(<CardDetailModal card={mtgCard} {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /close modal/i }));

      expect(defaultProps.onClose).toHaveBeenCalledOnce();
    });

    it('calls onClose when Escape is pressed', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(detailResponse({ name: 'Lightning Bolt' }));
      const user = userEvent.setup();

      render(<CardDetailModal card={mtgCard} {...defaultProps} />);

      await user.keyboard('{Escape}');

      expect(defaultProps.onClose).toHaveBeenCalled();
    });
  });

  describe('remove card flow', () => {
    it('shows "Are you sure?" on first click and removes on second click', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      // First call: detail fetch
      fetchSpy.mockResolvedValueOnce(detailResponse({ name: 'Lightning Bolt' }));
      // Second call: DELETE
      fetchSpy.mockResolvedValueOnce(okDeleteResponse());

      const user = userEvent.setup();
      render(<CardDetailModal card={mtgCard} {...defaultProps} />);

      // Wait for detail to load
      await waitFor(() => {
        expect(screen.getByTestId('mtg-detail')).toBeInTheDocument();
      });

      // First click enters confirming state
      await user.click(screen.getByRole('button', { name: /remove from collection/i }));
      expect(screen.getByRole('button', { name: /are you sure/i })).toBeInTheDocument();

      // Second click triggers removal
      await user.click(screen.getByRole('button', { name: /are you sure/i }));

      await waitFor(() => {
        expect(defaultProps.onRemoved).toHaveBeenCalledOnce();
        expect(defaultProps.onClose).toHaveBeenCalled();
      });
    });
  });

  describe('quantity save flow', () => {
    it('saves new quantity and calls onQuantityUpdated', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      // Detail fetch
      fetchSpy.mockResolvedValueOnce(detailResponse({ name: 'Lightning Bolt' }));
      // PATCH
      fetchSpy.mockResolvedValueOnce(okPatchResponse());

      const user = userEvent.setup();
      render(<CardDetailModal card={mtgCard} {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByTestId('mtg-detail')).toBeInTheDocument();
      });

      const quantityInput = screen.getByRole('spinbutton', { name: /quantity owned/i });
      // Triple-click to select all, then type the new value
      await user.tripleClick(quantityInput);
      await user.keyboard('5');

      await user.click(screen.getByRole('button', { name: /save/i }));

      await waitFor(() => {
        expect(defaultProps.onQuantityUpdated).toHaveBeenCalledWith(5);
      });
    });
  });
});
