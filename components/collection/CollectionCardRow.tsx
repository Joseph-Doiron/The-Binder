'use client';

import Image from 'next/image';
import { useState } from 'react';

type CardCollectionRow = {
  card_id: string;
  card_name: string | null;
  card_art: string | null;
  card_set: string | null;
  card_number: string | null;
  notes: string | null;
};

interface CollectionCardRowProps {
  cards: CardCollectionRow[];
  collectionId: number;
}

const PAGE_SIZE = 5;

export default function CollectionCardRow({ cards, collectionId }: CollectionCardRowProps) {
  const [pageIndex, setPageIndex] = useState(0);

  // AI-assisted: chunks cards into fixed 5-card pages and animates a
  // horizontal slide between pages when arrow buttons are clicked.
  const pages: CardCollectionRow[][] = [];
  for (let index = 0; index < cards.length; index += PAGE_SIZE) {
    pages.push(cards.slice(index, index + PAGE_SIZE));
  }

  const canGoBack = pageIndex > 0;
  const canGoForward = pageIndex < pages.length - 1;

  const showPrevious = () => {
    setPageIndex((previous) => Math.max(previous - 1, 0));
  };

  const showNext = () => {
    setPageIndex((previous) => Math.min(previous + 1, pages.length - 1));
  };

  return (
    <div className="mt-5">
      {cards.length > PAGE_SIZE && (
        <div className="mb-3 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={showPrevious}
            disabled={!canGoBack}
            aria-label="Show previous cards"
            className="h-8 w-8 rounded-full border border-border text-sm text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
          >
            {'<'}
          </button>
          <button
            type="button"
            onClick={showNext}
            disabled={!canGoForward}
            aria-label="Show next cards"
            className="h-8 w-8 rounded-full border border-border text-sm text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
          >
            {'>'}
          </button>
        </div>
      )}

      <div className="overflow-hidden">
        <div
          className="flex transition-transform duration-300 ease-in-out"
          style={{ transform: `translateX(-${pageIndex * 100}%)` }}
        >
          {pages.map((pageCards, page) => (
            <div key={page} className="min-w-full">
              <ul className="grid grid-cols-5 gap-4">
                {pageCards.map((card) => (
                  <li
                    key={`${collectionId}-${card.card_id}`}
                    className="overflow-hidden rounded-lg border border-border bg-muted/20"
                  >
                    <div className="relative aspect-[3/4] w-full bg-muted">
                      {card.card_art ? (
                        <Image
                          src={card.card_art}
                          alt={card.card_name ?? 'Saved card image'}
                          fill
                          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 20vw"
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center px-3 text-center text-xs text-muted-foreground">
                          No image
                        </div>
                      )}
                    </div>
                    <div className="space-y-1 p-3">
                      <p className="line-clamp-2 text-sm font-semibold text-foreground">
                        {card.card_name ?? card.card_id}
                      </p>
                      {card.card_set && (
                        <p className="text-xs text-muted-foreground">Set: {card.card_set}</p>
                      )}
                      {card.card_number && (
                        <p className="text-xs text-muted-foreground">No: {card.card_number}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
