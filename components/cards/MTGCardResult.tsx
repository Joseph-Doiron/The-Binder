'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useCardCollectionState } from '@/hooks/useCardCollectionState';
import { CardAddControls } from '@/components/cards/CardAddControls';
import type { ExternalCard } from '@/types';

interface Props {
  card: ExternalCard;
}

export function MTGCardResult({ card }: Props) {
  const cs = useCardCollectionState(card);
  const isDisabled =
    cs.isAdding || !cs.selectedCollectionId || cs.collectionsLoading || !!cs.collectionsError;

  // Printings are embedded in card.printings by searchMtgCards — no separate fetch needed
  const printings = card.printings ?? [];
  const [selectedPrintingId, setSelectedPrintingId] = useState<string>(card.id);
  // Track which printing's image failed to avoid stale errors across card/printing changes
  const [imgErrorFor, setImgErrorFor] = useState<string | null>(null);

  // If selectedPrintingId doesn't belong to this card's printings, fall back to the primary card
  const selectedPrinting = printings.find((p) => p.id === selectedPrintingId);
  const displayCard = selectedPrinting
    ? {
        ...card,
        id: selectedPrinting.id,
        imageUrl: selectedPrinting.imageUrl,
        setName: selectedPrinting.setName,
        setCode: selectedPrinting.setCode,
        cardNumber: selectedPrinting.cardNumber,
        releasedAt: selectedPrinting.releasedAt,
      }
    : card;
  // Derived: error state is scoped to the currently displayed printing ID
  const imgError = imgErrorFor === displayCard.id;

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-background shadow-sm transition hover:shadow-md">
      {/* Image */}
      <div className="relative aspect-5/7 w-full overflow-hidden bg-muted">
        {displayCard.imageUrl && !imgError ? (
          <Image
            src={displayCard.imageUrl}
            alt={displayCard.name}
            fill
            className="object-contain"
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            onError={() => setImgErrorFor(displayCard.id)}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-1 p-4 text-center">
            <p className="text-sm font-semibold text-foreground">{displayCard.name}</p>
            {displayCard.type && (
              <p className="text-xs text-muted-foreground">{displayCard.type}</p>
            )}
            {displayCard.setName && (
              <p className="text-xs text-muted-foreground">{displayCard.setName}</p>
            )}
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-4">
        {/* Printings */}
        <div className="mt-0">
          {printings.length === 1 && (
            <p className="px-2 py-1 text-xs text-muted-foreground">
              {printings[0].setName ?? printings[0].setCode ?? printings[0].id}
              {printings[0].releasedAt ? ` (${printings[0].releasedAt.slice(0, 4)})` : ''}
            </p>
          )}
          {printings.length > 1 && (
            <select
              value={selectedPrintingId}
              onChange={(e) => {
                setSelectedPrintingId(e.target.value);
              }}
              className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              aria-label="Select printing"
            >
              {printings.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.setName ?? p.setCode ?? p.id}
                  {p.releasedAt ? ` (${p.releasedAt.slice(0, 4)})` : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Add to Collection */}
        <div className="mt-3">
          <CardAddControls
            quantityInputId={cs.quantityInputId}
            selectedQuantity={cs.selectedQuantity}
            isAdding={cs.isAdding}
            loading={cs.collectionsLoading || cs.isCollectionLookupLoading}
            disabled={isDisabled}
            collectionsError={cs.collectionsError}
            message={cs.message}
            ownedDisplay={cs.ownedDisplay}
            onQuantityChange={cs.onQuantityChange}
            onAdd={() => cs.addToCollection(displayCard)}
          />
        </div>
      </div>
    </div>
  );
}
