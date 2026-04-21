'use client';

// =============================================================================
// CancelSubscriptionButton — immediately cancels the Stripe subscription and
// downgrades to free. For testing only.
// =============================================================================

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

type Status = 'idle' | 'loading' | 'error';

export function CancelSubscriptionButton() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleCancel = async () => {
    setStatus('loading');
    setErrorMessage(null);

    try {
      const res = await fetch('/api/subscription/cancel', { method: 'POST' });

      if (!res.ok) {
        const body = (await res.json()) as { message?: string };
        setStatus('error');
        setErrorMessage(body.message ?? 'Could not cancel subscription. Please try again.');
        return;
      }

      const supabase = createClient();
      await supabase.auth.refreshSession();
      setStatus('idle');
      router.refresh();
    } catch {
      setStatus('error');
      setErrorMessage('Network error. Please check your connection and try again.');
    }
  };

  return (
    <div className="mt-2 space-y-2">
      {status === 'error' && errorMessage && (
        <p role="alert" className="text-sm text-red-600">
          {errorMessage}
        </p>
      )}
      <button
        type="button"
        disabled={status === 'loading'}
        onClick={() => void handleCancel()}
        className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {status === 'loading' ? 'Cancelling…' : '[DEV] Cancel Subscription Now'}
      </button>
    </div>
  );
}
