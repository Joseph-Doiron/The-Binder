'use client';

// =============================================================================
// AllCollectionsGrid — dashboard "All Collections" view mode
// =============================================================================
// Renders all of the user's collections stacked vertically. Each collection
// shows the same card carousel preview as Focus Mode (fetched client-side via
// CollectionPreviewPanel). A search bar at the top filters the visible panels
// in real time by collection name — no page reload.
//
// Shown when dashboard_collection_view = true in user_settings.
// =============================================================================

// AI-assisted: stacked collection preview panels with client-side name filter

import { useState } from 'react';
import { cn } from '@/lib/utils';
import CollectionPreviewPanel from './CollectionPreviewPanel';
import type { DashboardCollectionSummary } from '@/types';

interface AllCollectionsGridProps {
  collections: DashboardCollectionSummary[];
}

export default function AllCollectionsGrid({ collections }: AllCollectionsGridProps) {
  const [query, setQuery] = useState('');

  if (collections.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No collections yet — create one above to get started!
      </p>
    );
  }

  const lowerQuery = query.toLowerCase();
  const filtered = collections.filter((c) => c.collectionName.toLowerCase().includes(lowerQuery));

  return (
    <div className="space-y-6">
      {/* Search bar */}
      <div>
        <label htmlFor="collection-search" className="sr-only">
          Search collections
        </label>
        <input
          id="collection-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search collections…"
          className={cn(
            'w-full rounded-lg border border-border bg-background px-4 py-2 text-sm text-foreground',
            'placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary',
            'sm:max-w-sm'
          )}
        />
      </div>

      {/* No search results */}
      {filtered.length === 0 && (
        <p className="text-sm text-muted-foreground">No collections match &ldquo;{query}&rdquo;.</p>
      )}

      {/* Stacked collection preview panels */}
      {filtered.length > 0 && (
        <div className="space-y-8">
          {filtered.map((c, index) => (
            <div key={c.collectionId}>
              <CollectionPreviewPanel
                collectionId={c.collectionId}
                collectionName={c.collectionName}
                gameName={c.gameName}
              />
              {/* Divider between panels — not rendered after the last one */}
              {index < filtered.length - 1 && <hr className="mt-8 border-border" />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
