// =============================================================================
// CLIENT COMPONENT — WelcomeTourModal
// =============================================================================
// Shown once to new users on their first dashboard visit after signup.
// Prompts them to take the guided tour or dismiss the offer.
// Presence is tracked via localStorage so it only appears once per browser.
//
// AI-assisted: first-time welcome modal with localStorage-backed display flag
// =============================================================================

'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { WELCOME_TOUR_FLAG } from '@/lib/tourStorageKeys';

// Custom event dispatched within the same tab whenever the flag changes, so
// useSyncExternalStore subscribers re-evaluate the localStorage snapshot.
const WELCOME_SYNC_EVENT = 'tcg_welcome_sync';

function subscribeToWelcomeFlag(callback: () => void): () => void {
  window.addEventListener(WELCOME_SYNC_EVENT, callback);
  return () => window.removeEventListener(WELCOME_SYNC_EVENT, callback);
}

function readWelcomeFlag(): boolean {
  try {
    return localStorage.getItem(WELCOME_TOUR_FLAG) === '1';
  } catch {
    return false;
  }
}

function clearWelcomeFlag(): void {
  try {
    localStorage.removeItem(WELCOME_TOUR_FLAG);
    // Notify useSyncExternalStore subscribers in this tab to re-read the snapshot.
    window.dispatchEvent(new Event(WELCOME_SYNC_EVENT));
  } catch {
    // localStorage may be blocked in hardened browser environments; ignore silently.
  }
}

export default function WelcomeTourModal() {
  // AI-assisted: useSyncExternalStore gives React a server snapshot of `false`
  // (so SSR always renders nothing — no hydration mismatch) and a client snapshot
  // that reads localStorage after hydration. clearWelcomeFlag dispatches
  // WELCOME_SYNC_EVENT so this re-evaluates synchronously on dismiss.
  const isOpen = useSyncExternalStore(subscribeToWelcomeFlag, readWelcomeFlag, () => false);
  const router = useRouter();
  const primaryBtnRef = useRef<HTMLButtonElement>(null);

  // Move focus to the primary button when the modal opens for keyboard accessibility.
  useEffect(() => {
    if (isOpen) {
      primaryBtnRef.current?.focus();
    }
  }, [isOpen]);

  // clearWelcomeFlag dispatches WELCOME_SYNC_EVENT, which triggers the
  // useSyncExternalStore subscriber above to re-read localStorage and close the modal.
  const handleDismiss = useCallback(() => {
    clearWelcomeFlag();
  }, []);

  // Allow Escape key to dismiss the modal.
  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        handleDismiss();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleDismiss]);

  function handleStartTour() {
    clearWelcomeFlag();
    // Navigate to the profile page with ?startTour=1 — TourStartButton picks this
    // up and auto-starts the guided tour once the page has mounted.
    router.push('/profile?startTour=1');
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      {/* Backdrop button — clicking outside the panel dismisses the modal.
           tabIndex={-1} removes it from the tab order so keyboard focus stays
           inside the modal panel, matching the pattern used elsewhere in the app. */}
      <button
        type="button"
        aria-label="Close welcome modal"
        tabIndex={-1}
        onClick={handleDismiss}
        className="absolute inset-0 bg-black/60"
      />
      {/* Modal panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-modal-title"
        aria-describedby="welcome-modal-desc"
        className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-background p-8 shadow-2xl"
      >
        {/* Close button */}
        <button
          type="button"
          aria-label="Close welcome modal"
          onClick={handleDismiss}
          className="absolute right-4 top-4 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>

        <h2 id="welcome-modal-title" className="text-2xl font-bold text-foreground">
          Welcome to The Binder!
        </h2>
        <p id="welcome-modal-desc" className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Want a look around all the features we offer? Start the guided tour now — we&apos;ll walk
          you through everything step by step.
        </p>
        <p className="mt-4 rounded-lg bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
          The guided tour can always be found again from your{' '}
          <Link
            href="/profile"
            className="font-medium text-foreground underline-offset-2 hover:underline"
          >
            Account page
          </Link>{' '}
          whenever you need it.
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            ref={primaryBtnRef}
            type="button"
            onClick={handleStartTour}
            className="flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Start Guided Tour
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="flex-1 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Maybe Later
          </button>
        </div>
      </div>
    </div>
  );
}
