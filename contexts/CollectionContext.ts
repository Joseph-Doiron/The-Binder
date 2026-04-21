'use client';

import { createContext, useContext } from 'react';
import type { CollectionOption, ExternalCard } from '@/types';

export interface CollectionContextValue {
  /** Collections filtered to the currently selected game (for text search). */
  collections: CollectionOption[];
  /** All collections regardless of game — used by the AI panel. */
  allCollections: CollectionOption[];
  collectionsLoading: boolean;
  collectionsError: string | null;
  selectedCollectionId: string;
  quantityByCardId: Record<string, number>;
  addingByCardId: Record<string, boolean>;
  messageByCardId: Record<string, string>;
  /** Total owned quantity per card after the last successful add. */
  ownedCountByCardId: Record<string, number>;
  /** Set of normalized card IDs whose owned count has been confirmed by a fetch. */
  fetchedCardIds: ReadonlySet<string>;
  /** Set of normalized card IDs whose last owned-count lookup failed. */
  failedOwnedCountIds: ReadonlySet<string>;
  /** Fetch owned counts for an arbitrary set of cards (e.g. AI results). */
  fetchCountsForCards: (cards: ExternalCard[]) => Promise<void>;
  onCollectionChange: (collectionId: string) => void;
  onQuantityChange: (cardId: string, quantity: number) => void;
  onAdd: (baseCardId: string, card: ExternalCard) => Promise<void>;
}

export const CollectionContext = createContext<CollectionContextValue | null>(null);

export function useCollectionContext(): CollectionContextValue {
  const ctx = useContext(CollectionContext);
  if (!ctx)
    throw new Error('useCollectionContext must be used within a CollectionContext.Provider');
  return ctx;
}
