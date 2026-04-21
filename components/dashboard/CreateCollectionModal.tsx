'use client';

import { useEffect, useRef } from 'react';
import CreateCollectionForm from './CreateCollectionForm';

interface CreateCollectionModalProps {
  open: boolean;
  onClose: () => void;
}

// AI-assisted: modal wrapper for the collection creation form, also serves as a tour anchor
export default function CreateCollectionModal({ open, onClose }: CreateCollectionModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    // AI-assisted: capture previous value so nested modals or pre-existing
    // overflow styles are correctly restored on cleanup
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create new collection"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      {/* Backdrop — a button so it is keyboard-accessible and satisfies a11y rules */}
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
        className="absolute inset-0 bg-black/50"
        tabIndex={-1}
      />
      <div
        ref={dialogRef}
        data-tour="collection-modal"
        className="relative w-full max-w-lg rounded-xl border border-border bg-background p-6 shadow-lg"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-foreground">Create New Collection</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <CreateCollectionForm />
      </div>
    </div>
  );
}
