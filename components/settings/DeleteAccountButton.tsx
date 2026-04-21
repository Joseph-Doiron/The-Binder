'use client';

// =============================================================================
// DeleteAccountButton — two-step confirmation then DELETE /api/profile
// =============================================================================
// AI-assisted: two-step confirmation prevents accidental deletion; redirects to
// /login after the account is fully removed so the session cannot be reused.
// =============================================================================

import { useState } from 'react';

type Status = 'idle' | 'confirming' | 'loading' | 'error';

export function DeleteAccountButton() {
  const [status, setStatus] = useState<Status>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleDelete = async () => {
    setStatus('loading');
    setErrorMessage(null);

    try {
      const res = await fetch('/api/profile', { method: 'DELETE' });

      let body: { message?: string } = {};
      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.includes('application/json')) {
        try {
          body = (await res.json()) as typeof body;
        } catch {
          // JSON parse failed — body stays empty
        }
      }

      if (!res.ok) {
        setStatus('error');
        setErrorMessage(
          body.message ?? `Could not delete account (${res.status}). Please try again.`
        );
        return;
      }

      // Hard-navigate to login — the session is gone, no client state to preserve
      window.location.href = '/login';
    } catch {
      setStatus('error');
      setErrorMessage('Network error. Please check your connection and try again.');
    }
  };

  if (status === 'confirming') {
    return (
      <div className="mt-4 rounded-lg border border-red-300 bg-red-50 p-4 dark:border-red-800 dark:bg-red-900/20">
        <p className="text-sm font-medium text-red-900 dark:text-red-200">
          Are you sure you want to permanently delete your account?
        </p>
        <p className="mt-1 text-sm text-red-800 dark:text-red-300">
          This will immediately and irreversibly delete your profile, all collections, cards, and
          subscription data. You will not be able to log in again with this account.
        </p>
        <div className="mt-3 flex gap-3">
          <button
            type="button"
            onClick={() => void handleDelete()}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700"
          >
            Yes, permanently delete my account
          </button>
          <button
            type="button"
            onClick={() => setStatus('idle')}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-2">
      {status === 'error' && errorMessage && (
        <p role="alert" className="text-sm text-red-600">
          {errorMessage}
        </p>
      )}
      <button
        type="button"
        disabled={status === 'loading'}
        onClick={() => setStatus('confirming')}
        className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 hover:text-red-800 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-900/20"
      >
        {status === 'loading' ? 'Deleting account…' : 'Delete account'}
      </button>
    </div>
  );
}
