'use client';

// =============================================================================
// MfaEnrollModal — TOTP enrollment modal (two-step: QR code → verify)
// =============================================================================
// AI-assisted: guides the user through scanning a QR code and verifying a
// 6-digit TOTP code before the factor is marked as verified in Supabase.
// The factor is only considered active once verify() succeeds, so abandoned
// enrolments (closed on the QR step) do not leave dangling unverified factors.
// =============================================================================

import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { createClient } from '@/lib/supabase/client';
import { challengeAndVerifyTotp } from '@/lib/supabase/mfa';

// AI-assisted: lazy-load qrcode.react (~20KB) — only needed during MFA enrollment.
// ssr: false because QR SVG generation is client-only.
const QRCodeSVG = dynamic(() => import('qrcode.react').then((mod) => mod.QRCodeSVG), {
  ssr: false,
  loading: () => (
    <div className="flex h-[180px] w-[180px] items-center justify-center">
      <div
        aria-label="Loading QR code"
        className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-primary"
      />
    </div>
  ),
});

type Props = {
  onClose: () => void;
  onSuccess: () => void;
};

type EnrollData = {
  factorId: string;
  uri: string;
  secret: string;
};

// AI-assisted: the open prop has been removed. The parent (MfaSettings) mounts
// this component conditionally — {modalOpen && <MfaEnrollModal />} — so the
// useEffect that calls enroll() only fires when the user clicks Enable, never
// on a background mount while the modal is visually closed.
export function MfaEnrollModal({ onClose, onSuccess }: Props) {
  const [enrollData, setEnrollData] = useState<EnrollData | null>(null);
  const [step, setStep] = useState<'qr' | 'verify'>('qr');
  const [code, setCode] = useState('');
  // loading starts true — the enroll() call is async and resolves it
  const [loading, setLoading] = useState(true);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // The modal is conditionally rendered (if !open return null), so this component
  // mounts fresh each time it becomes visible — no synchronous state resets needed.
  // All setState calls here are in the async .then() callback, not the effect body.
  //
  // AI-assisted: before enrolling, clean up any dangling unverified TOTP factors
  // left by a previous abandoned setup (user closed on the QR step). Supabase
  // rejects enroll() if a factor with the same friendly name already exists,
  // even if it was never verified.
  useEffect(() => {
    let cancelled = false;

    async function startEnroll() {
      const supabase = createClient();

      // Remove any leftover unverified TOTP factors before starting fresh.
      const { data: listData } = await supabase.auth.mfa.listFactors();
      if (!cancelled && listData) {
        const unverified = listData.totp.filter((f) => f.status !== 'verified');
        await Promise.all(unverified.map((f) => supabase.auth.mfa.unenroll({ factorId: f.id })));
      }

      if (cancelled) return;

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Authenticator App',
      });

      if (cancelled) return;
      if (error || !data) {
        setEnrollError(error?.message ?? 'Could not start MFA setup. Please try again.');
      } else {
        setEnrollData({
          factorId: data.id,
          uri: data.totp.uri,
          secret: data.totp.secret,
        });
      }
      setLoading(false);
    }

    startEnroll();

    return () => {
      cancelled = true;
    };
  }, []); // runs once on mount — component remounts each time the modal opens

  async function handleVerify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enrollData) return;

    setLoading(true);
    setVerifyError(null);

    const errorMessage = await challengeAndVerifyTotp(enrollData.factorId, code);
    setLoading(false);

    if (errorMessage) {
      setVerifyError(errorMessage);
      return;
    }

    onSuccess();
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mfa-enroll-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-border bg-background p-6 shadow-lg">
        <h2 id="mfa-enroll-heading" className="text-lg font-semibold text-foreground">
          Set Up Two-Factor Authentication
        </h2>

        {/* Loading state — waiting for enroll() */}
        {loading && !enrollData && (
          <div className="mt-6 flex justify-center py-8">
            <div
              aria-label="Loading"
              className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary"
            />
          </div>
        )}

        {/* Enroll API error */}
        {enrollError && (
          <div
            role="alert"
            aria-live="polite"
            className="mt-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
          >
            {enrollError}
          </div>
        )}

        {/* Step 1 — QR code */}
        {enrollData && step === 'qr' && (
          <>
            <p className="mt-3 text-sm text-muted-foreground">
              Scan the QR code below with an authenticator app (e.g. Google Authenticator, Authy).
              Then click <strong>Next</strong> to enter your first code.
            </p>

            <div className="mt-5 flex justify-center rounded-lg bg-white p-4">
              <QRCodeSVG value={enrollData.uri} size={180} />
            </div>

            <div className="mt-4">
              <p className="text-xs font-medium text-muted-foreground">
                Can&apos;t scan? Enter this setup key manually:
              </p>
              <p
                aria-label="Manual setup key"
                className="mt-1 break-all rounded border border-border bg-muted px-3 py-2 font-mono text-xs text-foreground"
              >
                {enrollData.secret}
              </p>
            </div>

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setVerifyError(null);
                  setStep('verify');
                }}
                className="flex-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Next — Enter Code
              </button>
            </div>
          </>
        )}

        {/* Step 2 — verify */}
        {enrollData && step === 'verify' && (
          <form onSubmit={handleVerify} className="mt-4 space-y-4">
            <p className="text-sm text-muted-foreground">
              Enter the 6-digit code from your authenticator app to finish setup.
            </p>

            {verifyError && (
              <div
                role="alert"
                aria-live="polite"
                className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
              >
                {verifyError}
              </div>
            )}

            <div>
              <label
                htmlFor="totp-enroll-code"
                className="block text-sm font-medium text-foreground"
              >
                Verification Code
              </label>
              <input
                id="totp-enroll-code"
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

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setVerifyError(null);
                  setStep('qr');
                }}
                className="flex-1 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading || code.length < 6}
                className="flex-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
              >
                {loading ? 'Verifying…' : 'Enable MFA'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
