// =============================================================================
// HOOK — useCardSearch
// =============================================================================
// Generic TanStack Query hook for searching external TCG card APIs.
// Works with all supported games — each game maps to its own route handler under
// /api/cards/search/<game>.
//
// AI-assisted: query key shape and enabled guard for multi-game card search
// =============================================================================

import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import type { InfiniteData } from '@tanstack/react-query';
import type { ApiResponse, PaginatedCardResponse, TcgGame } from '@/types';

/**
 * Search for cards from an external TCG API.
 *
 * @param query - Card name to search for. Must be ≥ 2 characters to trigger a fetch.
 * @param game  - Which TCG adapter to use ('yugioh' | 'pokemon' | 'mtg').
 */
export function useCardSearch(query: string, game: TcgGame) {
  return useInfiniteQuery<
    PaginatedCardResponse,
    Error,
    InfiniteData<PaginatedCardResponse, number>,
    string[],
    number
  >({
    queryKey: ['cards', game, query],
    queryFn: async ({ pageParam }) => {
      const res = await fetch(
        `/api/cards/search/${game}?q=${encodeURIComponent(query)}&page=${pageParam}`
      );
      if (!res.ok) {
        throw new Error(`Card search failed with status ${res.status}`);
      }
      const body: ApiResponse<PaginatedCardResponse> = await res.json();
      return body.data;
    },
    // AI-assisted: keep previous pages visible while a new query key is loading.
    placeholderData: keepPreviousData,
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      lastPage.hasMore ? lastPageParam + 1 : undefined,
    // Match the server-side cache TTL so the client doesn't immediately
    // re-request data that was just cached at the route layer.
    staleTime: 5 * 60 * 1000,
    // Don't fire a request until the user has typed something meaningful.
    enabled: query.trim().length >= 2,
  });
}
