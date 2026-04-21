// =============================================================================
// DASHBOARD PAGE
// =============================================================================
// Main authenticated user dashboard. Shows welcome greeting, account stats,
// collection management with modal create form, and AI premium panel.
// =============================================================================

import type { Metadata } from 'next';
import Link from 'next/link';
import { createSupabaseClient } from '@/lib/supabase/server';
import { readTierFromAccessToken } from '@/lib/supabase/jwtClaims';
import { getAiUsageThisMonth, AI_TIER_LIMITS, nextResetDate } from '@/lib/ai/usage';
import DashboardCollections from '@/components/dashboard/DashboardCollections';
import WelcomeTourModal from '@/components/dashboard/WelcomeTourModal';
import { cn } from '@/lib/utils';
import type { DashboardCollectionSummary, SubscriptionTier } from '@/types';

export const metadata: Metadata = {
  title: 'Dashboard',
  description: 'Your personal dashboard.',
};

export default async function DashboardPage() {
  const supabase = await createSupabaseClient();

  // AI-assisted: refreshSession() refreshes the JWT and returns the session + user in one call.
  // This replaces the previous pattern of refreshSession() + getAuthenticatedUserId() + getUser()
  // which made 3+ sequential network calls. Now we get everything in a single round-trip.
  const { data: refreshData } = await supabase.auth.refreshSession();
  const authUser = refreshData?.user ?? null;
  const authUserId = authUser?.id ?? null;

  // Read subscription tier directly from the refreshed JWT — no extra getClaims() call needed
  const tier: SubscriptionTier = readTierFromAccessToken(refreshData?.session ?? null);

  // Check MFA status — getAuthenticatorAssuranceLevel reads the in-memory session, no network call
  const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const needsMfa =
    authUser != null && aalData?.nextLevel === 'aal2' && aalData.nextLevel !== aalData.currentLevel;

  // If user needs MFA or is not authenticated, treat as unauthenticated
  const isAuthenticated = authUser != null && !needsMfa;

  // Look up the app-level user_id from the User table (single query instead of getAuthenticatedUserId's 3 calls)
  let userId: number | null = null;
  let displayName = '';

  // Shape returned by the Collection + Game(name) PostgREST join
  interface RawCollectionRow {
    collection_id: number;
    collection_name: string;
    game_id: number | null;
    Game: { name: string } | null;
  }

  let aiUsed = 0;
  let aiLimit = 0;
  let aiResetsAt: string | null = null;
  let totalCollections: number | null = null;
  let totalCards: number | null = null;
  let dashboardCollectionView = true;
  let rawCollections: RawCollectionRow[] = [];

  if (isAuthenticated && authUserId) {
    // AI-assisted: first batch — queries that depend on authUserId (auth UUID), not app user_id.
    // Profile lookup + settings run in parallel to minimize Vercel latency.
    const [profileResult, settingsResult] = await Promise.all([
      supabase
        .from('User')
        .select('user_id, username, email')
        .eq('auth_user_id', authUserId)
        .maybeSingle(),
      supabase
        .from('user_settings')
        .select('dashboard_collection_view')
        .eq('id', authUserId)
        .maybeSingle(),
    ]);

    // We need user_id from the profile to query collections and cards
    userId = profileResult.data?.user_id ?? null;
    displayName = profileResult.data?.username || profileResult.data?.email || '';

    // Handle user_settings: insert default row on first visit
    if (settingsResult.data === null) {
      await supabase.from('user_settings').insert({ id: authUserId });
    } else {
      dashboardCollectionView = settingsResult.data.dashboard_collection_view as boolean;
    }
  }

  // AI-assisted: second batch — queries that depend on the resolved app user_id.
  // Collection counts, card counts, collection list, and AI usage all run in parallel.
  // AI usage is included conditionally: free tier always resolves to 0 immediately.
  if (userId !== null) {
    const [collectionsCountResult, cardsCountResult, collectionsResult, aiUsedResult] =
      await Promise.all([
        supabase
          .from('Collection')
          .select('collection_id', { count: 'exact', head: true })
          .eq('user_id', userId),
        supabase
          .from('CardCollection')
          .select('card_id, Collection!inner(user_id)', { count: 'exact', head: true })
          .eq('Collection.user_id', userId),
        supabase
          .from('Collection')
          .select('collection_id, collection_name, game_id, Game(name)')
          .eq('user_id', userId)
          .order('collection_name', { ascending: true }),
        tier !== 'free' ? getAiUsageThisMonth(supabase, userId) : Promise.resolve(0),
      ]);

    totalCollections = collectionsCountResult.error ? null : (collectionsCountResult.count ?? 0);
    totalCards = cardsCountResult.error ? null : (cardsCountResult.count ?? 0);
    rawCollections = (collectionsResult.data ?? []) as unknown as RawCollectionRow[];

    if (tier === 'premium' || tier === 'premium_plus') {
      aiUsed = aiUsedResult as number;
      aiLimit = AI_TIER_LIMITS[tier];
      aiResetsAt = nextResetDate();
    }
  }

  const resetLabel = aiResetsAt
    ? new Date(aiResetsAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    : null;

  // Build a card-count map for every collection the user owns in one query
  let cardCountMap: Record<number, number> = {};
  if (userId !== null && rawCollections.length > 0) {
    const collectionIds = rawCollections.map((c) => c.collection_id);
    const { data: cardCountData } = await supabase
      .from('CardCollection')
      .select('collection_id')
      .in('collection_id', collectionIds);
    (cardCountData ?? []).forEach((row) => {
      const id = (row as { collection_id: number }).collection_id;
      cardCountMap[id] = (cardCountMap[id] ?? 0) + 1;
    });
  }

  const collectionSummaries: DashboardCollectionSummary[] = rawCollections.map((c) => ({
    collectionId: c.collection_id,
    collectionName: c.collection_name,
    gameName: c.Game?.name ?? null,
    cardCount: cardCountMap[c.collection_id] ?? 0,
  }));

  const isPremium = tier !== 'free';
  const aiRemaining = isPremium ? Math.max(aiLimit - aiUsed, 0) : 0;

  return (
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      {/* Welcome tour modal — shown once to new users on first dashboard visit */}
      <WelcomeTourModal />
      <div className="mx-auto max-w-7xl">
        {/* --- Section 1: Welcome + Stats Row --- */}
        <div>
          <h1 className="text-3xl font-bold text-foreground">
            Welcome back{displayName ? `, ${displayName}` : ''}!
          </h1>
          <p className="mt-2 text-muted-foreground">Here&apos;s an overview of your account.</p>
        </div>

        {/* Tour anchor: highlights the stats row during onboarding */}
        <div
          data-tour="stats-row"
          className="mt-8 flex justify-center gap-2 sm:grid sm:grid-cols-3 sm:gap-6"
        >
          {/* Total Collections */}
          <div className="flex h-24 w-24 flex-col items-center justify-center rounded-xl border border-border bg-background p-2 sm:h-auto sm:w-auto sm:p-6 text-center">
            <p className="text-xs sm:text-sm font-medium text-muted-foreground">
              Total Collections
            </p>
            <p className="mt-1 sm:mt-2 text-lg sm:text-3xl font-bold text-foreground">
              {totalCollections !== null ? totalCollections : '—'}
            </p>
          </div>

          {/* Total Cards Owned */}
          <div className="flex h-24 w-24 flex-col items-center justify-center rounded-xl border border-border bg-background p-2 sm:h-auto sm:w-auto sm:p-6 text-center">
            <p className="text-xs sm:text-sm font-medium text-muted-foreground">
              Total Cards Owned
            </p>
            <p className="mt-1 sm:mt-2 text-lg sm:text-3xl font-bold text-foreground">
              {totalCards !== null ? totalCards : '—'}
            </p>
          </div>

          {/* AI Checks Remaining */}
          <div className="flex h-24 w-24 flex-col items-center justify-center rounded-xl border border-border bg-background p-2 sm:h-auto sm:w-auto sm:p-6 text-center">
            <p className="text-xs sm:text-sm font-medium text-muted-foreground">
              AI Checks Remaining
            </p>
            {isPremium ? (
              <p className="mt-1 sm:mt-2 text-lg sm:text-3xl font-bold text-foreground">
                {aiRemaining}
                <br className="sm:hidden" />
                <span className="ml-1 text-xs sm:text-lg font-normal text-muted-foreground">
                  / {aiLimit}
                </span>
              </p>
            ) : (
              <>
                <p className="mt-1 sm:mt-2 text-lg sm:text-3xl font-bold text-muted-foreground">
                  —
                </p>
                <p className="hidden sm:block mt-2 text-xs text-muted-foreground">
                  <Link href="/premium" className="text-primary underline-offset-2 hover:underline">
                    Upgrade
                  </Link>{' '}
                  to unlock AI checks
                </p>
              </>
            )}
          </div>
        </div>

        {/* --- Section 2: Collections --- */}
        <div className="mt-8">
          <DashboardCollections
            collections={collectionSummaries}
            dashboardCollectionView={dashboardCollectionView}
          />
        </div>

        {/* --- Section 3: AI Checks / Premium Panel --- */}
        <div className="mt-8 rounded-xl border border-border bg-background p-8">
          <h2 className="text-xl font-semibold text-foreground">AI Card Identification</h2>
          {isPremium ? (
            <>
              <p className="mt-2 text-sm text-muted-foreground">
                You&apos;ve used <span className="font-medium text-foreground">{aiUsed}</span> of{' '}
                <span className="font-medium text-foreground">{aiLimit}</span> AI checks this month.
                {resetLabel && <span className="ml-1">Resets on {resetLabel}.</span>}
              </p>
              {/* Progress bar */}
              <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    aiUsed >= aiLimit
                      ? 'bg-red-500'
                      : aiLimit > 0 && aiUsed / aiLimit >= 0.8
                        ? 'bg-amber-500'
                        : 'bg-primary'
                  )}
                  style={{
                    width: aiLimit > 0 ? `${Math.min((aiUsed / aiLimit) * 100, 100)}%` : '0%',
                  }}
                  role="progressbar"
                  aria-valuenow={aiUsed}
                  aria-valuemin={0}
                  aria-valuemax={aiLimit}
                />
              </div>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-muted-foreground">
                AI card identification lets you snap a photo of any trading card and instantly
                identify it. Premium members get up to{' '}
                <span className="font-medium text-foreground">{AI_TIER_LIMITS.premium}</span> AI
                checks per month.
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                AI Checks Remaining: <span className="font-medium text-foreground">0</span>
              </p>
              <div className="mt-4">
                <Link
                  href="/premium"
                  className="inline-block rounded-lg bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  Upgrade to Premium
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
