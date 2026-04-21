'use client';

import { useState } from 'react';
import { SubmitButton } from '@/components/auth/SubmitButton';
import { forgotPasswordSchema } from '@/lib/schemas/auth';
import Link from 'next/link';

type ForgotPasswordFormProps = {
  initialError?: string | null;
};

export default function ForgotPasswordForm({ initialError = null }: ForgotPasswordFormProps) {
  const [error, setError] = useState<string | null>(initialError);
  const [isPending, setIsPending] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsPending(true);

    const formData = new FormData(event.currentTarget);

    // AI-assisted: validates email field with Zod before submitting
    const parsed = forgotPasswordSchema.safeParse({
      email: formData.get('email'),
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please enter a valid email address.');
      setIsPending(false);
      return;
    }

    try {
      // Send forgot password request to API
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: parsed.data.email }),
      });

      if (!response.ok) {
        const data = (await response.json()) as { message?: string };
        setError(data.message ?? 'Failed to send reset email. Please try again.');
        setIsPending(false);
        return;
      }

      // Show success message
      setIsSubmitted(true);
      setIsPending(false);
    } catch (err) {
      setError('Connection error. Please try again.');
      setIsPending(false);
    }
  }

  if (isSubmitted) {
    return (
      <div className="rounded-lg border border-green-500 bg-green-50 p-4 text-green-800 dark:border-green-400 dark:bg-green-900/20 dark:text-green-400">
        <h2 className="font-semibold">Check your email</h2>
        <p className="mt-2 text-sm">
          {"We've sent a password reset link to your email. Click the link to reset your password."}
        </p>
        <p className="mt-3 text-xs text-green-700 dark:text-green-300">
          {"If you don't see the email, check your spam folder."}
        </p>
        <Link
          href="/login"
          className="mt-4 inline-block text-sm font-medium text-green-700 hover:text-green-800 dark:text-green-300 dark:hover:text-green-200"
        >
          Back to login
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div
          className="rounded-lg border border-red-500 bg-red-50 p-3 text-sm text-red-700 dark:border-red-400 dark:bg-red-900/20 dark:text-red-400"
          role="alert"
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

      <SubmitButton label="Send reset link" pendingLabel="Sending…" pending={isPending} />

      <p className="text-center text-sm text-muted-foreground">
        Remember your password?{' '}
        <Link href="/login" className="font-medium text-primary hover:text-primary/90">
          Log in
        </Link>
      </p>
    </form>
  );
}
