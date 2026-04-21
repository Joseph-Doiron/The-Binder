import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const { mockUseCardSearch, mockFetch } = vi.hoisted(() => {
  const mockUseCardSearch = vi.fn();
  const mockFetch = vi.fn();
  return { mockUseCardSearch, mockFetch };
});

vi.mock('@/hooks/useCardSearch', () => ({
  useCardSearch: mockUseCardSearch,
}));

vi.mock('next/image', () => ({
  default: ({ alt }: { alt: string }) => <div role="img" aria-label={alt} />,
}));

import { CardSearchForm } from '@/components/cards/CardSearchForm';

function mockSearchState() {
  mockUseCardSearch.mockReturnValue({
    data: { pages: [{ cards: [], hasMore: false }] },
    isLoading: false,
    isFetching: false,
    isFetchingNextPage: false,
    isPlaceholderData: false,
    hasNextPage: false,
    fetchNextPage: vi.fn(),
    error: null,
  });
}

beforeEach(() => {
  mockSearchState();
  vi.stubGlobal('fetch', mockFetch);

  class MockIntersectionObserver {
    observe() {
      return undefined;
    }
    disconnect() {
      return undefined;
    }
    unobserve() {
      return undefined;
    }
  }

  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('CardSearchForm collection creation header', () => {
  it('shows only current game and all-game scope options', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: [] }),
    });

    render(<CardSearchForm />);

    const scopeSelect = await screen.findByLabelText(/collection game scope/i);

    expect(screen.getByRole('option', { name: /magic: the gathering only/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /all games/i })).toBeInTheDocument();
    expect(scopeSelect).toHaveValue('mtg');
    expect(screen.queryByRole('option', { name: /pokémon only/i })).not.toBeInTheDocument();
  });

  it('tracks selected search game unless scope is set to all', async () => {
    const user = userEvent.setup();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: [] }),
    });

    render(<CardSearchForm />);

    const scopeSelect = await screen.findByLabelText(/collection game scope/i);
    const gameSelect = screen.getByLabelText(/^game$/i);

    await user.selectOptions(gameSelect, 'yugioh');

    await waitFor(() => {
      expect(scopeSelect).toHaveValue('yugioh');
      expect(screen.getByRole('option', { name: /yu-gi-oh! only/i })).toBeInTheDocument();
    });

    await user.selectOptions(scopeSelect, 'all');
    await user.selectOptions(gameSelect, 'pokemon');

    await waitFor(() => {
      expect(scopeSelect).toHaveValue('all');
      expect(screen.getByRole('option', { name: /pokémon only/i })).toBeInTheDocument();
    });
  });

  it('creates a collection and reloads collections list', async () => {
    const user = userEvent.setup();

    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: [] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            data: { collectionId: 9, collectionName: 'Search Binder', game: 'mtg' },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            data: [{ collectionId: 9, collectionName: 'Search Binder', gameId: 1 }],
          }),
      });

    render(<CardSearchForm />);

    await user.type(await screen.findByLabelText(/collection name/i), 'Search Binder');
    await user.click(screen.getByRole('button', { name: /^create$/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Collection "Search Binder" created.');
    });

    expect(mockFetch).toHaveBeenNthCalledWith(1, '/api/collections');
    expect(mockFetch).toHaveBeenNthCalledWith(
      2,
      '/api/collections',
      expect.objectContaining({
        method: 'POST',
      })
    );

    const secondCall = mockFetch.mock.calls[2 - 1] as [string, RequestInit];
    const requestBody = JSON.parse(String(secondCall[1].body));
    expect(requestBody).toEqual({
      collectionName: 'Search Binder',
      game: 'mtg',
    });

    expect(mockFetch).toHaveBeenNthCalledWith(3, '/api/collections');
  });
});

vi.mock('next/image', () => ({
  default: ({ alt }: { alt: string }) => <div role="img" aria-label={alt} />,
}));
