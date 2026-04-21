'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import CreateCollectionModal from './CreateCollectionModal';
import CollectionPreview from './CollectionPreview';
import AllCollectionsGrid from './AllCollectionsGrid';
import type { DashboardCollectionSummary } from '@/types';

interface DashboardCollectionsProps {
  collections: DashboardCollectionSummary[];
  /** true = All Collections grid mode; false = Focus Mode (single-collection preview). */
  dashboardCollectionView: boolean;
}

// AI-assisted: dashboard collections section that switches between All Collections grid and Focus Mode
export default function DashboardCollections({
  collections,
  dashboardCollectionView,
}: DashboardCollectionsProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const router = useRouter();

  // CollectionPreview only needs id + name — derive from the enriched summaries
  const focusModeCollections = collections.map((c) => ({
    collectionId: c.collectionId,
    collectionName: c.collectionName,
  }));

  return (
    <section
      data-tour="collections-section" // Tour anchor: highlights the collections area during onboarding
      className="rounded-xl border border-border bg-background p-4 sm:p-8"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-xl font-semibold text-foreground">Collections</h2>
        <button
          data-tour="create-collection-btn"
          type="button"
          onClick={() => setModalOpen(true)}
          className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 sm:w-auto"
        >
          + Create New Collection
        </button>
      </div>

      <div className="mt-6">
        {dashboardCollectionView ? (
          <AllCollectionsGrid collections={collections} />
        ) : (
          <CollectionPreview collections={focusModeCollections} />
        )}
      </div>

      <CreateCollectionModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          router.refresh();
        }}
      />
    </section>
  );
}
