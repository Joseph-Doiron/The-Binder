'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import type { CollectionOption } from '@/types';

interface PreviewCard {
  card_id: string;
  card_name: string | null;
  card_art: string | null;
}

interface CollectionPreviewProps {
  collections: Pick<CollectionOption, 'collectionId' | 'collectionName'>[];
}

const MOBILE_PAGE_SIZE = 2;
const DESKTOP_PAGE_SIZE = 5;
const MAX_CARDS = 10;

// AI-assisted: dashboard collection preview panel with responsive pagination (2 cards on mobile, 5 on desktop)
export default function CollectionPreview({ collections }: CollectionPreviewProps) {
  const [selectedId, setSelectedId] = useState<string>(
    collections.length > 0 ? String(collections[0].collectionId) : ''
  );
  const [cards, setCards] = useState<PreviewCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [cardsPerPage, setCardsPerPage] = useState(DESKTOP_PAGE_SIZE);
  const touchStartX = useRef<number | null>(null);

  const selectedName =
    collections.find((c) => String(c.collectionId) === selectedId)?.collectionName ?? '';

  const fetchCards = useCallback(async (collectionId: string) => {
    if (!collectionId) return;

    setLoading(true);
    setError(null);
    setPageIndex(0);

    try {
      const supabase = createClient();
      const { data, error: fetchError } = await supabase
        .from('CardCollection')
        .select('card_id, card_name, card_art')
        .eq('collection_id', Number(collectionId))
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
  }, []);

  useEffect(() => {
    void fetchCards(selectedId);
  }, [selectedId, fetchCards]);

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

  // Keep selectedId in sync if collections list changes (e.g. after creating a new collection)
  useEffect(() => {
    if (collections.length === 0) {
      setSelectedId('');
      setCards([]);
      return;
    }
    const exists = collections.some((c) => String(c.collectionId) === selectedId);
    if (!exists) {
      setSelectedId(String(collections[0].collectionId));
    }
  }, [collections, selectedId]);

  // Pagination
  const pages: PreviewCard[][] = [];
  for (let i = 0; i < cards.length; i += cardsPerPage) {
    pages.push(cards.slice(i, i + cardsPerPage));
  }
  const canGoBack = pageIndex > 0;
  const canGoForward = pageIndex < pages.length - 1;

  useEffect(() => {
    setPageIndex((previous) => {
      const maxIndex = Math.max(Math.ceil(cards.length / cardsPerPage) - 1, 0);
      return Math.min(previous, maxIndex);
    });
  }, [cards.length, cardsPerPage]);

  if (collections.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No collections yet — create one above to get started!
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {/* Collection selector */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="w-full sm:max-w-md">
          <label
            htmlFor="preview-collection-picker"
            className="block text-sm font-medium text-foreground"
          >
            Choose a collection
          </label>
          <select
            id="preview-collection-picker"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {collections.map((c) => (
              <option key={c.collectionId} value={c.collectionId}>
                {c.collectionName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Preview panel */}
      {selectedId && (
        <div>
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-foreground">{selectedName}</h3>
            {cards.length > cardsPerPage && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPageIndex((p) => Math.max(p - 1, 0))}
                  disabled={!canGoBack}
                  aria-label="Show previous cards"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-sm text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => setPageIndex((p) => Math.min(p + 1, pages.length - 1))}
                  disabled={!canGoForward}
                  aria-label="Show next cards"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-sm text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                >
                  →
                </button>
              </div>
            )}
          </div>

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

          <div className="mt-4">
            <Link
              href={`/dashboard/collections/${selectedId}/cards`}
              className="inline-block rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
            >
              View Full Collection
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
