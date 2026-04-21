'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import type { CollectionCardWithGame } from '@/types';
import MTGCardDetail from '@/components/collection/MTGCardDetail';
import PokemonCardDetail from '@/components/collection/PokemonCardDetail';
import YGOCardDetail from '@/components/collection/YGOCardDetail';

interface CardDetailModalProps {
  card: CollectionCardWithGame;
  collectionId: number;
  onClose: () => void;
  onRemoved: () => void;
  onQuantityUpdated: (newQuantity: number) => void;
}

// AI-assisted: modal component that fetches full card details on demand and
// routes to the correct TCG-specific detail component based on game type
export default function CardDetailModal({
  card,
  collectionId,
  onClose,
  onRemoved,
  onQuantityUpdated,
}: CardDetailModalProps) {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removeState, setRemoveState] = useState<'idle' | 'confirming' | 'removing'>('idle');
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [localQuantity, setLocalQuantity] = useState(card.quantity);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  // Build the correct detail URL based on game type
  const fetchDetail = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      let url: string;

      if (card.game === 'pokemon') {
        // Strip the "pokemon:" prefix from the card_id to get the TCGdex ID
        const tcgdexId = card.card_id.startsWith('pokemon:')
          ? card.card_id.slice('pokemon:'.length)
          : card.card_id;
        url = `/api/cards/detail/pokemon?id=${encodeURIComponent(tcgdexId)}`;
      } else {
        // MTG and YGO use card name for lookup
        if (!card.card_name) {
          setError('Card name is unavailable — cannot fetch details.');
          setLoading(false);
          return;
        }
        url = `/api/cards/detail/${card.game}?name=${encodeURIComponent(card.card_name)}`;
      }

      const response = await fetch(url);
      const body = await response.json();

      if (!response.ok) {
        const message =
          typeof body?.message === 'string' ? body.message : 'Failed to fetch card details.';
        setError(message);
        return;
      }

      setData(body.data ?? null);
    } catch {
      setError('An unexpected error occurred while fetching card details.');
    } finally {
      setLoading(false);
    }
  }, [card]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  // Close on Escape key
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Lock body scroll while modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  // Focus the modal container on mount for accessibility
  useEffect(() => {
    modalRef.current?.focus();
  }, []);

  // Clear the confirmation auto-reset timer on unmount
  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

  // AI-assisted: PATCH /api/collections/:id/cards to update owned quantity
  async function handleSaveQuantity() {
    setSaveState('saving');
    setSaveError(null);
    try {
      const response = await fetch(`/api/collections/${collectionId}/cards`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardId: card.card_id, quantity: localQuantity }),
      });
      if (!response.ok) {
        const body = await response.json();
        setSaveError(
          typeof body?.message === 'string' ? body.message : 'Failed to update quantity.'
        );
        setSaveState('error');
        return;
      }
      setSaveState('saved');
      onQuantityUpdated(localQuantity);
    } catch {
      setSaveError('An unexpected error occurred.');
      setSaveState('error');
    }
  }

  // AI-assisted: two-step confirmation flow for removing a card from the collection
  async function handleRemoveClick() {
    if (removeState === 'idle') {
      setRemoveState('confirming');
      setRemoveError(null);
      // Auto-reset to idle after 3 seconds if user doesn't confirm
      confirmTimerRef.current = setTimeout(() => setRemoveState('idle'), 3000);
      return;
    }

    if (removeState === 'confirming') {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      setRemoveState('removing');
      setRemoveError(null);

      try {
        const response = await fetch(`/api/collections/${collectionId}/cards`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cardId: card.card_id }),
        });

        if (!response.ok) {
          const body = await response.json();
          setRemoveError(
            typeof body?.message === 'string' ? body.message : 'Failed to remove card.'
          );
          setRemoveState('idle');
          return;
        }

        onRemoved();
        onClose();
      } catch {
        setRemoveError('An unexpected error occurred.');
        setRemoveState('idle');
      }
    }
  }

  // Close when clicking the backdrop
  function handleBackdropClick(e: React.MouseEvent) {
    if (e.target === e.currentTarget) onClose();
  }

  // AI-assisted: compact quantity selector injected into detail components as a slot
  const quantitySlot = (
    <div className="flex flex-wrap items-center gap-2 py-1 text-sm">
      <span className="font-medium text-foreground">Quantity:</span>
      <input
        id="card-quantity"
        type="number"
        min={1}
        value={localQuantity}
        onChange={(e) => {
          setSaveState('idle');
          setSaveError(null);
          setLocalQuantity(Math.max(1, Number(e.target.value)));
        }}
        className="w-16 rounded border border-border bg-background px-2 py-0.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
        aria-label="Quantity owned"
        aria-describedby={saveState === 'error' ? 'quantity-error' : undefined}
        aria-invalid={saveState === 'error' ? true : undefined}
      />
      <button
        type="button"
        onClick={handleSaveQuantity}
        disabled={saveState === 'saving' || localQuantity === card.quantity}
        className="rounded px-2.5 py-0.5 text-xs font-medium bg-primary text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saveState === 'saving' ? 'Saving…' : 'Save'}
      </button>
      {saveState === 'saved' && (
        <span className="text-xs text-green-600" aria-live="polite">
          Saved!
        </span>
      )}
      {saveState === 'error' && saveError && (
        <p id="quantity-error" className="w-full text-xs text-red-500" aria-live="assertive">
          {saveError}
        </p>
      )}
    </div>
  );

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- backdrop overlay; click-to-close is a standard modal UX pattern
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-0 sm:p-4"
      onClick={handleBackdropClick}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={card.card_name ? `Details for ${card.card_name}` : 'Card details'}
        className="relative h-full w-full overflow-y-auto bg-background sm:h-auto sm:max-h-[90vh] sm:w-[80%] sm:max-w-4xl sm:rounded-xl sm:border sm:border-border sm:shadow-2xl"
      >
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-muted/80 text-foreground transition-colors hover:bg-muted"
          aria-label="Close modal"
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
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>

        <div className="p-6">
          {loading && (
            <div className="flex flex-col items-center justify-center py-16">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-muted border-t-primary" />
              <p className="mt-4 text-sm text-muted-foreground">Loading card details…</p>
            </div>
          )}

          {error && (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <p className="text-sm text-red-500">{error}</p>
              <button
                type="button"
                onClick={fetchDetail}
                className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Retry
              </button>
            </div>
          )}

          {!loading && !error && data && (
            <>
              {card.game === 'mtg' && <MTGCardDetail data={data} quantitySlot={quantitySlot} />}
              {card.game === 'pokemon' && (
                <PokemonCardDetail data={data} quantitySlot={quantitySlot} />
              )}
              {card.game === 'yugioh' && <YGOCardDetail data={data} quantitySlot={quantitySlot} />}

              {/* Remove from collection */}
              <div className="mt-6 flex flex-col items-end gap-2">
                {removeError && <p className="text-sm text-red-500">{removeError}</p>}
                <button
                  type="button"
                  onClick={handleRemoveClick}
                  disabled={removeState === 'removing'}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                    removeState === 'confirming'
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : removeState === 'removing'
                        ? 'cursor-not-allowed bg-red-400 text-white'
                        : 'bg-red-500 text-white hover:bg-red-600'
                  }`}
                >
                  {removeState === 'removing'
                    ? 'Removing…'
                    : removeState === 'confirming'
                      ? 'Are you sure?'
                      : 'Remove from Collection'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
