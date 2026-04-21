'use client';

import { useState } from 'react';
import { SubmitButton } from '@/components/auth/SubmitButton';
import { navigateTo } from '@/lib/clientNavigation';
import { createClient } from '@/lib/supabase/client';
import { signupSchema } from '@/lib/schemas/auth';
import { WELCOME_TOUR_FLAG } from '@/lib/tourStorageKeys';

type SignupFormProps = {
  initialError?: string | null;
};

export default function SignupForm({ initialError = null }: SignupFormProps) {
  const [error, setError] = useState<string | null>(initialError);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsPending(true);

    const formData = new FormData(event.currentTarget);

    // AI-assisted: validates signup fields with Zod (replaces manual type checks and password equality check)
    const parsed = signupSchema.safeParse({
      email: formData.get('email'),
      password: formData.get('password'),
      confirmPassword: formData.get('confirmPassword'),
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please complete all required fields.');
      setIsPending(false);
      return;
    }

    const { email, password } = parsed.data;

    // AI-assisted: signs up with the browser Supabase client so any returned
    // session is persisted through the browser-managed auth cookie flow.
    // emailRedirectTo ensures the confirmation link routes through our callback
    // handler, which calls verifyOtp to establish the session via PKCE.
    const { data, error: signUpError } = await createClient().auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (signUpError) {
      setError(signUpError.message);
      setIsPending(false);
      return;
    }

    // AI-assisted: set a localStorage flag so the dashboard can show the welcome tour modal
    // on first visit. Written here (before navigation) so it persists through the email
    // confirmation redirect flow (/verify-email → /auth/callback → /dashboard).
    try {
      localStorage.setItem(WELCOME_TOUR_FLAG, '1');
    } catch {
      // localStorage unavailable — skip silently; the modal simply won't appear.
    }

    navigateTo(data.session ? '/dashboard' : `/verify-email?email=${encodeURIComponent(email)}`);
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <div>
        <label htmlFor="email" className="block text-sm font-medium text-foreground">
          Email address
        </label>
        <input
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
          autoComplete="new-password"
          required
          className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          placeholder="••••••••"
        />
      </div>

      <div>
        <label htmlFor="confirmPassword" className="block text-sm font-medium text-foreground">
          Confirm password
        </label>
        <input
          type="password"
          id="confirmPassword"
          name="confirmPassword"
          autoComplete="new-password"
          required
          className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          placeholder="••••••••"
        />
      </div>

      <SubmitButton label="Create account" pendingLabel="Creating account…" pending={isPending} />
    </form>
  );
}
