'use client';

import { useState } from 'react';
import { SubmitButton } from '@/components/auth/SubmitButton';
import { resetPasswordSchema } from '@/lib/schemas/auth';
import { navigateTo } from '@/lib/clientNavigation';

type ResetPasswordFormProps = {
  initialError?: string | null;
};

export default function ResetPasswordForm({ initialError = null }: ResetPasswordFormProps) {
  const [error, setError] = useState<string | null>(initialError);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsPending(true);

    const formData = new FormData(event.currentTarget);

    // AI-assisted: validates password fields with Zod before submitting
    const parsed = resetPasswordSchema.safeParse({
      password: formData.get('password'),
      confirmPassword: formData.get('confirmPassword'),
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please complete all required fields.');
      setIsPending(false);
      return;
    }

    try {
      // Send password reset request to API
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: parsed.data.password }),
      });

      if (!response.ok) {
        const data = (await response.json()) as { message?: string };
        setError(data.message ?? 'Failed to reset password. Please try again.');
        setIsPending(false);
        return;
      }

      // Redirect to dashboard on success
      navigateTo('/dashboard');
    } catch (err) {
      setError('Connection error. Please try again.');
      setIsPending(false);
    }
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
        <label htmlFor="password" className="block text-sm font-medium text-foreground">
          New password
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

      <SubmitButton label="Reset password" pendingLabel="Resetting…" pending={isPending} />
    </form>
  );
}
