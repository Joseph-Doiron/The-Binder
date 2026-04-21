// =============================================================================
// CLIENT COMPONENT — CardSearchForm
// =============================================================================
// Provides search UI for finding TCG cards across different games.
// Uses useCardSearch hook to fetch results from external APIs.
//
// AI-assisted: search form state, game selector, results grid layout
// =============================================================================

'use client';

import { useState, useEffect, useRef } from 'react';
import { useCardSearch } from '@/hooks/useCardSearch';
import { gameToGameId, normalizeCardId } from '@/lib/collections/gameIds';
import { CollectionContext } from '@/contexts/CollectionContext';
import { CollectionSelect } from '@/components/cards/CollectionSelect';
import { CardSearchResultsSkeleton } from '@/components/cards/CardLoadingSkeletons';
import { PokemonCardResult } from '@/components/cards/PokemonCardResult';
import { YugiohCardResult } from '@/components/cards/YugiohCardResult';
import { MTGCardResult } from '@/components/cards/MTGCardResult';
import type {
  TcgGame,
  ExternalCard,
  ApiResponse,
  ApiError,
  CollectionOption,
  AddCardResponse,
} from '@/types';

const DEBOUNCE_MS = 250;

interface CardSearchFormProps {
  /** Optional AI search panel rendered inside the "AI Identify" tab. */
  aiSearchSlot?: React.ReactNode;
}

export function CardSearchForm({ aiSearchSlot }: CardSearchFormProps = {}) {
  const [searchMode, setSearchMode] = useState<'text' | 'ai'>('text');
  const [query, setQuery] = useState('');
  const [game, setGame] = useState<TcgGame>('mtg');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const hasSentTourSearchEvent = useRef(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    function onScroll() {
      setShowBackToTop(window.scrollY > 400);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const [collections, setCollections] = useState<CollectionOption[]>([]);
  const [collectionsLoading, setCollectionsLoading] = useState(false);
  const [collectionsError, setCollectionsError] = useState<string | null>(null);
  const [selectedCollectionId, setSelectedCollectionId] = useState('');
  const [quantityByCardId, setQuantityByCardId] = useState<Record<string, number>>({});
  const [addingByCardId, setAddingByCardId] = useState<Record<string, boolean>>({});
  const [messageByCardId, setMessageByCardId] = useState<Record<string, string>>({});
  const [ownedCountByCardId, setOwnedCountByCardId] = useState<Record<string, number>>({});
  const [fetchedCardIds, setFetchedCardIds] = useState<ReadonlySet<string>>(new Set());
  const [failedOwnedCountIds, setFailedOwnedCountIds] = useState<ReadonlySet<string>>(new Set());

  // AI-assisted: debounce the search query to avoid hammering the API on every keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
      // AI-assisted: fire a tour event when a search is performed (once per query session)
      if (query.trim().length >= 2 && !hasSentTourSearchEvent.current) {
        hasSentTourSearchEvent.current = true;
        window.dispatchEvent(new CustomEvent('tour:search-performed'));
      }
      if (query.trim().length < 2) {
        hasSentTourSearchEvent.current = false;
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const {
    data,
    isLoading,
    isFetching,
    isFetchingNextPage,
    isPlaceholderData,
    hasNextPage,
    fetchNextPage,
    error,
  } = useCardSearch(debouncedQuery, game);

  const cards = data?.pages.flatMap((page) => page.cards) ?? [];

  // Fetch owned quantities for all currently visible cards
  async function fetchOwnedCounts(visibleCards: ExternalCard[]) {
    if (visibleCards.length === 0) return;
    const normalizedIds = Array.from(
      new Set(
        visibleCards
          .map((card) => normalizeCardId(card.game, card.id))
          .filter((normalizedId) => !fetchedCardIds.has(normalizedId))
      )
    );
    if (normalizedIds.length === 0) return;

    setFailedOwnedCountIds((prev) => {
      const next = new Set(prev);
      for (const normalizedId of normalizedIds) {
        next.delete(normalizedId);
      }
      return next;
    });

    const ids = normalizedIds.join(',');
    try {
      const res = await fetch(`/api/cards/quantities?ids=${encodeURIComponent(ids)}`);
      if (!res.ok) return;
      const body = (await res.json()) as ApiResponse<Record<string, number>>;
      setOwnedCountByCardId((prev) => ({ ...prev, ...body.data }));
      setFetchedCardIds((prev) => new Set([...prev, ...normalizedIds]));
      setFailedOwnedCountIds((prev) => {
        const next = new Set(prev);
        for (const normalizedId of normalizedIds) {
          next.delete(normalizedId);
        }
        return next;
      });
    } catch {
      // Non-critical — counts just won’t be shown if this fails
      setFailedOwnedCountIds((prev) => new Set([...prev, ...normalizedIds]));
    }
  }

  const activeCollections = collections.filter(
    (collection) => collection.gameId === null || collection.gameId === gameToGameId(game)
  );

  async function loadCollections() {
    setCollectionsLoading(true);
    setCollectionsError(null);

    try {
      const response = await fetch('/api/collections');
      if (!response.ok) {
        const apiError = (await response.json()) as ApiError;
        throw new Error(apiError.message || 'Failed to load collections');
      }

      const body = (await response.json()) as ApiResponse<CollectionOption[]>;
      setCollections(body.data);
    } catch (caughtError) {
      const message =
        caughtError instanceof Error ? caughtError.message : 'Failed to load collections';
      setCollectionsError(message);
    } finally {
      setCollectionsLoading(false);
    }
  }

  async function handleAddCardToCollection(baseCardId: string, card: ExternalCard) {
    if (!selectedCollectionId) {
      setMessageByCardId((prev) => ({ ...prev, [baseCardId]: 'Select a collection first.' }));
      return;
    }

    const quantityToAdd = quantityByCardId[baseCardId] ?? 1;

    setAddingByCardId((prev) => ({ ...prev, [baseCardId]: true }));
    setMessageByCardId((prev) => ({ ...prev, [baseCardId]: '' }));

    try {
      const response = await fetch(`/api/collections/${selectedCollectionId}/cards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          card: {
            id: card.id,
            name: card.name,
            game: card.game,
            imageUrl: card.imageUrl,
            setName: card.setName,
            cardNumber: card.cardNumber,
          },
          quantity: quantityToAdd,
        }),
      });

      if (!response.ok) {
        const apiError = (await response.json()) as ApiError;
        throw new Error(apiError.message || 'Failed to add card to collection');
      }

      const body = (await response.json()) as ApiResponse<AddCardResponse>;
      // Update owned count immediately from the response, then it will also
      // be refreshed on the next card-list change via fetchOwnedCounts.
      const normalizedId = normalizeCardId(card.game, baseCardId);
      setOwnedCountByCardId((prev) => ({ ...prev, [normalizedId]: body.data.quantity }));
      setFetchedCardIds((prev) => new Set([...prev, normalizedId]));
      setMessageByCardId((prev) => ({ ...prev, [baseCardId]: '' }));
      // AI-assisted: fire tour event when a card is successfully added to a collection
      window.dispatchEvent(new CustomEvent('tour:card-added'));
    } catch (caughtError) {
      const message =
        caughtError instanceof Error ? caughtError.message : 'Failed to add card to collection';
      setMessageByCardId((prev) => ({ ...prev, [baseCardId]: message }));
    } finally {
      setAddingByCardId((prev) => ({ ...prev, [baseCardId]: false }));
    }
  }

  function handleCollectionChange(collectionId: string) {
    setSelectedCollectionId(collectionId);
  }

  function handleQuantityChange(cardId: string, quantity: number) {
    setQuantityByCardId((prev) => ({ ...prev, [cardId]: quantity }));
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Query is automatically managed by state, hook handles fetching
  };

  useEffect(() => {
    void loadCollections();
  }, []);

  // Fetch owned counts whenever the visible card list changes.
  // cardIdsKey is a stable string derived from cards — avoids new-array-identity re-runs.
  const cardIdsKey = cards.map((c) => c.id).join(',');
  useEffect(() => {
    void fetchOwnedCounts(cards);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardIdsKey]);

  // Reset selected collection if it no longer matches the current game filter
  useEffect(() => {
    if (!selectedCollectionId) return;
    const stillValid = activeCollections.some(
      (c) => String(c.collectionId) === selectedCollectionId
    );
    if (!stillValid) {
      setSelectedCollectionId('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  useEffect(() => {
    const sentinel = sentinelRef.current;

    if (
      !sentinel ||
      debouncedQuery.trim().length < 2 ||
      !hasNextPage ||
      isFetchingNextPage ||
      isPlaceholderData
    ) {
      return;
    }

    // AI-assisted: use a sentinel near the bottom of the grid to fetch the next page.
    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (entry?.isIntersecting) {
          void fetchNextPage();
        }
      },
      {
        rootMargin: '200px 0px',
      }
    );

    observer.observe(sentinel);

    return () => {
      observer.disconnect();
    };
  }, [debouncedQuery, fetchNextPage, hasNextPage, isFetchingNextPage, isPlaceholderData]);

  return (
    <CollectionContext.Provider
      value={{
        collections: activeCollections,
        allCollections: collections,
        collectionsLoading,
        collectionsError,
        selectedCollectionId,
        quantityByCardId,
        addingByCardId,
        messageByCardId,
        ownedCountByCardId,
        fetchedCardIds,
        failedOwnedCountIds,
        fetchCountsForCards: fetchOwnedCounts,
        onCollectionChange: handleCollectionChange,
        onQuantityChange: handleQuantityChange,
        onAdd: handleAddCardToCollection,
      }}
    >
      <div className="space-y-6">
        {/* --- Search Mode Tabs --- */}
        {aiSearchSlot && (
          <div className="flex gap-1 rounded-lg border border-border bg-muted/30 p-1">
            <button
              type="button"
              onClick={() => setSearchMode('text')}
              className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition ${
                searchMode === 'text'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Search by Name
            </button>
            <button
              type="button"
              onClick={() => setSearchMode('ai')}
              className={`flex flex-1 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition ${
                searchMode === 'ai'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              AI Identify
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary ring-1 ring-primary/20">
                Premium
              </span>
            </button>
          </div>
        )}

        {/* --- AI Search Tab Content --- */}
        {aiSearchSlot && searchMode === 'ai' && <div>{aiSearchSlot}</div>}

        {/* --- Search Form and Results (text mode) --- */}
        {(!aiSearchSlot || searchMode === 'text') && (
          <>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                {/* Search Input */}
                <div className="sm:col-span-2">
                  <label htmlFor="search" className="block text-sm font-medium text-foreground">
                    {game === 'pokemon' ? 'Card Name / ID' : 'Card Name'}
                  </label>
                  <input
                    data-tour="search-input"
                    id="search"
                    type="text"
                    placeholder={
                      game === 'pokemon'
                        ? 'e.g., Pikachu, #136…'
                        : 'e.g., Lightning Bolt, Blue Eyes, Pikachu…'
                    }
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="mt-2 h-10 w-full rounded-lg border border-border bg-background px-4 text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  {query.length > 0 && query.length < 2 && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      Type at least 2 characters to search
                    </p>
                  )}
                  {game === 'pokemon' && query.length === 0 && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Tip: use &quot;#136&quot; to filter by card number
                    </p>
                  )}
                </div>

                {/* Game Selector + Collection Selector — wrapped for tour anchor */}
                <div
                  data-tour="game-collection-selectors"
                  className="sm:col-span-2 grid grid-cols-1 gap-4 sm:grid-cols-2"
                >
                  {/* Game Selector */}
                  <div>
                    <label htmlFor="game" className="block text-sm font-medium text-foreground">
                      Game
                    </label>
                    <select
                      id="game"
                      value={game}
                      onChange={(e) => {
                        const value = e.target.value;
                        if (value === 'mtg' || value === 'yugioh' || value === 'pokemon') {
                          setGame(value);
                        }
                      }}
                      className="mt-2 h-10 w-full rounded-lg border border-border bg-background px-4 text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="mtg">Magic: The Gathering</option>
                      <option value="yugioh">Yu-Gi-Oh!</option>
                      <option value="pokemon">Pokémon</option>
                    </select>
                  </div>

                  {/* Collection Selector */}
                  <CollectionSelect
                    id="global-collection-select"
                    collections={activeCollections}
                    value={selectedCollectionId}
                    onChange={handleCollectionChange}
                    loading={collectionsLoading}
                    error={collectionsError}
                    emptyMessage={
                      collections.length > 0
                        ? 'No collections match this game.'
                        : 'No collections yet.'
                    }
                  />
                </div>
                {/* end game-collection-selectors wrapper */}
              </div>
            </form>

            {/* --- Loading State --- */}
            {isLoading && debouncedQuery.length >= 2 && (
              <div className="space-y-4 py-2">
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  Searching for cards...
                </p>
                <CardSearchResultsSkeleton />
              </div>
            )}

            {/* --- Error State --- */}
            {error && debouncedQuery.length >= 2 && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4">
                <p className="text-sm font-medium text-red-900">Search failed</p>
                <p className="mt-1 text-sm text-red-700">{error.message}</p>
              </div>
            )}

            {/* --- No Results --- */}
            {!isLoading && !error && debouncedQuery.length >= 2 && cards.length === 0 && (
              <div className="text-center py-12">
                <p className="text-muted-foreground">
                  No cards found matching &quot;{debouncedQuery}&quot;
                </p>
              </div>
            )}

            {/* --- Results Grid --- */}
            {cards.length > 0 && (
              <div data-tour="card-results">
                <p className="mb-4 text-sm text-muted-foreground">
                  Showing {cards.length} card{cards.length !== 1 ? 's' : ''}
                </p>
                {isFetching && !isFetchingNextPage && !isLoading && (
                  <p className="mb-4 text-sm text-muted-foreground">Updating results...</p>
                )}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 md:gap-4 lg:grid-cols-5 lg:gap-6">
                  {cards.map((card) => (
                    <CardResult key={card.id} card={card} />
                  ))}
                </div>
                <div ref={sentinelRef} className="h-1 w-full" aria-hidden="true" />
                {isFetchingNextPage && (
                  <div className="space-y-4 py-6">
                    <p className="text-sm text-muted-foreground" aria-live="polite">
                      Loading more cards...
                    </p>
                    <CardSearchResultsSkeleton count={4} />
                  </div>
                )}
              </div>
            )}

            {/* --- Empty State --- */}
            {!isLoading && query.length < 2 && cards.length === 0 && (
              <div className="rounded-lg border border-border bg-muted p-8 text-center">
                <p className="text-muted-foreground">
                  Start typing a card name to search{' '}
                  {game === 'mtg'
                    ? 'Magic: The Gathering'
                    : game === 'yugioh'
                      ? 'Yu-Gi-Oh!'
                      : 'Pokémon'}{' '}
                  cards.
                </p>
              </div>
            )}
          </>
        )}
      </div>

      {/* --- Back to Top --- */}
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        className={`fixed bottom-6 right-6 z-50 rounded-full bg-primary p-3 text-primary-foreground shadow-lg transition-all duration-300 hover:bg-primary/90 ${
          showBackToTop
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
        aria-label="Back to top"
        aria-hidden={!showBackToTop}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m18 15-6-6-6 6" />
        </svg>
      </button>
    </CollectionContext.Provider>
  );
}

// =============================================================================
// Card Result — routes to the correct game-specific component
// =============================================================================

export function CardResult({ card }: { card: ExternalCard }) {
  if (card.game === 'pokemon') return <PokemonCardResult card={card} />;
  if (card.game === 'yugioh') return <YugiohCardResult card={card} />;
  return <MTGCardResult card={card} />;
}
