'use client';

import { useState, useRef } from 'react';
import Link from 'next/link';
import { SubmitButton } from '@/components/auth/SubmitButton';
import { navigateTo } from '@/lib/clientNavigation';
import { createClient } from '@/lib/supabase/client';
import { loginSchema } from '@/lib/schemas/auth';

type LoginFormProps = {
  initialError?: string | null;
};

// AI-assisted: detects the "Email not confirmed" error Supabase returns when a
// user attempts to sign in before clicking their confirmation link.
const EMAIL_NOT_CONFIRMED = 'Email not confirmed';

export default function LoginForm({ initialError = null }: LoginFormProps) {
  const [error, setError] = useState<string | null>(initialError);
  const [isPending, setIsPending] = useState(false);
  const [resendState, setResendState] = useState<'idle' | 'pending' | 'sent' | 'error'>('idle');
  const emailRef = useRef<HTMLInputElement>(null);

  const emailUnconfirmed = error === EMAIL_NOT_CONFIRMED;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setResendState('idle');
    setIsPending(true);

    const formData = new FormData(event.currentTarget);

    // AI-assisted: validates email and password fields with Zod before submitting to Supabase
    const parsed = loginSchema.safeParse({
      email: formData.get('email'),
      password: formData.get('password'),
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please enter your email and password.');
      setIsPending(false);
      return;
    }

    // AI-assisted: authenticates with the browser Supabase client so the auth
    // cookies are written directly by the browser session flow.
    const client = createClient();
    const { error: signInError } = await client.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (signInError) {
      setError(signInError.message);
      setIsPending(false);
      return;
    }

    // AI-assisted: checks MFA assurance level after password login — users with
    // an enrolled TOTP factor must complete the challenge before reaching the dashboard.
    // Fails closed: if the AAL call errors we route to /mfa-challenge rather than
    // /dashboard to avoid accidentally bypassing MFA for enrolled users.
    // Follows the official Supabase pattern: nextLevel === 'aal2' && nextLevel !== currentLevel.
    const { data: aalData, error: aalError } =
      await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalError || (aalData?.nextLevel === 'aal2' && aalData.nextLevel !== aalData.currentLevel)) {
      navigateTo('/mfa-challenge');
    } else {
      navigateTo('/dashboard');
    }
  }

  // AI-assisted: resends the signup confirmation email using the address already
  // typed in the email field so the user can confirm without re-entering details.
  async function handleResend() {
    const email = emailRef.current?.value;
    if (!email) return;

    setResendState('pending');
    const { error: resendError } = await createClient().auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });

    setResendState(resendError ? 'error' : 'sent');
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 space-y-6">
      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {emailUnconfirmed ? (
            <>
              <p>
                Your email address hasn&apos;t been confirmed yet. Check your inbox (and spam
                folder) for the confirmation link.
              </p>
              {resendState === 'sent' ? (
                <p className="mt-2 font-medium">Confirmation email resent — check your inbox.</p>
              ) : (
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resendState === 'pending'}
                  className="mt-2 font-medium underline underline-offset-2 hover:no-underline disabled:opacity-60"
                >
                  {resendState === 'pending' ? 'Sending…' : 'Resend confirmation email'}
                </button>
              )}
              {resendState === 'error' && (
                <p className="mt-1">Failed to resend — please try signing up again.</p>
              )}
            </>
          ) : (
            error
          )}
        </div>
      )}

      <div>
        <label htmlFor="email" className="block text-sm font-medium text-foreground">
          Email address
        </label>
        <input
          ref={emailRef}
          type="email"
          id="email"
          name="email"
          autoComplete="email"
          required
          className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          placeholder="you@example.com"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-sm font-medium text-foreground">
          Password
        </label>
        <input
          type="password"
          id="password"
          name="password"
          autoComplete="current-password"
          required
          className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          placeholder="••••••••"
        />
        <Link
          href="/forgot-password"
          className="mt-2 inline-block text-sm font-medium text-primary hover:text-primary/90"
        >
          Forgot password?
        </Link>
      </div>

      <SubmitButton label="Log in" pendingLabel="Logging in…" pending={isPending} />
    </form>
  );
}
