'use client';

import { Skeleton } from '@/components/Skeleton';
import type { CollectionOption } from '@/types';

interface CollectionSelectProps {
  id: string;
  collections: CollectionOption[];
  value: string;
  onChange: (collectionId: string) => void;
  loading: boolean;
  error: string | null;
  /** Message shown below the select when the list is empty after loading. */
  emptyMessage?: string;
}

export function CollectionSelect({
  id,
  collections,
  value,
  onChange,
  loading,
  error,
  emptyMessage = 'No collections yet.',
}: CollectionSelectProps) {
  if (loading) {
    return (
      <div>
        <label htmlFor={id} className="block text-sm font-medium text-foreground">
          Add to Collection
        </label>
        <div className="mt-2 space-y-2">
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-3 w-28" />
        </div>
      </div>
    );
  }

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        Add to Collection
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={loading || !!error}
        className="mt-2 h-10 w-full rounded-lg border border-border bg-background px-4 text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
      >
        <option value="">Select a collection</option>
        {collections.map((c) => (
          <option key={c.collectionId} value={String(c.collectionId)}>
            {c.collectionName}
          </option>
        ))}
      </select>
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
      {!loading && !error && collections.length === 0 && (
        <p className="mt-1 text-xs text-muted-foreground">{emptyMessage}</p>
      )}
    </div>
  );
}
