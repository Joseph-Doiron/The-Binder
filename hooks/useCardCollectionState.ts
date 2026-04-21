'use client';

// AI-assisted: extracts the identical per-card collection state logic shared by all
// *CardResult components into a single reusable hook.

import { normalizeCardId } from '@/lib/collections/gameIds';
import { useCollectionContext } from '@/contexts/CollectionContext';
import type { ExternalCard } from '@/types';

export interface CardCollectionState {
  collectionsLoading: boolean;
  collectionsError: string | null;
  selectedCollectionId: string;
  quantityInputId: string;
  selectedQuantity: number;
  isAdding: boolean;
  isCollectionLookupLoading: boolean;
  message: string;
  ownedDisplay: number | null;
  onQuantityChange: (quantity: number) => void;
  addToCollection: (cardToAdd: ExternalCard) => void;
}

/**
 * Returns all state and handlers needed for the "Add to Collection" section of
 * a card result component. Reads from CollectionContext; must be used within a
 * CollectionContext.Provider.
 */
export function useCardCollectionState(card: ExternalCard): CardCollectionState {
  const {
    collectionsLoading,
    collectionsError,
    selectedCollectionId,
    quantityByCardId,
    addingByCardId,
    messageByCardId,
    ownedCountByCardId,
    fetchedCardIds,
    failedOwnedCountIds,
    onQuantityChange,
    onAdd,
  } = useCollectionContext();

  const quantityInputId = `quantity-input-${card.id}`;
  const normalizedId = normalizeCardId(card.game, card.id);
  const selectedQuantity = quantityByCardId[card.id] ?? 1;
  const isAdding = addingByCardId[card.id] ?? false;
  const message = messageByCardId[card.id] ?? '';
  const ownedCount = ownedCountByCardId[normalizedId];
  const isCollectionLookupLoading =
    !fetchedCardIds.has(normalizedId) && !failedOwnedCountIds.has(normalizedId);
  const ownedDisplay = fetchedCardIds.has(normalizedId) ? (ownedCount ?? 0) : null;

  return {
    collectionsLoading,
    collectionsError,
    selectedCollectionId,
    quantityInputId,
    selectedQuantity,
    isAdding,
    isCollectionLookupLoading,
    message,
    ownedDisplay,
    onQuantityChange: (quantity: number) => onQuantityChange(card.id, quantity),
    addToCollection: (cardToAdd: ExternalCard) => {
      void onAdd(card.id, cardToAdd);
    },
  };
}
