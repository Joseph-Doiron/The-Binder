// =============================================================================
// CUSTOM HOOK — useTourState
// =============================================================================
// Manages the guided-tour step counter in sessionStorage so state persists
// across client-side navigations but clears when the browser tab closes.
//
// AI-assisted: sessionStorage-backed tour state hook with SSR safety
// =============================================================================

'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { TOTAL_TOUR_STEPS } from '@/lib/tourSteps';

// sessionStorage key that stores the active tour step index.
const TOUR_STEP_KEY = 'tcg_tour_step';
// sessionStorage key that flags whether the tour was completed this session.
const TOUR_COMPLETED_KEY = 'tcg_tour_completed';

// AI-assisted: custom event used to synchronize all useTourState instances
// within the same tab (window.dispatchEvent is same-tab only).
const TOUR_SYNC_EVENT = 'tcg_tour_sync';

export interface TourState {
  /** Current step index, or null when the tour is not active. */
  step: number | null;
  /** Whether the tour is currently running. */
  isActive: boolean;
  /** Begin the tour at step 0. */
  startTour: () => void;
  /** Move to the next step. On the last step, completes the tour (clears step and sets completed flag). */
  nextStep: () => void;
  /** Jump to a specific step by index. */
  goToStep: (step: number) => void;
  /** End the tour immediately (skip or completion). */
  endTour: (markCompleted?: boolean) => void;
  /** Whether the tour was completed at least once this session. */
  hasCompleted: boolean;
}

/**
 * Reads the current tour step from sessionStorage. Returns null when absent or
 * unparseable. Wrapped in try/catch for environments where sessionStorage is
 * blocked (e.g. Safari private browsing in some versions).
 */
function readStep(): number | null {
  try {
    const raw = sessionStorage.getItem(TOUR_STEP_KEY);
    if (raw === null) return null;
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed < 0) return null;
    // AI-assisted: self-healing — any out-of-bounds step index auto-clears on next
    // page load so the user is never permanently stuck without needing DevTools.
    if (parsed >= TOTAL_TOUR_STEPS) {
      clearStep();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// Persists the given step index to sessionStorage.
function writeStep(step: number): void {
  try {
    sessionStorage.setItem(TOUR_STEP_KEY, String(step));
  } catch {
    // Silently ignore — tour degrades gracefully if storage is unavailable.
  }
}

// Removes the step key from sessionStorage, effectively stopping the tour.
function clearStep(): void {
  try {
    sessionStorage.removeItem(TOUR_STEP_KEY);
  } catch {
    // noop
  }
}

// Returns true if the tour was completed at least once this session.
function readCompleted(): boolean {
  try {
    return sessionStorage.getItem(TOUR_COMPLETED_KEY) === '1';
  } catch {
    return false;
  }
}

// Marks the tour as completed in sessionStorage for this session.
function writeCompleted(): void {
  try {
    sessionStorage.setItem(TOUR_COMPLETED_KEY, '1');
  } catch {
    // noop
  }
}

// AI-assisted: subscribe/snapshot functions for useSyncExternalStore
function subscribeToTourSync(callback: () => void): () => void {
  window.addEventListener(TOUR_SYNC_EVENT, callback);
  return () => window.removeEventListener(TOUR_SYNC_EVENT, callback);
}

// AI-assisted: useSyncExternalStore reads sessionStorage without causing
// cascading renders (unlike setState inside useEffect). All hook instances
// sharing the same subscribe+snapshot functions stay in sync automatically.
export function useTourState(): TourState {
  const step = useSyncExternalStore(subscribeToTourSync, readStep, () => null);
  const hasCompleted = useSyncExternalStore(subscribeToTourSync, readCompleted, () => false);

  // Resets the tour to step 0 and notifies all hook instances.
  const startTour = useCallback(() => {
    writeStep(0);
    window.dispatchEvent(new Event(TOUR_SYNC_EVENT));
  }, []);

  const nextStep = useCallback(() => {
    const current = readStep();
    if (current === null) return;
    // AI-assisted: on the last step, complete the tour rather than clamping silently.
    // This ensures isActive becomes false and the completed flag is set.
    if (current + 1 >= TOTAL_TOUR_STEPS) {
      clearStep();
      writeCompleted();
      window.dispatchEvent(new Event(TOUR_SYNC_EVENT));
      return;
    }
    writeStep(current + 1);
    window.dispatchEvent(new Event(TOUR_SYNC_EVENT));
  }, []);

  // Jumps the tour to a specific step index and notifies all hook instances.
  const goToStep = useCallback((target: number) => {
    writeStep(target);
    window.dispatchEvent(new Event(TOUR_SYNC_EVENT));
  }, []);

  // Clears the active step and optionally records a completed flag, then notifies all hook instances.
  const endTour = useCallback((markCompleted = false) => {
    clearStep();
    if (markCompleted) writeCompleted();
    window.dispatchEvent(new Event(TOUR_SYNC_EVENT));
  }, []);

  return {
    step,
    isActive: step !== null,
    startTour,
    nextStep,
    goToStep,
    endTour,
    hasCompleted,
  };
}
