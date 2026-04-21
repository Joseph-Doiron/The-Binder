'use client';

// =============================================================================
// MfaSettings — shows current TOTP factor status and controls to enable/disable
// =============================================================================
// AI-assisted: loads factor list on mount; disable flow requires a valid TOTP
// code before calling unenroll() to prevent a stolen session from silently
// removing the second factor.
// =============================================================================

import { useState, useEffect } from 'react';
import type { Factor } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { challengeAndVerifyTotp } from '@/lib/supabase/mfa';
import { MfaEnrollModal } from '@/components/settings/MfaEnrollModal';

type MfaStatus = 'loading' | 'unenrolled' | 'enrolled';

export function MfaSettings() {
  const [status, setStatus] = useState<MfaStatus>('loading');
  const [factor, setFactor] = useState<Factor | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  // Disable flow state
  const [disabling, setDisabling] = useState(false);
  const [disableCode, setDisableCode] = useState('');
  const [disableLoading, setDisableLoading] = useState(false);
  const [disableError, setDisableError] = useState<string | null>(null);
  const [justDisabled, setJustDisabled] = useState(false);

  // AI-assisted: loads the initial factor list using an inline .then() callback
  // so setState is called inside a callback (not directly in the effect body),
  // satisfying the react-hooks/set-state-in-effect rule.
  useEffect(() => {
    let cancelled = false;
    createClient()
      .auth.mfa.listFactors()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) {
          setFactor(null);
          setStatus('unenrolled');
          return;
        }
        const verifiedFactor = data.totp.find((f) => f.status === 'verified') ?? null;
        setFactor(verifiedFactor);
        setStatus(verifiedFactor ? 'enrolled' : 'unenrolled');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Refreshes the factor list from event handlers (handleDisable, onSuccess).
  // Only called from user interactions — not from a useEffect.
  async function refreshFactors() {
    setStatus('loading');
    const { data, error } = await createClient().auth.mfa.listFactors();
    if (error || !data) {
      setFactor(null);
      setStatus('unenrolled');
      return;
    }
    const verifiedFactor = data.totp.find((f) => f.status === 'verified') ?? null;
    setFactor(verifiedFactor);
    setStatus(verifiedFactor ? 'enrolled' : 'unenrolled');
  }

  async function handleDisable(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!factor) return;

    setDisableLoading(true);
    setDisableError(null);

    const errorMessage = await challengeAndVerifyTotp(factor.id, disableCode);

    if (errorMessage) {
      setDisableError(errorMessage);
      setDisableLoading(false);
      return;
    }

    const supabase = createClient();
    const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
    setDisableLoading(false);

    if (unenrollError) {
      setDisableError(unenrollError.message ?? 'Could not disable MFA. Please try again.');
      return;
    }

    setDisabling(false);
    setDisableCode('');
    setJustDisabled(true);
    await refreshFactors();
  }

  // ── Loading ─────────────────────────────────────────────────────────────────
  if (status === 'loading') {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <div
          aria-label="Loading MFA status"
          className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary"
        />
        <span>Loading security settings…</span>
      </div>
    );
  }

  // ── Unenrolled ──────────────────────────────────────────────────────────────
  if (status === 'unenrolled') {
    return (
      <>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-foreground">Authenticator App (TOTP)</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Not enabled. Add extra security with a one-time passcode.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setJustDisabled(false);
              setModalOpen(true);
            }}
            className="ml-4 shrink-0 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Enable
          </button>
        </div>

        {justDisabled && (
          <p
            role="status"
            aria-live="polite"
            className="mt-3 text-sm text-green-700 dark:text-green-400"
          >
            Two-factor authentication has been disabled.
          </p>
        )}

        {modalOpen && (
          <MfaEnrollModal
            onClose={() => setModalOpen(false)}
            onSuccess={async () => {
              setModalOpen(false);
              setJustDisabled(false);
              await refreshFactors();
            }}
          />
        )}
      </>
    );
  }

  // ── Enrolled ────────────────────────────────────────────────────────────────
  return (
    <div>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div>
            <p className="text-sm font-medium text-foreground">Authenticator App (TOTP)</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {factor?.friendly_name ?? 'Authenticator App'}
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-800 ring-1 ring-green-300 dark:bg-green-900/30 dark:text-green-300 dark:ring-green-700">
            Enabled
          </span>
        </div>

        {!disabling && (
          <button
            type="button"
            onClick={() => {
              setDisabling(true);
              setDisableCode('');
              setDisableError(null);
            }}
            className="ml-4 shrink-0 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            Disable
          </button>
        )}
      </div>

      {/* Confirmation form — TOTP required before unenroll */}
      {disabling && (
        <form
          onSubmit={handleDisable}
          className="mt-4 space-y-3 rounded-lg border border-border p-4"
        >
          <p className="text-sm text-muted-foreground">
            Enter your 6-digit authenticator code to confirm disabling two-factor authentication.
          </p>

          {disableError && (
            <div
              role="alert"
              aria-live="polite"
              className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
            >
              {disableError}
            </div>
          )}

          <div>
            <label
              htmlFor="disable-totp-code"
              className="block text-sm font-medium text-foreground"
            >
              Verification Code
            </label>
            <input
              id="disable-totp-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              required
              value={disableCode}
              onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, ''))}
              className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              placeholder="000000"
            />
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => {
                setDisabling(false);
                setDisableCode('');
                setDisableError(null);
              }}
              className="flex-1 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={disableLoading || disableCode.length < 6}
              className="flex-1 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-60"
            >
              {disableLoading ? 'Disabling…' : 'Confirm Disable'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
