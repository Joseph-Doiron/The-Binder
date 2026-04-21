'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useCardCollectionState } from '@/hooks/useCardCollectionState';
import { CardAddControls } from '@/components/cards/CardAddControls';
import type { ExternalCard } from '@/types';

interface Props {
  card: ExternalCard;
}

export function PokemonCardResult({ card }: Props) {
  const cs = useCardCollectionState(card);
  const [imgError, setImgError] = useState(false);
  const isDisabled =
    cs.isAdding || !cs.selectedCollectionId || cs.collectionsLoading || !!cs.collectionsError;

  return (
    <div className="overflow-hidden rounded-2xl border border-border border-t-0">
      {/* Image */}
      <div className="relative aspect-5/7 w-full overflow-hidden bg-muted">
        {card.imageUrl && !imgError ? (
          <Image
            src={card.imageUrl}
            alt={card.name}
            fill
            className="object-contain"
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-1 p-4 text-center">
            <p className="text-sm font-semibold text-foreground">{card.name}</p>
            {card.type && <p className="text-xs text-muted-foreground">{card.type}</p>}
            {card.setName && <p className="text-xs text-muted-foreground">{card.setName}</p>}
            {card.cardNumber && <p className="text-xs text-muted-foreground">#{card.cardNumber}</p>}
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-4">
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
          onAdd={() => cs.addToCollection(card)}
        />
      </div>
    </div>
  );
}
