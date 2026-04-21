// =============================================================================
// CLIENT COMPONENT — TourCompletionToast
// =============================================================================
// Brief congratulations toast shown after the user finishes the full tour.
// Auto-dismisses after a few seconds with a fade-out animation.
//
// AI-assisted: auto-dismissing toast notification for tour completion
// =============================================================================

'use client';

import { useEffect, useState } from 'react';

interface TourCompletionToastProps {
  onDismiss: () => void;
}

export default function TourCompletionToast({ onDismiss }: TourCompletionToastProps) {
  // Controls the toast's opacity; set to false to start the CSS fade-out before the component unmounts.
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let innerTimer: ReturnType<typeof setTimeout>;
    // Hides the toast after 4 s, then waits 300 ms for the fade-out animation before unmounting.
    const timer = setTimeout(() => {
      setVisible(false);
      // Wait for fade-out animation before unmounting
      innerTimer = setTimeout(onDismiss, 300);
    }, 4000);

    return () => {
      clearTimeout(timer);
      clearTimeout(innerTimer);
    };
  }, [onDismiss]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-6 left-1/2 z-70 -translate-x-1/2 rounded-xl border border-border bg-background px-6 py-4 shadow-xl transition-opacity duration-300 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div className="flex items-center gap-3">
        <span className="text-2xl" aria-hidden="true">
          🎉
        </span>
        <div>
          <p className="text-sm font-semibold text-foreground">Tour complete!</p>
          <p className="text-xs text-muted-foreground">You&apos;re all set. Happy collecting!</p>
        </div>
      </div>
    </div>
  );
}
