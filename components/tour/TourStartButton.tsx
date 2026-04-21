// =============================================================================
// CLIENT COMPONENT — TourStartButton
// =============================================================================
// Renders a "Start Guided Tour" / "Restart Tour" card on the profile page.
// Uses the useTourState hook to begin or restart the onboarding tour.
//
// AI-assisted: tour entry point component for the profile page
// =============================================================================

'use client';

import { useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useTourState } from '@/hooks/useTourState';

export default function TourStartButton() {
  const { startTour, isActive } = useTourState();
  const searchParams = useSearchParams();
  const router = useRouter();

  // AI-assisted: auto-start tour when landing on /profile?startTour=1
  // (used by the homepage "Start Guided Tour" link for logged-in users)
  useEffect(() => {
    if (searchParams.get('startTour') === '1') {
      startTour();
      // Remove the query param so a page refresh doesn't restart the tour
      router.replace('/profile');
    }
  }, [searchParams, startTour, router]);

  return (
    <section
      data-tour="tour-start-section"
      aria-labelledby="tour-heading"
      className="mt-6 rounded-xl border border-border bg-background p-6"
    >
      <h2 id="tour-heading" className="text-lg font-semibold text-foreground">
        Guided Tour
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        New here? Take a quick guided tour to learn where everything is.
      </p>
      <button
        type="button"
        onClick={startTour}
        className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        {isActive ? 'Restart Tour' : 'Start Guided Tour'}
      </button>
      {isActive && (
        <p className="mt-2 text-xs text-muted-foreground">
          A tour is already in progress. Click Restart Tour to go back to the beginning.
        </p>
      )}
    </section>
  );
}
