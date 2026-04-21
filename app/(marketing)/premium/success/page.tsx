// =============================================================================
// PREMIUM SUCCESS PAGE — /premium/success
// =============================================================================
// Shown after a successful Stripe Checkout. Refreshes the Supabase session so
// the JWT immediately reflects the new subscription_tier claim.
//
// Note: Stripe webhooks are async — the DB may not be updated yet when this
// page first renders. The message reflects that, and the proxy middleware will
// refresh claims on subsequent navigations regardless.
// =============================================================================

import type { Metadata } from 'next';
import Link from 'next/link';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { SubscriptionPoller } from './SubscriptionPoller';

export const metadata: Metadata = {
  title: 'Subscription Activated',
  description: 'Your subscription is being activated.',
};

export default async function PremiumSuccessPage() {
  // Refresh the session so the custom access token hook re-runs and embeds
  // the updated subscription_tier claim into the JWT cookie.
  const supabase = await createSupabaseClient();
  await supabase.auth.refreshSession();

  // AI-assisted: read the DB tier directly — for premium→plus upgrades the DB is updated
  // synchronously, so we can show the correct tier without waiting for a webhook.
  let tier: 'premium' | 'premium_plus' = 'premium';
  const userId = await getAuthenticatedUserId(supabase);
  if (userId !== null) {
    const { data } = await supabase
      .from('Subscription')
      .select('tier')
      .eq('user_id', userId)
      .maybeSingle();
    if (data?.tier === 'premium_plus') tier = 'premium_plus';
  }

  const isPremiumPlus = tier === 'premium_plus';
  const tierLabel = isPremiumPlus ? 'Premium Plus' : 'Premium';
  const aiLimit = isPremiumPlus ? '300' : '100';

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      {/* Polls until the webhook has updated the DB, then refreshes the JWT */}
      <SubscriptionPoller />
      <div className="mx-auto max-w-md">
        {/* Checkmark icon */}
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
          <svg
            className="h-8 w-8 text-primary"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
        </div>

        <h1 className="text-3xl font-bold text-foreground">Welcome to {tierLabel}!</h1>

        <p className="mt-4 text-muted-foreground">
          Your payment was successful. Your account is being activated — it may take a few seconds
          to reflect.
        </p>

        <p className="mt-2 text-sm text-muted-foreground">
          You now have access to AI card identification and{' '}
          <strong className="text-foreground">{aiLimit} identifications per month</strong>
          {isPremiumPlus && <> plus MTG &amp; Yu-Gi-Oh! support</>}.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/dashboard"
            className="rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go to Dashboard
          </Link>
          <Link
            href="/profile"
            className="rounded-lg border border-border px-6 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            View Account Settings
          </Link>
        </div>
      </div>
    </div>
  );
}
