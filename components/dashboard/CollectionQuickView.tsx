'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

interface CollectionQuickViewItem {
  collectionId: number;
  collectionName: string;
}

interface CollectionQuickViewProps {
  collections: CollectionQuickViewItem[];
}

function getApiErrorMessage(payload: unknown): string | null {
  if (payload === null || typeof payload !== 'object') {
    return null;
  }

  const message = Reflect.get(payload, 'message');
  return typeof message === 'string' ? message : null;
}

// AI-assisted: client-side collection picker that routes to the selected collection page.
export default function CollectionQuickView({ collections }: CollectionQuickViewProps) {
  const router = useRouter();
  const [availableCollections, setAvailableCollections] =
    useState<CollectionQuickViewItem[]>(collections);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>(
    collections.length > 0 ? String(collections[0].collectionId) : ''
  );
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const selectedCollectionName = useMemo(() => {
    const selectedId = Number(selectedCollectionId);
    const selected = availableCollections.find(
      (collection) => collection.collectionId === selectedId
    );
    return selected?.collectionName ?? '';
  }, [availableCollections, selectedCollectionId]);

  useEffect(() => {
    if (availableCollections.length === 0) {
      setSelectedCollectionId('');
      return;
    }

    const selectedExists = availableCollections.some(
      (collection) => String(collection.collectionId) === selectedCollectionId
    );

    if (!selectedExists) {
      setSelectedCollectionId(String(availableCollections[0].collectionId));
    }
  }, [availableCollections, selectedCollectionId]);

  // AI-assisted: confirms and deletes the selected collection, then updates local picker state.
  async function handleConfirmDelete() {
    if (selectedCollectionId.length === 0) {
      return;
    }

    setIsDeleting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const response = await fetch('/api/collections', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ collectionId: Number(selectedCollectionId) }),
      });

      if (!response.ok) {
        let apiPayload: unknown = null;
        const contentType = response.headers.get('content-type') ?? '';

        if (contentType.includes('application/json')) {
          try {
            apiPayload = await response.json();
          } catch {
            apiPayload = null;
          }
        }

        setErrorMessage(
          getApiErrorMessage(apiPayload) ??
            `Could not delete collection (${response.status}). Please try again.`
        );
        return;
      }

      const deletedCollectionId = Number(selectedCollectionId);
      setAvailableCollections((previousCollections) =>
        previousCollections.filter((collection) => collection.collectionId !== deletedCollectionId)
      );
      setStatusMessage('Collection deleted successfully.');
      setIsConfirmOpen(false);
      router.refresh();
    } catch {
      setErrorMessage('Network error. Please check your connection and try again.');
    } finally {
      setIsDeleting(false);
    }
  }

  if (availableCollections.length === 0) {
    return (
      <div className="mt-2 space-y-2">
        <p className="text-sm text-muted-foreground">
          You do not have any collections yet. Create one above to start browsing cards.
        </p>
        {statusMessage && (
          <p role="status" aria-live="polite" className="text-sm text-foreground">
            {statusMessage}
          </p>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="mt-4 flex flex-row gap-2 items-end">
        <div className="flex-1 min-w-0">
          <label
            htmlFor="dashboard-collection-picker"
            className="block text-xs font-medium text-foreground"
          >
            Choose a collection
          </label>
          <select
            id="dashboard-collection-picker"
            value={selectedCollectionId}
            onChange={(event) => setSelectedCollectionId(event.target.value)}
            className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {availableCollections.map((collection) => (
              <option key={collection.collectionId} value={collection.collectionId}>
                {collection.collectionName}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => router.push(`/dashboard/collections/${selectedCollectionId}/cards`)}
          disabled={selectedCollectionId.length === 0}
          className="shrink-0 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
        >
          View
        </button>

        <button
          type="button"
          onClick={() => setIsConfirmOpen(true)}
          disabled={selectedCollectionId.length === 0 || isDeleting}
          className="shrink-0 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 hover:text-red-800 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-900/20"
        >
          Delete
        </button>
      </div>

      {errorMessage && (
        <p role="alert" aria-live="polite" className="mt-3 text-sm text-red-600">
          {errorMessage}
        </p>
      )}

      {statusMessage && (
        <p role="status" aria-live="polite" className="mt-3 text-sm text-foreground">
          {statusMessage}
        </p>
      )}

      {isConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-collection-heading"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-border bg-background p-6 shadow-lg">
            <h3 id="delete-collection-heading" className="text-lg font-semibold text-foreground">
              Delete collection?
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              This will permanently remove{' '}
              <span className="font-medium">{selectedCollectionName}</span> and all cards inside it.
            </p>

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setIsConfirmOpen(false);
                  setErrorMessage(null);
                }}
                disabled={isDeleting}
                className="flex-1 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={isDeleting}
                className="flex-1 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isDeleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
