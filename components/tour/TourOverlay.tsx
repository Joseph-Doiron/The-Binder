// =============================================================================
// CLIENT COMPONENT — TourOverlay
// =============================================================================
// Global overlay that orchestrates the guided onboarding tour. Reads the current
// step from useTourState, finds the matching anchor element via data-tour
// attributes, and renders a backdrop + TourTooltip pointed at the anchor.
//
// Mounted once in providers.tsx so it works on every page automatically.
//
// AI-assisted: tour orchestrator with page-aware step rendering and event listeners
// =============================================================================

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTourState } from '@/hooks/useTourState';
import { TOUR_STEPS, TOTAL_TOUR_STEPS } from '@/lib/tourSteps';
import TourTooltip from '@/components/tour/TourTooltip';
import TourCompletionToast from '@/components/tour/TourCompletionToast';

// AI-assisted: polls for anchor element with retry to handle async rendering.
// Returns the element and a flag indicating whether all retries have been exhausted.
function useAnchorElement(anchorId: string | null): {
  anchor: HTMLElement | null;
  anchorsExhausted: boolean;
} {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [anchorsExhausted, setAnchorsExhausted] = useState(false);

  useEffect(() => {
    if (!anchorId) {
      setAnchor(null);
      return;
    }

    // AI-assisted: clear the previous anchor immediately so the tooltip does not
    // briefly point at the prior step's element while polling for the new one.
    setAnchor(null);
    setAnchorsExhausted(false);

    // Try immediately
    const el = document.querySelector<HTMLElement>(`[data-tour="${anchorId}"]`);
    if (el) {
      setAnchor(el);
      return;
    }

    // Retry a few times for elements that render asynchronously (e.g. modals)
    let attempts = 0;
    const maxAttempts = 20;
    const interval = setInterval(() => {
      attempts++;
      const found = document.querySelector<HTMLElement>(`[data-tour="${anchorId}"]`);
      if (found) {
        clearInterval(interval);
        setAnchor(found);
      } else if (attempts >= maxAttempts) {
        // AI-assisted: signal exhaustion so TourOverlay can show a fallback card
        // instead of silently rendering nothing.
        clearInterval(interval);
        setAnchor(null);
        setAnchorsExhausted(true);
      }
    }, 200);

    return () => clearInterval(interval);
  }, [anchorId]);

  return { anchor, anchorsExhausted };
}

// AI-assisted: suppress tour overlay on auth pages where no tour anchor elements exist.
const AUTH_PATHS = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/mfa-challenge',
];

export default function TourOverlay() {
  const { step, isActive, nextStep, goToStep, endTour } = useTourState();
  const pathname = usePathname();
  const router = useRouter();
  // Controls whether the TourCompletionToast is rendered after the last step.
  const [showCompletion, setShowCompletion] = useState(false);
  // Holds the cleanup function for the active completion-event listener to prevent stale listeners.
  const completionEventCleanup = useRef<(() => void) | null>(null);

  // Resolves the active step definition, or null when the tour is not running.
  const currentStepDef =
    isActive && step !== null && step < TOTAL_TOUR_STEPS ? TOUR_STEPS[step] : null;

  // Determine if the current step belongs to the current page
  const isStepOnCurrentPage = currentStepDef?.page === pathname;

  // Only retrieve the anchor ID when the current page matches the active step's page.
  const anchorId = isStepOnCurrentPage ? (currentStepDef?.anchorId ?? null) : null;
  const { anchor, anchorsExhausted } = useAnchorElement(anchorId);

  // Handle "do-it" steps that listen for completion events
  useEffect(() => {
    // Clean up any previous listener
    if (completionEventCleanup.current) {
      completionEventCleanup.current();
      completionEventCleanup.current = null;
    }

    if (!currentStepDef?.completionEvent || !isStepOnCurrentPage) return;

    const eventName = currentStepDef.completionEvent;
    // AI-assisted: capture navigateTo at subscription time so the closure is stable
    const navigateTo = currentStepDef.navigateTo;
    const handler = () => {
      nextStep();
      if (navigateTo) {
        router.push(navigateTo);
      }
    };

    // AI-assisted: { once: true } ensures a rapid double-fire of the completion
    // event cannot advance the step twice before React cleans up the listener.
    window.addEventListener(eventName, handler, { once: true });
    completionEventCleanup.current = () => window.removeEventListener(eventName, handler);

    return () => {
      window.removeEventListener(eventName, handler);
      completionEventCleanup.current = null;
    };
  }, [currentStepDef, isStepOnCurrentPage, nextStep, router]);

  // For "do-it" steps with no completionEvent, attach a click listener on the anchor
  useEffect(() => {
    if (
      !currentStepDef ||
      currentStepDef.actionType !== 'do-it' ||
      currentStepDef.completionEvent ||
      currentStepDef.navigateTo ||
      !anchor
    ) {
      return;
    }

    const handler = () => {
      nextStep();
    };

    // Listen for click on the anchor element itself
    anchor.addEventListener('click', handler, { once: true });
    return () => anchor.removeEventListener('click', handler);
  }, [currentStepDef, anchor, nextStep]);

  // Advances the tour, completes it on the last step, or navigates to the next page.
  const handleAction = useCallback(() => {
    if (!currentStepDef) return;

    const isLastStep = step === TOTAL_TOUR_STEPS - 1;

    if (isLastStep) {
      endTour(true);
      setShowCompletion(true);
      return;
    }

    // If this step navigates to a new page, go to next step then navigate
    if (currentStepDef.navigateTo) {
      const nextStepIndex = (step ?? 0) + 1;
      goToStep(nextStepIndex);
      router.push(currentStepDef.navigateTo);
      return;
    }

    nextStep();
  }, [currentStepDef, step, endTour, nextStep, goToStep, router]);

  // Ends the tour immediately without marking it as completed.
  const handleSkip = useCallback(() => {
    endTour(false);
  }, [endTour]);

  // Don't render on auth pages where no tour anchor elements exist
  if (AUTH_PATHS.includes(pathname)) return null;

  // Don't render anything when tour is inactive
  if (!isActive || !currentStepDef) {
    return showCompletion ? (
      <TourCompletionToast onDismiss={() => setShowCompletion(false)} />
    ) : null;
  }

  // Don't render tooltip if the step is for a different page (we're navigating)
  if (!isStepOnCurrentPage) return null;

  // For "do-it" steps with a completionEvent, or steps explicitly marked hideButton,
  // hide the action button (user must perform the action themselves)
  const hideActionButton =
    (currentStepDef.actionType === 'do-it' && !!currentStepDef.completionEvent) ||
    !!currentStepDef.hideButton;

  // AI-assisted: anchor element was never found after polling exhausted — show a
  // centred fallback card so the user can still advance past the stuck step.
  if (anchorsExhausted && !anchor) {
    return (
      <div
        role="dialog"
        aria-label={`Tour step ${(step ?? 0) + 1} of ${TOTAL_TOUR_STEPS}`}
        className="fixed left-1/2 top-1/2 z-60 w-80 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-background p-4 shadow-xl"
      >
        <p className="pr-2 text-sm leading-relaxed text-foreground">{currentStepDef.dialogue}</p>
        <div className="mt-3 flex items-center justify-between">
          <span className="text-xs text-muted-foreground">
            {(step ?? 0) + 1} of {TOTAL_TOUR_STEPS}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSkip}
              className="text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={handleAction}
              className="rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Continue
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <TourTooltip
        key={step ?? 0}
        anchor={anchor}
        step={step ?? 0}
        totalSteps={TOTAL_TOUR_STEPS}
        dialogue={currentStepDef.dialogue}
        actionType={currentStepDef.actionType}
        onAction={handleAction}
        onSkip={handleSkip}
        hideActionButton={hideActionButton}
        navigateLabel={currentStepDef.navigateLabel}
        highlightPadding={currentStepDef.highlightPadding}
      />
    </>
  );
}
