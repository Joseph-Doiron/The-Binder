'use client';

// AI-assisted: confirmation-flow downgrade button — opens the Stripe billing portal
// via POST /api/subscription/portal so the user can cancel at period end.

import { useState } from 'react';

type State = 'idle' | 'confirming' | 'loading';

export function DowngradePlanButton() {
  const [state, setState] = useState<State>('idle');
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setState('loading');
    setError(null);

    try {
      const res = await fetch('/api/subscription/portal', {
        method: 'POST',
      });

      if (!res.ok) {
        const body = (await res.json()) as { message?: string };
        setError(body.message ?? 'Something went wrong. Please try again.');
        setState('confirming');
        return;
      }

      const { url } = (await res.json()) as { url: string };
      window.location.href = url;
    } catch {
      setError('Network error. Please check your connection and try again.');
      setState('confirming');
    }
  }

  if (state === 'idle') {
    return (
      <div className="mt-4">
        <button
          type="button"
          onClick={() => setState('confirming')}
          className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          Downgrade to Free
        </button>
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-3">
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        You&apos;ll be redirected to the Stripe billing portal to cancel your subscription. You keep
        premium access until the end of your current billing period.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={state === 'loading'}
          onClick={() => void handleConfirm()}
          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {state === 'loading' ? 'Redirecting…' : 'Manage in Stripe'}
        </button>
        <button
          type="button"
          onClick={() => {
            setState('idle');
            setError(null);
          }}
          className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
