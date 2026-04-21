'use client';

// Polls GET /api/subscription until the tier is premium, then refreshes the
// Supabase session (so the JWT claim updates) and triggers a server re-render.
// This handles the race between Stripe webhook delivery and page load.
//
// Renders a visible status indicator while polling and a manual refresh prompt
// if the webhook takes longer than MAX_ATTEMPTS * POLL_INTERVAL_MS (~16 s).

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const POLL_INTERVAL_MS = 2000;
const MAX_ATTEMPTS = 8; // ~16 seconds total

export function SubscriptionPoller() {
  const router = useRouter();
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const attemptsRef = useRef(0);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    intervalRef.current = setInterval(async () => {
      attemptsRef.current += 1;

      try {
        const res = await fetch('/api/subscription');
        if (res.ok) {
          const body = (await res.json()) as { data?: { tier?: string } };
          const tier = body.data?.tier;

          if (tier === 'premium' || tier === 'premium_plus') {
            clearInterval(intervalRef.current!);
            const supabase = createClient();
            await supabase.auth.refreshSession();
            router.refresh();
            return;
          }
        }
      } catch {
        // Network hiccup — will retry
      }

      if (attemptsRef.current >= MAX_ATTEMPTS) {
        clearInterval(intervalRef.current!);
        setTimedOut(true);
      }
    }, POLL_INTERVAL_MS);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [router]);

  if (timedOut) {
    return (
      <p className="mb-6 text-sm text-muted-foreground" aria-live="polite">
        Taking longer than expected.{' '}
        <button
          onClick={() => router.refresh()}
          className="font-medium text-primary underline hover:text-primary/90"
        >
          Refresh the page
        </button>{' '}
        to see your updated plan.
      </p>
    );
  }

  return (
    <div
      className="mb-6 flex items-center justify-center gap-2 text-sm text-muted-foreground"
      aria-live="polite"
    >
      {/* AI-assisted: inline SVG spinner — no dependency on an icon library */}
      <svg
        className="h-4 w-4 animate-spin text-primary"
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
        />
      </svg>
      Activating your subscription…
    </div>
  );
}
