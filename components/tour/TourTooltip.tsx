// =============================================================================
// CLIENT COMPONENT — TourTooltip
// =============================================================================
// Reusable positioned tooltip for the onboarding guided tour. Attaches to an
// anchor element via getBoundingClientRect and renders a floating card with the
// dialogue, step counter, action button, and a small Skip Tour button.
//
// AI-assisted: viewport-relative positioning with scroll/resize tracking
// =============================================================================

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { TourActionType } from '@/lib/tourSteps';

interface TourTooltipProps {
  /** The DOM element the tooltip should point at. */
  anchor: HTMLElement | null;
  /** Current step index (0-based). */
  step: number;
  /** Total number of steps in the tour. */
  totalSteps: number;
  /** Dialogue text to display. */
  dialogue: string;
  /** Button label style: "next" renders "Next", "do-it" renders "Do It". */
  actionType: TourActionType;
  /** Called when the user clicks the primary action button. */
  onAction: () => void;
  /** Called when the user confirms they want to skip the tour. */
  onSkip: () => void;
  /** Whether to hide the primary action button (e.g. for do-it steps waiting on user action). */
  hideActionButton?: boolean;
  /** If the action button navigates to a page, pass the destination label (e.g. "Dashboard"). */
  navigateLabel?: string;
  /** Extra pixels to expand the highlight ring beyond the anchor's bounding rect on all sides. */
  highlightPadding?: number;
}

interface Position {
  top: number;
  left: number;
}

// Pixel gap between the anchor element's edge and the tooltip card.
const TOOLTIP_GAP = 12;
// Fixed pixel width of the tooltip card.
const TOOLTIP_WIDTH = 320;
// Viewport width (px) below which the tooltip uses mobile positioning rules.
const MOBILE_BREAKPOINT = 640;

// AI-assisted: calculates tooltip position relative to viewport using anchor rect
function calculatePosition(
  anchorRect: DOMRect,
  tooltipHeight: number,
  viewportWidth: number,
  viewportHeight: number
): Position {
  const isMobile = viewportWidth < MOBILE_BREAKPOINT;

  if (isMobile) {
    // On mobile, always position below the anchor
    const top = Math.min(anchorRect.bottom + TOOLTIP_GAP, viewportHeight - tooltipHeight - 16);
    const left = Math.max(
      8,
      Math.min(
        anchorRect.left + anchorRect.width / 2 - TOOLTIP_WIDTH / 2,
        viewportWidth - TOOLTIP_WIDTH - 8
      )
    );
    return { top: Math.max(8, top), left };
  }

  // On desktop, prefer right side of anchor
  let left = anchorRect.right + TOOLTIP_GAP;
  let top = anchorRect.top + anchorRect.height / 2;

  // If tooltip would overflow right edge, position to the left
  if (left + TOOLTIP_WIDTH > viewportWidth - 16) {
    left = anchorRect.left - TOOLTIP_WIDTH - TOOLTIP_GAP;
  }

  // If still overflowing left, position below
  if (left < 16) {
    left = Math.max(
      8,
      Math.min(
        anchorRect.left + anchorRect.width / 2 - TOOLTIP_WIDTH / 2,
        viewportWidth - TOOLTIP_WIDTH - 8
      )
    );
    top = anchorRect.bottom + TOOLTIP_GAP;
  }

  // Clamp vertical position
  top = Math.max(8, Math.min(top, viewportHeight - tooltipHeight - 16));

  return { top, left };
}

export default function TourTooltip({
  anchor,
  step,
  totalSteps,
  dialogue,
  actionType,
  onAction,
  onSkip,
  hideActionButton = false,
  navigateLabel,
  highlightPadding = 0,
}: TourTooltipProps) {
  // Top/left coordinates of the floating tooltip card relative to the viewport.
  const [position, setPosition] = useState<Position>({ top: 0, left: 0 });
  // Cached bounding rect of the anchor element, used to draw the highlight ring and position the tooltip.
  const [anchorRect, setAnchorRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  // Tracks whether the user has clicked "Skip Tour" and the confirmation prompt is showing.
  const [confirmingSkip, setConfirmingSkip] = useState(false);
  // Ref to the tooltip element used to read its rendered height during repositioning.
  const tooltipRef = useRef<HTMLDivElement>(null);

  // Recalculates the tooltip's screen-space position from the current anchor bounding rect.
  const reposition = useCallback(() => {
    if (!anchor || !tooltipRef.current) return;

    const rect = anchor.getBoundingClientRect();
    setAnchorRect({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
    const tooltipHeight = tooltipRef.current.offsetHeight;
    const pos = calculatePosition(rect, tooltipHeight, window.innerWidth, window.innerHeight);
    setPosition(pos);
  }, [anchor]);

  // AI-assisted: scroll anchor into view whenever it changes (new tour step)
  useEffect(() => {
    if (!anchor) return;
    anchor.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [anchor]);

  useEffect(() => {
    if (!anchor) return;

    // Initial position (requestAnimationFrame ensures layout is settled)
    requestAnimationFrame(reposition);

    // Reposition on scroll and resize
    window.addEventListener('scroll', reposition, { passive: true });
    window.addEventListener('resize', reposition, { passive: true });

    // Observe anchor size changes (e.g. modals opening)
    const resizeObserver = new ResizeObserver(reposition);
    resizeObserver.observe(anchor);

    return () => {
      window.removeEventListener('scroll', reposition);
      window.removeEventListener('resize', reposition);
      resizeObserver.disconnect();
    };
  }, [anchor, reposition]);

  if (!anchor) return null;

  // AI-assisted: only render the highlight ring when the anchor is at least
  // partially within the viewport. If it's off-screen (e.g. during smooth
  // scroll), the 9999px box-shadow would otherwise darken the entire visible
  // page until the element scrolls into view.
  const isAnchorVisible = anchorRect
    ? anchorRect.top < window.innerHeight && anchorRect.top + anchorRect.height > 0
    : false;

  // Pre-compute padded ring dimensions so the ring has breathing room.
  const ringStyle = anchorRect
    ? {
        position: 'fixed' as const,
        top: anchorRect.top - highlightPadding,
        left: anchorRect.left - highlightPadding,
        width: anchorRect.width + highlightPadding * 2,
        height: anchorRect.height + highlightPadding * 2,
        zIndex: 54,
        pointerEvents: 'none' as const,
        borderRadius: highlightPadding > 0 ? `calc(0.75rem + ${highlightPadding}px)` : undefined,
      }
    : null;

  const isLastStep = step === totalSteps - 1;
  // AI-assisted: dynamic button label — navigation steps name their destination
  const buttonLabel = isLastStep
    ? 'Finish'
    : navigateLabel
      ? `To the ${navigateLabel}`
      : actionType === 'next'
        ? 'Next'
        : 'Do It';

  return (
    <>
      {/* Highlight ring — rendered as a React element to avoid mutating
          server-rendered DOM (which causes hydration mismatches).
          Only shown when the anchor is within the viewport to prevent the
          9999px box-shadow from darkening the page while off-screen. */}
      {isAnchorVisible && ringStyle && (
        <div className="tour-highlight-ring" style={ringStyle} aria-hidden="true" />
      )}
      <div
        ref={tooltipRef}
        role="dialog"
        aria-label={`Tour step ${step + 1} of ${totalSteps}`}
        className="fixed z-60 transition-opacity duration-200"
        style={{
          top: position.top,
          left: position.left,
          width: TOOLTIP_WIDTH,
          opacity: anchorRect ? 1 : 0,
          pointerEvents: anchorRect ? 'auto' : 'none',
        }}
      >
        <div className="relative rounded-xl border border-border bg-background p-4 shadow-xl">
          {/* Skip Tour — small button in top-right corner */}
          <div className="absolute right-2 top-2">
            {!confirmingSkip ? (
              <button
                type="button"
                onClick={() => setConfirmingSkip(true)}
                className="rounded px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                Skip Tour
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground">Sure?</span>
                <button
                  type="button"
                  onClick={onSkip}
                  className="rounded bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-red-600 transition-colors hover:bg-red-500/20 dark:text-red-400"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingSkip(false)}
                  className="rounded px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  No
                </button>
              </div>
            )}
          </div>

          {/* Sparkle icon */}
          <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <svg
              className="h-4 w-4 text-primary"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 0 0-2.455 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z"
              />
            </svg>
          </div>

          {/* Dialogue text */}
          <p className="pr-14 text-sm leading-relaxed text-foreground">{dialogue}</p>

          {/* Footer: step counter + action button */}
          <div className="mt-3 flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              {step + 1} of {totalSteps}
            </span>

            {!hideActionButton && (
              <button
                type="button"
                onClick={onAction}
                className="rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                {buttonLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
