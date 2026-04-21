'use client';

// =============================================================================
// MfaChallengeForm — step-up TOTP form shown after password login
// =============================================================================
// AI-assisted: challenges the user's enrolled TOTP factor to elevate the
// session from AAL1 to AAL2 before granting dashboard access.
// "Back to login" signs the user out so the AAL1 session is fully cleared.
// =============================================================================

import { useState, useEffect } from 'react';
import type { Factor } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { challengeAndVerifyTotp } from '@/lib/supabase/mfa';
import { navigateTo } from '@/lib/clientNavigation';

export default function MfaChallengeForm() {
  const [factor, setFactor] = useState<Factor | null>(null);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadFactor() {
      const { data, error } = await createClient().auth.mfa.listFactors();

      if (cancelled) return;

      if (error || !data) {
        setInitError('Could not load MFA configuration. Please try logging in again.');
        return;
      }

      const verifiedFactor = data.totp.find((f) => f.status === 'verified') ?? null;

      if (!verifiedFactor) {
        // No enrolled factor — this page should not have been reached; go to dashboard
        navigateTo('/dashboard');
        return;
      }

      setFactor(verifiedFactor);
    }

    loadFactor();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!factor) return;

    setLoading(true);
    setSubmitError(null);

    const errorMessage = await challengeAndVerifyTotp(factor.id, code);
    setLoading(false);

    if (errorMessage) {
      setSubmitError(errorMessage);
      return;
    }

    navigateTo('/dashboard');
  }

  async function handleBackToLogin() {
    await createClient().auth.signOut();
    navigateTo('/login');
  }

  if (initError) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
      >
        {initError}
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-6">
      <p className="text-sm text-muted-foreground">
        Open your authenticator app and enter the 6-digit code for this account.
      </p>

      {submitError && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {submitError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label htmlFor="mfa-code" className="block text-sm font-medium text-foreground">
            Authenticator Code
          </label>
          <input
            id="mfa-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern="[0-9]{6}"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            placeholder="000000"
          />
        </div>

        <button
          type="submit"
          disabled={loading || code.length < 6 || !factor}
          className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
        >
          {loading ? 'Verifying…' : 'Verify Code'}
        </button>
      </form>

      <div className="text-center">
        <button
          type="button"
          onClick={handleBackToLogin}
          className="text-sm text-muted-foreground underline-offset-2 hover:underline"
        >
          ← Back to login
        </button>
      </div>
    </div>
  );
}
