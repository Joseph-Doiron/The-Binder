// AI-assisted: server component that checks auth state and fetches the user's current
// subscription tier from Supabase, then passes both to the interactive PricingCards
// client component so it can reflect the user's plan without any client-side data fetching.

import type { Metadata } from 'next';
import { createSupabaseClient } from '@/lib/supabase/server';
import { readTierFromAccessToken } from '@/lib/supabase/jwtClaims';
import PricingCards from '@/components/pricing/PricingCards';
import type { SubscriptionTier } from '@/types';

export const metadata: Metadata = {
  title: 'Premium',
  description:
    'The Binder premium plans -- free forever for collectors, with Premium AI card detection for Pokemon and more.',
};

export default async function PremiumPage() {
  const supabase = await createSupabaseClient();

  // AI-assisted: refreshSession() returns both user and session in one call.
  // Read tier directly from the refreshed JWT instead of separate getClaims() + getAuthenticatedUserId() calls.
  const { data: refreshData } = await supabase.auth.refreshSession();
  const isLoggedIn = refreshData?.user !== null;
  const currentTier = readTierFromAccessToken(refreshData?.session ?? null);

  return (
    <div className="px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        {/* Header */}
        <div className="text-center">
          <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
            Simple, transparent premium plans
          </h1>
          <p className="mt-4 text-lg text-muted-foreground">
            Start free and upgrade when you need AI-powered card detection. No credit card required.
          </p>
        </div>

        {/* Interactive pricing cards -- client component owns all CTA logic */}
        <div className="mt-16">
          <PricingCards isLoggedIn={isLoggedIn} currentTier={currentTier} />
        </div>

        {/* Footer note */}
        <p className="mt-12 text-center text-sm text-muted-foreground">
          Prices shown in USD. Cancel anytime from your{' '}
          <a href="/profile" className="underline underline-offset-2 hover:text-foreground">
            account settings
          </a>
          .
        </p>
      </div>
    </div>
  );
}
