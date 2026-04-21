// =============================================================================
// TESTS — hooks/useCardSearch.ts
// =============================================================================
// Verifies the useCardSearch hook:
//   - Does not fetch when the query is shorter than 2 characters
//   - Hits the correct game-specific URL with an encoded query string
//   - Returns data parsed from the ApiResponse envelope
//   - Exposes an error when the fetch response is not ok
//
// Global fetch is mocked with vi.stubGlobal — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement } from 'react';
import { useCardSearch } from '@/hooks/useCardSearch';
import type { ExternalCard } from '@/types';

// AI-assisted: stub global fetch so the hook never makes real HTTP requests
const mockFetch = vi.fn();

const MOCK_CARD: ExternalCard = {
  id: '89631139',
  name: 'Blue-Eyes White Dragon',
  game: 'yugioh',
  type: 'Normal Monster',
  description: 'This legendary dragon is a powerful engine of destruction.',
  imageUrl: 'https://images.ygoprodeck.com/images/cards/89631139.jpg',
  attributes: { atk: 3000, def: 2500, level: 8 },
};

/** Create a fresh QueryClient + wrapper for each test to avoid shared cache state. */
function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Disable retries so errors propagate immediately in tests
        retry: false,
      },
    },
  });
  function TestWrapper({ children }: { children: React.ReactNode }) {
    return createElement(QueryClientProvider, { client: queryClient }, children);
  }
  return TestWrapper;
}

describe('useCardSearch()', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  // ---------------------------------------------------------------------------
  // enabled guard
  // ---------------------------------------------------------------------------

  it('does not fetch when query is an empty string', async () => {
    renderHook(() => useCardSearch('', 'yugioh'), {
      wrapper: createWrapper(),
    });

    // Give React Query a tick so any inadvertent fetch would have fired
    await new Promise((r) => setTimeout(r, 50));
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('does not fetch when query is a single character', async () => {
    renderHook(() => useCardSearch('a', 'yugioh'), {
      wrapper: createWrapper(),
    });

    await new Promise((r) => setTimeout(r, 50));
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('does not fetch when query is only whitespace', async () => {
    renderHook(() => useCardSearch('  ', 'yugioh'), {
      wrapper: createWrapper(),
    });

    await new Promise((r) => setTimeout(r, 50));
    expect(mockFetch).not.toHaveBeenCalled();
  });

  // ---------------------------------------------------------------------------
  // URL construction
  // ---------------------------------------------------------------------------

  it('fetches from the correct game-specific URL', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ data: { cards: [MOCK_CARD], hasMore: false } }),
    });

    renderHook(() => useCardSearch('blue-eyes', 'yugioh'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(mockFetch).toHaveBeenCalledOnce());
    const calledUrl: string = mockFetch.mock.calls[0][0];
    expect(calledUrl).toContain('/api/cards/search/yugioh');
    expect(calledUrl).toContain('page=1');
  });

  it('URL-encodes spaces in the query', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ data: { cards: [], hasMore: false } }),
    });

    renderHook(() => useCardSearch('blue eyes', 'yugioh'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(mockFetch).toHaveBeenCalledOnce());
    const calledUrl: string = mockFetch.mock.calls[0][0];
    expect(calledUrl).toContain('q=blue%20eyes');
  });

  // ---------------------------------------------------------------------------
  // Successful response
  // ---------------------------------------------------------------------------

  it('returns data from the ApiResponse envelope', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ data: { cards: [MOCK_CARD], hasMore: false } }),
    });

    const { result } = renderHook(() => useCardSearch('blue-eyes', 'yugioh'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.pages).toHaveLength(1);
    expect(result.current.data?.pages[0].cards).toHaveLength(1);
    expect(result.current.data?.pages[0].cards[0].id).toBe('89631139');
    expect(result.current.data?.pages[0].cards[0].game).toBe('yugioh');
  });

  it('returns an empty array when the API returns no results', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ data: { cards: [], hasMore: false } }),
    });

    const { result } = renderHook(() => useCardSearch('zzznoresults', 'yugioh'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.pages[0].cards).toEqual([]);
  });

  // ---------------------------------------------------------------------------
  // Error handling
  // ---------------------------------------------------------------------------

  it('sets isError when the fetch response is not ok', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 500 });

    const { result } = renderHook(() => useCardSearch('blue-eyes', 'yugioh'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(Error);
  });
});
