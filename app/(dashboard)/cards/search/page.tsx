// =============================================================================
// CARD SEARCH PAGE
// =============================================================================
// Allows users to search for cards from different TCG APIs (Magic, Yu-Gi-Oh!, etc.)
// and view the results in a grid. Premium users also see the GleamVision AI
// card identification panel below the standard search form.
// =============================================================================

import type { Metadata } from 'next';
import { createSupabaseClient } from '@/lib/supabase/server';
import { readSubscriptionTierClaim } from '@/lib/supabase/jwtClaims';
import { CardSearchForm } from '@/components/cards/CardSearchForm';
import { AiCardSearch } from '@/components/cards/AiCardSearch';
import { getAiUsageThisMonth, AI_TIER_LIMITS } from '@/lib/ai/usage';
import { isAvailable } from '@/lib/ai/gleamvision';
import type { SubscriptionTier } from '@/types';

export const metadata: Metadata = {
  title: 'Search Cards',
  description: 'Search and browse trading card game cards.',
};

// AI-assisted: resolves subscription tier, monthly AI usage, and service availability server-side
export default async function CardSearchPage() {
  const supabase = await createSupabaseClient();

  // AI-assisted: use getUser() + getClaims() instead of refreshSession() to avoid
  // rotating the refresh token a second time. Navbar.tsx calls refreshSession() in the
  // same server render (layout renders before page). A second rotation invalidates the
  // first's refresh token, causing this call to return a null or stale session.
  // getUser() validates the access token (populated by the proxy) without rotating.
  // getClaims() reads JWT claims from the in-memory session loaded by getUser().
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  let isPremium = false;
  let resolvedTier: SubscriptionTier = 'free';
  let usageUsed = 0;
  let usageLimit = 0;
  let isServiceOnline = false;
  let userId: number | null = null;

  if (authUser) {
    // Read tier from JWT claims (set by the custom access token hook on sign-in / token refresh).
    const { data: claimsData } = await supabase.auth.getClaims();
    const claimedTier = readSubscriptionTierClaim(claimsData?.claims ?? null);

    // Look up the app-level user_id — needed for usage stats and the DB tier fallback.
    const { data: profile } = await supabase
      .from('User')
      .select('user_id')
      .eq('auth_user_id', authUser.id)
      .maybeSingle();

    userId = profile?.user_id ?? null;

    if (claimedTier === 'free' || claimedTier === null) {
      // AI-assisted: JWT claim is free or missing — the token may be stale (issued before the
      // user upgraded, within the 1-hour JWT validity window). Check the Subscription table
      // as the authoritative source before showing the upgrade prompt.
      if (userId !== null) {
        const { data: sub } = await supabase
          .from('Subscription')
          .select('tier')
          .eq('user_id', userId)
          .maybeSingle();
        const dbTier = sub?.tier;
        resolvedTier = dbTier === 'premium' || dbTier === 'premium_plus' ? dbTier : 'free';
      }
    } else {
      resolvedTier = claimedTier;
    }

    isPremium = resolvedTier === 'premium' || resolvedTier === 'premium_plus';

    if (isPremium && userId !== null) {
      // Run usage query and availability check in parallel — both are independent.
      // isAvailable() is intentionally deferred: free-tier users never see the AI panel
      // so there is no reason to incur the 3-second health-check timeout for them.
      const [used, online] = await Promise.all([
        getAiUsageThisMonth(supabase, userId),
        isAvailable(),
      ]);
      usageUsed = used;
      usageLimit = AI_TIER_LIMITS[resolvedTier];
      isServiceOnline = online;
    }
  }

  return (
    <div className="px-4 py-2 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        {/* --- Search Form, AI Identification & Results --- */}
        <div className="mt-8">
          <CardSearchForm
            aiSearchSlot={
              <AiCardSearch
                isPremium={isPremium}
                usageUsed={usageUsed}
                usageLimit={usageLimit}
                isServiceOnline={isServiceOnline}
                subscriptionTier={resolvedTier}
                showHeader={false}
              />
            }
          />
        </div>
      </div>
    </div>
  );
}
