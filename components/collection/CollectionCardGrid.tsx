'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { CollectionCardWithGame } from '@/types';
import CardThumbnail from '@/components/collection/CardThumbnail';
import CardDetailModal from '@/components/collection/CardDetailModal';

interface CollectionCardGridProps {
  cards: CollectionCardWithGame[];
  collectionId: number;
}

type SortField = 'name' | 'setName' | 'cardNumber' | 'quantity';
type SortDirection = 'asc' | 'desc';
type ViewMode = 'grid' | 'compact';

const SORT_FIELD_VALUES: SortField[] = ['name', 'setName', 'cardNumber', 'quantity'];
const SORT_DIRECTION_VALUES: SortDirection[] = ['asc', 'desc'];
const VIEW_MODE_VALUES: ViewMode[] = ['grid', 'compact'];

function parseSortField(value: string): SortField {
  return SORT_FIELD_VALUES.find((field) => field === value) ?? 'name';
}

function parseSortDirection(value: string): SortDirection {
  return SORT_DIRECTION_VALUES.find((direction) => direction === value) ?? 'asc';
}

function parseViewMode(value: string): ViewMode {
  return VIEW_MODE_VALUES.find((mode) => mode === value) ?? 'grid';
}

export default function CollectionCardGrid({ cards, collectionId }: CollectionCardGridProps) {
  const [selectedCard, setSelectedCard] = useState<CollectionCardWithGame | null>(null);
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const router = useRouter();

  // AI-assisted: sorts collection cards client-side by selected field and direction,
  // including numeric quantity sorting and mixed alphanumeric card-number sorting.
  const sortedCards = useMemo(() => {
    const valueByField = (card: CollectionCardWithGame): string => {
      if (sortField === 'setName') {
        return card.card_set ?? '';
      }

      if (sortField === 'cardNumber') {
        return card.card_number ?? '';
      }

      if (sortField === 'quantity') {
        return String(card.quantity);
      }

      return card.card_name ?? '';
    };

    return [...cards].sort((leftCard, rightCard) => {
      if (sortField === 'quantity') {
        const quantityComparison = leftCard.quantity - rightCard.quantity;
        return sortDirection === 'asc' ? quantityComparison : -quantityComparison;
      }

      const leftValue = valueByField(leftCard).trim();
      const rightValue = valueByField(rightCard).trim();

      if (leftValue.length === 0 && rightValue.length === 0) {
        return 0;
      }

      if (leftValue.length === 0) {
        return 1;
      }

      if (rightValue.length === 0) {
        return -1;
      }

      const baseComparison = leftValue.localeCompare(rightValue, undefined, {
        numeric: true,
        sensitivity: 'base',
      });

      return sortDirection === 'asc' ? baseComparison : -baseComparison;
    });
  }, [cards, sortDirection, sortField]);

  return (
    <>
      <section
        className="mb-4 rounded-lg border border-border bg-muted/20 p-3 sm:p-4"
        aria-label="Card sorting options"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-4">
          <div className="flex-1">
            <label
              htmlFor="sort-field"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-foreground"
            >
              Sort By
            </label>
            <select
              id="sort-field"
              value={sortField}
              onChange={(event) => setSortField(parseSortField(event.target.value))}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <option value="name">Name</option>
              <option value="setName">Set Name</option>
              <option value="cardNumber">Card Number</option>
              <option value="quantity">Quantity Owned</option>
            </select>
          </div>

          <div className="flex-1">
            <label
              htmlFor="sort-direction"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-foreground"
            >
              Order
            </label>
            <select
              id="sort-direction"
              value={sortDirection}
              onChange={(event) => setSortDirection(parseSortDirection(event.target.value))}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <option value="asc">Ascending</option>
              <option value="desc">Descending</option>
            </select>
          </div>

          <div className="flex-1">
            <label
              htmlFor="view-mode"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-foreground"
            >
              View
            </label>
            <select
              id="view-mode"
              value={viewMode}
              onChange={(event) => setViewMode(parseViewMode(event.target.value))}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <option value="grid">Grid</option>
              <option value="compact">Compact</option>
            </select>
          </div>
        </div>
      </section>

      {viewMode === 'grid' ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
          {sortedCards.map((card) => (
            <CardThumbnail key={card.card_id} card={card} onClick={() => setSelectedCard(card)} />
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-background">
          {/* AI-assisted: renders a dense spreadsheet-like card list with text only. */}
          <table className="w-full min-w-[700px] border-collapse text-left text-xs sm:text-sm">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Name
                </th>
                <th scope="col" className="hidden px-3 py-2 font-medium sm:table-cell">
                  Set
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Card #
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Owned
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedCards.map((card) => (
                <tr
                  key={card.card_id}
                  className="border-t border-border/70 align-top hover:bg-muted/20"
                >
                  <td className="px-3 py-2 font-medium text-foreground">
                    <p>{card.card_name ?? card.card_id}</p>
                    <p className="mt-0.5 text-[11px] font-normal text-muted-foreground sm:hidden">
                      {card.card_set ?? '-'}
                    </p>
                  </td>
                  <td className="hidden px-3 py-2 text-muted-foreground sm:table-cell">
                    {card.card_set ?? '-'}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{card.card_number ?? '-'}</td>
                  <td className="px-3 py-2 text-foreground">{card.quantity}</td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => setSelectedCard(card)}
                      className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedCard && (
        <CardDetailModal
          card={selectedCard}
          collectionId={collectionId}
          onClose={() => setSelectedCard(null)}
          onRemoved={() => router.refresh()}
          onQuantityUpdated={(newQuantity) => {
            setSelectedCard((prev) => (prev ? { ...prev, quantity: newQuantity } : null));
            router.refresh();
          }}
        />
      )}
    </>
  );
}
