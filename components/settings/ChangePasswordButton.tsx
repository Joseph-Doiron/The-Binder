'use client';

// =============================================================================
// ChangePasswordButton — allows authenticated users to change their password
// =============================================================================
// AI-assisted: opens a form where users can enter a new password and confirm.
// Requires authentication (session must be active).
// =============================================================================

import { useState } from 'react';
import { z } from 'zod';

type Status = 'idle' | 'open' | 'loading' | 'success' | 'error';

const changePasswordSchema = z
  .object({
    newPassword: z.string().min(1, 'New password is required'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Passwords do not match',
        path: ['confirmPassword'],
      });
    }
  });

type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export function ChangePasswordButton() {
  const [status, setStatus] = useState<Status>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({ newPassword: '', confirmPassword: '' });

  const handleOpen = () => setStatus('open');

  const handleClose = () => {
    setStatus('idle');
    setErrorMessage(null);
    setIsSubmitting(false);
    setFormData({ newPassword: '', confirmPassword: '' });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    // Validate form
    const parsed = changePasswordSchema.safeParse(formData);
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Please complete all required fields.');
      setIsSubmitting(false);
      return;
    }

    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });

      if (!response.ok) {
        const data = (await response.json()) as { message?: string };
        setErrorMessage(data.message ?? 'Failed to change password. Please try again.');
        setIsSubmitting(false);
        return;
      }

      setStatus('success');
      setFormData({ newPassword: '', confirmPassword: '' });
      setIsSubmitting(false);
      setTimeout(() => handleClose(), 3000);
    } catch (err) {
      setErrorMessage('Connection error. Please try again.');
      setIsSubmitting(false);
    }
  };

  if (status === 'success') {
    return (
      <div className="rounded-lg border border-green-500 bg-green-50 p-4 text-sm text-green-800 dark:border-green-400 dark:bg-green-900/20 dark:text-green-400">
        <p className="font-medium">Password changed successfully!</p>
        <p className="mt-1">You can close this message.</p>
      </div>
    );
  }

  if (status === 'open') {
    return (
      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <h3 className="font-medium text-foreground">Change Password</h3>

        {errorMessage && (
          <div
            className="rounded-lg border border-red-500 bg-red-50 p-3 text-sm text-red-700 dark:border-red-400 dark:bg-red-900/20 dark:text-red-400"
            role="alert"
          >
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="newPassword" className="block text-sm font-medium text-foreground">
              New password
            </label>
            <input
              type="password"
              id="newPassword"
              name="newPassword"
              autoComplete="new-password"
              required
              value={formData.newPassword}
              onChange={(e) => setFormData({ ...formData, newPassword: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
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
              value={formData.confirmPassword}
              onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              placeholder="••••••••"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              {isSubmitting ? 'Changing…' : 'Change password'}
            </button>
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleOpen}
      className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
    >
      Change password
    </button>
  );
}
