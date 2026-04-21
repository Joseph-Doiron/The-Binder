'use client';

// =============================================================================
// PAGE TRANSITION WRAPPER
// =============================================================================
// Wraps page content in an AnimatePresence + motion.div keyed on the current
// pathname so that leaving pages crossfade with entering pages.
//
// FrozenRouter:
//   Next.js App Router connects children to an internal LayoutRouterContext.
//   Without freezing, when the route changes the "old" motion.div being held
//   by AnimatePresence for the exit animation has its content REPLACED by the
//   router — so you see the new page fade out then back in instead of the old
//   page fading out. FrozenRouter captures the router context at mount time so
//   the exiting element keeps showing its original page content throughout the
//   exit animation.
//
// Animation:
//   Enter — opacity 0 → 1, 200ms easeOut
//   Exit  — opacity 1 → 0, 150ms easeIn
//
// AnimatePresence props:
//   mode="wait"     — exit finishes before enter begins
//   initial={false} — no animation on hard page load / direct URL access
//
// Skipped routes:
//   SKIP_TRANSITION_PATHS lists routes that never animate (entering or exiting).
//   /about is listed because it is being removed in the main branch.
//
// Accessibility:
//   useReducedMotion() → instant opacity swap, no visible motion.
//   CSS @media rule in globals.css provides a pre-hydration safety net.
//
// See .github/copilot-instructions.md → "Page Transitions" for full docs.
// AI-assisted: crossfade AnimatePresence + FrozenRouter pattern for Next.js App Router
// =============================================================================

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
// Private Next.js internal — required to freeze route context during exit animations.
// Verified for Next.js 16.1.6. May move in future versions; see copilot-instructions.md.
import { LayoutRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { usePathname } from 'next/navigation';
import { useContext, useEffect, useState } from 'react';

// Routes where transitions are skipped entirely — both when entering and leaving.
const SKIP_TRANSITION_PATHS = ['/about'];

// AI-assisted: freezes the LayoutRouterContext so that a motion.div held by
// AnimatePresence during an exit animation keeps showing its original page
// content instead of being replaced by the incoming route's content.
function FrozenRouter({ children }: { children: React.ReactNode }) {
  const context = useContext(LayoutRouterContext);
  // useState with an initialiser captures the context value on first mount
  // and never updates it — the exiting element keeps the OLD route context.
  const [frozen] = useState(context);

  return <LayoutRouterContext.Provider value={frozen}>{children}</LayoutRouterContext.Provider>;
}

export default function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const shouldReduceMotion = useReducedMotion();
  const [prevPathname, setPrevPathname] = useState(pathname);

  useEffect(() => {
    setPrevPathname(pathname);
  }, [pathname]);

  const isCurrentSkipped = SKIP_TRANSITION_PATHS.some((p) => pathname.startsWith(p));
  const isPreviousSkipped = SKIP_TRANSITION_PATHS.some((p) => prevPathname.startsWith(p));
  const shouldSkip = isCurrentSkipped || isPreviousSkipped;

  if (shouldSkip) {
    return <>{children}</>;
  }

  if (shouldReduceMotion) {
    return (
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={pathname}
          className="page-transition-wrapper"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.01 } }}
          transition={{ duration: 0.01 }}
        >
          <FrozenRouter>{children}</FrozenRouter>
        </motion.div>
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={pathname}
        className="page-transition-wrapper"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: 0.15, ease: 'easeIn' as const } }}
        transition={{ duration: 0.2, ease: 'easeOut' as const }}
      >
        <FrozenRouter>{children}</FrozenRouter>
      </motion.div>
    </AnimatePresence>
  );
}
