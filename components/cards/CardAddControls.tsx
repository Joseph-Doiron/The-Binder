'use client';

// AI-assisted: shared Add-to-Collection UI block (quantity input, Add button,
// error messages, owned count) used by all *CardResult components.

import { CardAddControlsSkeleton } from '@/components/cards/CardLoadingSkeletons';

interface CardAddControlsProps {
  quantityInputId: string;
  selectedQuantity: number;
  isAdding: boolean;
  loading: boolean;
  /** Pre-computed disabled state: isAdding || !selectedCollection || loading || error */
  disabled: boolean;
  collectionsError: string | null;
  message: string;
  ownedDisplay: number | null;
  onQuantityChange: (quantity: number) => void;
  onAdd: () => void;
}

export function CardAddControls({
  quantityInputId,
  selectedQuantity,
  isAdding,
  loading,
  disabled,
  collectionsError,
  message,
  ownedDisplay,
  onQuantityChange,
  onAdd,
}: CardAddControlsProps) {
  if (loading) {
    return <CardAddControlsSkeleton />;
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <input
          id={quantityInputId}
          type="number"
          min={1}
          step={1}
          value={selectedQuantity}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            onQuantityChange(!Number.isInteger(parsed) || parsed < 1 ? 1 : parsed);
          }}
          className="w-16 shrink-0 rounded-lg border border-border bg-background px-2 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <button
          type="button"
          disabled={disabled}
          onClick={onAdd}
          className="flex-1 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isAdding ? 'Adding...' : 'Add'}
        </button>
      </div>
      {collectionsError && <p className="text-xs text-red-600">{collectionsError}</p>}
      {message && <p className="text-xs text-red-600">{message}</p>}
      <p className="text-xs text-muted-foreground" aria-live="polite">
        In collection:{' '}
        <span className="font-medium text-foreground">
          {ownedDisplay !== null ? ownedDisplay : '—'}
        </span>
      </p>
    </div>
  );
}
