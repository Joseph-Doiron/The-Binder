'use client';

// When returning from the Stripe Billing Portal, plan changes trigger a webhook
// that updates the DB asynchronously. This component detects the ?from=billing_portal
// query param, shows a brief "Syncing…" banner, then calls router.refresh() so the
// Server Component re-fetches the subscription row once the webhook has likely fired.

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

const REFRESH_DELAY_MS = 3500;

export function BillingPortalRefresher() {
  const router = useRouter();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      router.refresh();
      setVisible(false);
    }, REFRESH_DELAY_MS);

    return () => clearTimeout(timer);
  }, [router]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-4 flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-4 py-2 text-sm text-muted-foreground"
    >
      {/* AI-assisted: inline SVG spinner */}
      <svg
        className="h-4 w-4 shrink-0 animate-spin text-primary"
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
      Syncing billing changes…
    </div>
  );
}
