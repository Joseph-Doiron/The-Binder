'use client';

// =============================================================================
// CollectionPreviewPanel — card carousel for a single collection
// =============================================================================
// A self-contained preview panel for one collection. Fetches up to 10 cards
// from Supabase on mount, renders them in responsive pages (2 on mobile, 5 on desktop)
// with ← → pagination, and shows a "View Full Collection" link.
//
// Used by AllCollectionsGrid to render every collection in stacked mode.
// Used naming/logic is extracted verbatim from CollectionPreview so the two
// view modes are visually consistent.
// =============================================================================

// AI-assisted: single-collection card carousel extracted for reuse in all-collections stacked view

import { useEffect, useState, useCallback, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';

interface PreviewCard {
  card_id: string;
  card_name: string | null;
  card_art: string | null;
}

interface CollectionPreviewPanelProps {
  collectionId: number;
  collectionName: string;
  /** Name of the game this collection belongs to, or null for all-games collections. */
  gameName: string | null;
}

const MOBILE_PAGE_SIZE = 2;
const DESKTOP_PAGE_SIZE = 5;
const MAX_CARDS = 10;

export default function CollectionPreviewPanel({
  collectionId,
  collectionName,
  gameName,
}: CollectionPreviewPanelProps) {
  const [cards, setCards] = useState<PreviewCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [cardsPerPage, setCardsPerPage] = useState(DESKTOP_PAGE_SIZE);
  const touchStartX = useRef<number | null>(null);

  const fetchCards = useCallback(async () => {
    setLoading(true);
    setError(null);
    setPageIndex(0);

    try {
      const supabase = createClient();
      const { data, error: fetchError } = await supabase
        .from('CardCollection')
        .select('card_id, card_name, card_art')
        .eq('collection_id', collectionId)
        .order('card_name', { ascending: true })
        .limit(MAX_CARDS);

      if (fetchError) {
        setError('Could not load cards.');
        setCards([]);
      } else {
        setCards((data ?? []) as PreviewCard[]);
      }
    } catch {
      setError('Could not load cards.');
      setCards([]);
    } finally {
      setLoading(false);
    }
  }, [collectionId]);

  useEffect(() => {
    void fetchCards();
  }, [fetchCards]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 767px)');

    const updateCardsPerPage = () => {
      setCardsPerPage(mediaQuery.matches ? MOBILE_PAGE_SIZE : DESKTOP_PAGE_SIZE);
    };

    updateCardsPerPage();
    mediaQuery.addEventListener('change', updateCardsPerPage);

    return () => {
      mediaQuery.removeEventListener('change', updateCardsPerPage);
    };
  }, []);

  useEffect(() => {
    setPageIndex((previous) => {
      const maxIndex = Math.max(Math.ceil(cards.length / cardsPerPage) - 1, 0);
      return Math.min(previous, maxIndex);
    });
  }, [cards.length, cardsPerPage]);

  // Build pages of cardsPerPage
  const pages: PreviewCard[][] = [];
  for (let i = 0; i < cards.length; i += cardsPerPage) {
    pages.push(cards.slice(i, i + cardsPerPage));
  }
  const canGoBack = pageIndex > 0;
  const canGoForward = pageIndex < pages.length - 1;

  return (
    <div>
      {/* Collection heading + game label */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-foreground">{collectionName}</h3>
          {gameName && <p className="mt-0.5 text-xs text-muted-foreground">{gameName}</p>}
        </div>

        {/* Pagination arrows — only shown when more than one responsive page exists */}
        {cards.length > cardsPerPage && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPageIndex((p) => Math.max(p - 1, 0))}
              disabled={!canGoBack}
              aria-label={`Show previous cards in ${collectionName}`}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-sm text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              ←
            </button>
            <button
              type="button"
              onClick={() => setPageIndex((p) => Math.min(p + 1, pages.length - 1))}
              disabled={!canGoForward}
              aria-label={`Show next cards in ${collectionName}`}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-sm text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              →
            </button>
          </div>
        )}
      </div>

      {/* Loading / error / empty states */}
      {loading && (
        <p className="mt-4 text-sm text-muted-foreground" aria-live="polite">
          Loading cards…
        </p>
      )}

      {error && (
        <p className="mt-4 text-sm text-red-600" role="alert" aria-live="polite">
          {error}
        </p>
      )}

      {!loading && !error && cards.length === 0 && (
        <p className="mt-4 text-sm text-muted-foreground">No cards yet — start adding some!</p>
      )}

      {/* AI-assisted: carousel with smooth translateX slide transition between pages */}
      {!loading && !error && cards.length > 0 && (
        <div
          className="mt-4 overflow-hidden"
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const delta = touchStartX.current - e.changedTouches[0].clientX;
            if (delta > 40 && canGoForward) setPageIndex((p) => p + 1);
            if (delta < -40 && canGoBack) setPageIndex((p) => p - 1);
            touchStartX.current = null;
          }}
        >
          <div
            className="flex transition-transform duration-500 ease-in-out"
            style={{ transform: `translateX(-${pageIndex * 100}%)` }}
          >
            {pages.map((pageCards, pIdx) => (
              <ul
                key={pIdx}
                className="min-w-full gap-2 sm:gap-3 lg:gap-4"
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${cardsPerPage}, minmax(0, 1fr))`,
                }}
              >
                {pageCards.map((card) => (
                  <li
                    key={card.card_id}
                    className="overflow-hidden rounded-lg border border-border bg-muted/20"
                  >
                    <div className="relative aspect-5/7 w-full bg-muted">
                      {card.card_art ? (
                        <Image
                          src={card.card_art}
                          alt={card.card_name ?? 'Card image'}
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
                    <div className="p-1 sm:p-2">
                      <p className="line-clamp-2 text-xs font-semibold text-foreground">
                        {card.card_name ?? card.card_id}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      )}

      {/* View Full Collection link */}
      <div className="mt-4">
        <Link
          href={`/dashboard/collections/${collectionId}/cards`}
          className="inline-block rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
        >
          View Full Collection
        </Link>
      </div>
    </div>
  );
}
