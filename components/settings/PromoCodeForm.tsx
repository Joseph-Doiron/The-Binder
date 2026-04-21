'use client';

// =============================================================================
// PromoCodeForm — promo code redemption UI for the profile/settings page
// =============================================================================
// Client component: submits via Server Action (redeemPromoCode) using
// useActionState. Shown only to free-tier users. On success, displays the
// premium expiry date and hides the input.
//
// AI-assisted: promo code redemption form with inline validation feedback
// =============================================================================

import { useActionState } from 'react';
import { redeemPromoCode } from '@/app/actions/promo';
import type { ActionState } from '@/types';

const initialState: ActionState<{ currentPeriodEnd: string }> = { status: 'idle' };

export function PromoCodeForm() {
  const [state, action, isPending] = useActionState(redeemPromoCode, initialState);

  // On success, replace the form with a confirmation message
  if (state.status === 'success' && state.data?.currentPeriodEnd) {
    const expiryLabel = new Date(state.data.currentPeriodEnd).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    return (
      <div
        role="status"
        aria-live="polite"
        className="mt-4 rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800 dark:border-green-700 dark:bg-green-900/20 dark:text-green-300"
      >
        <p className="font-medium">Premium activated!</p>
        <p className="mt-0.5">
          Your free month runs until{' '}
          <strong className="text-green-900 dark:text-green-200">{expiryLabel}</strong>. Enjoy the
          AI card identification features.
        </p>
      </div>
    );
  }

  const hasError = state.status === 'error' && !!state.message;

  return (
    <div className="mt-6 border-t border-border pt-6">
      <h3 className="text-sm font-medium text-foreground">Have a promo code?</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Enter your code below to activate a free month of Premium.
      </p>

      <form action={action} className="mt-3" noValidate>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <div className="flex-1">
            <label htmlFor="promo-code-input" className="sr-only">
              Promo code
            </label>
            <input
              id="promo-code-input"
              name="code"
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder="e.g. DEMO2026"
              disabled={isPending}
              aria-invalid={hasError ? 'true' : 'false'}
              aria-describedby={hasError ? 'promo-code-error' : undefined}
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 sm:shrink-0"
          >
            {isPending ? 'Redeeming…' : 'Redeem'}
          </button>
        </div>

        {hasError && (
          <p
            id="promo-code-error"
            role="alert"
            aria-live="polite"
            className="mt-2 text-sm text-red-600 dark:text-red-400"
          >
            {state.message}
          </p>
        )}
      </form>
    </div>
  );
}
