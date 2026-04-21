// =============================================================================
// ACCOUNT SETTINGS PAGE — /profile
// =============================================================================
// Server Component: fetches the user's profile, subscription, and AI usage
// from Supabase, then passes read-only data down to client sub-components for
// the interactive parts (username form).
//
// Auth protection: handled by middleware.ts — unauthenticated users are
// redirected to /login before this page ever renders.
//
// AI-assisted: aggregates profile, subscription, AI usage, and collection count
// =============================================================================

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  getAuthenticatedSubscriptionTier,
  getAuthenticatedUserId,
  expirePromoSubscriptionIfNeeded,
} from '@/lib/auth';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAiUsageThisMonth, AI_TIER_LIMITS, nextResetDate } from '@/lib/ai/usage';
import { ProfileForm } from '@/components/settings/ProfileForm';
import { DowngradePlanButton } from '@/components/settings/DowngradePlanButton';
import { CancelSubscriptionButton } from '@/components/settings/CancelSubscriptionButton';
import { DeleteAccountButton } from '@/components/settings/DeleteAccountButton';
import { MfaSettings } from '@/components/settings/MfaSettings';
import { ChangePasswordButton } from '@/components/settings/ChangePasswordButton';
import { DashboardViewSetting } from '@/components/settings/DashboardViewSetting';
import { ThemeToggleSetting } from '@/components/settings/ThemeToggleSetting';
import { BillingPortalRefresher } from '@/components/settings/BillingPortalRefresher';
import TourStartButton from '@/components/tour/TourStartButton';
import { PromoCodeForm } from '@/components/settings/PromoCodeForm';
import { cn } from '@/lib/utils';
import type { SubscriptionTier } from '@/types';

export const metadata: Metadata = {
  title: 'Account Settings',
  description: 'Manage your profile, subscription, and account preferences.',
};

const TIER_LABELS: Record<SubscriptionTier, string> = {
  free: 'Free',
  premium: 'Premium',
  premium_plus: 'Premium+',
};

const TIER_BADGE_CLASSES: Record<SubscriptionTier, string> = {
  free: 'bg-muted text-muted-foreground',
  premium: 'bg-primary/10 text-primary ring-1 ring-primary/20',
  premium_plus:
    'bg-amber-100 text-amber-800 ring-1 ring-amber-300 dark:bg-amber-900/30 dark:text-amber-300 dark:ring-amber-700',
};

export default async function AccountSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const { from } = await searchParams;
  const fromPortal = from === 'billing_portal';
  const supabase = await createSupabaseClient();

  // Refresh the JWT so any recent subscription changes (e.g. returning from the
  // Stripe billing portal) are reflected immediately without a logout/login.
  // AI-assisted: capture the session so we can read JWT claims synchronously below.
  const { data: refreshData } = await supabase.auth.refreshSession();
  const refreshedSession = refreshData?.session ?? null;

  const userId = await getAuthenticatedUserId(supabase);

  // AI-assisted: expire any lapsed promo subscription before deriving tier.
  // If the promo period_end has passed, downgrade the DB row and re-issue the JWT
  // so the rest of this page renders with the correct free-tier state.
  if (userId !== null) {
    const wasExpired = await expirePromoSubscriptionIfNeeded(supabase, userId);
    if (wasExpired) {
      await supabase.auth.refreshSession();
    }
  }

  if (userId === null) redirect('/login');

  // ── Step 0: fetch authenticated user to check auth method ─────────────────
  // AI-assisted: determines if user has a password (password auth) or only OAuth
  const { data: authUser } = await supabase.auth.getUser();
  const hasPassword = authUser.user?.identities?.some((id) => id.provider === 'email') ?? false;

  // ── Step 1: fetch the User profile row ───────────────────────────────────
  const { data: userProfile } = await supabase
    .from('User')
    .select('user_id, username, email, profile_picture_url, created_at, role')
    .eq('user_id', userId)
    .single();

  if (!userProfile) redirect('/login');

  // ── Step 2: fetch subscription, collections count, and user settings in parallel ──
  const [tier, subscriptionResult, collectionsResult, userSettingsResult] = await Promise.all([
    getAuthenticatedSubscriptionTier(refreshedSession),
    supabase
      .from('Subscription')
      .select('status, current_period_end, stripe_subscription_id')
      .eq('user_id', userProfile.user_id)
      .maybeSingle(),
    supabase
      .from('Collection')
      .select('collection_id', { count: 'exact', head: true })
      .eq('user_id', userProfile.user_id),
    supabase
      .from('user_settings')
      .select('dashboard_collection_view')
      .eq('id', authUser.user?.id ?? '')
      .maybeSingle(),
  ]);

  const subscription = subscriptionResult.data;
  const collectionCount = collectionsResult.count ?? 0;
  const isPremium = tier === 'premium' || tier === 'premium_plus';

  // Resolve dashboard_collection_view; upsert a default row if the user has none yet
  let dashboardCollectionView = true;
  if (userSettingsResult.data === null && authUser.user) {
    // AI-assisted: insert default user_settings row if first visit to settings page
    await supabase.from('user_settings').insert({ id: authUser.user.id });
  } else if (userSettingsResult.data !== null) {
    // Safe cast: dashboard_collection_view is a boolean not-null column
    dashboardCollectionView = userSettingsResult.data.dashboard_collection_view as boolean;
  }

  // ── Step 3: fetch AI usage only if the user is a premium subscriber ───────
  let aiUsed = 0;
  let aiLimit = 0;
  let aiResetsAt: string | null = null;

  if (isPremium) {
    aiUsed = await getAiUsageThisMonth(supabase, userProfile.user_id);
    aiLimit = AI_TIER_LIMITS[tier];
    aiResetsAt = nextResetDate();
  }

  // ── Derived display values ────────────────────────────────────────────────
  const memberSince = new Date(userProfile.created_at).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const periodEnd = subscription?.current_period_end
    ? new Date(subscription.current_period_end).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null;

  const aiResetLabel = aiResetsAt
    ? new Date(aiResetsAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    : null;

  const aiPercent = aiLimit > 0 ? Math.min((aiUsed / aiLimit) * 100, 100) : 0;

  return (
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        {fromPortal && <BillingPortalRefresher />}
        {/* ── Page Header ─────────────────────────────────────────────── */}
        <div>
          <h1 className="text-3xl font-bold text-foreground">Account Settings</h1>
          <p className="mt-2 text-muted-foreground">
            Manage your profile information and preferences.
          </p>
        </div>

        {/* ── Guided Tour — entry point to start or restart the onboarding tour ── */}
        <TourStartButton />

        {/* ── Profile Information ──────────────────────────────────────── */}
        <section
          data-tour="profile-section"
          aria-labelledby="profile-heading"
          className="mt-8 rounded-xl border border-border bg-background p-6"
        >
          <h2 id="profile-heading" className="text-lg font-semibold text-foreground">
            Profile Information
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Member since {memberSince}.</p>
          <div className="mt-6">
            <ProfileForm
              initialUsername={userProfile.username}
              email={userProfile.email}
              initialProfilePictureUrl={userProfile.profile_picture_url}
            />
          </div>
        </section>

        {/* ── Subscription & Plan ──────────────────────────────────────── */}
        <section
          data-tour="subscription-section"
          aria-labelledby="subscription-heading"
          className="mt-6 rounded-xl border border-border bg-background p-6"
        >
          <h2 id="subscription-heading" className="text-lg font-semibold text-foreground">
            Subscription
          </h2>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span
              className={cn(
                'inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold',
                TIER_BADGE_CLASSES[tier]
              )}
            >
              {TIER_LABELS[tier]}
            </span>
            {subscription?.status && subscription.status !== 'active' && (
              <span className="inline-flex items-center rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700 ring-1 ring-red-300 dark:bg-red-900/30 dark:text-red-300">
                {subscription.status.replace('_', ' ')}
              </span>
            )}
          </div>

          {isPremium ? (
            <div className="mt-4 space-y-1 text-sm text-muted-foreground">
              <p>
                You are on the <strong className="text-foreground">{TIER_LABELS[tier]}</strong>{' '}
                plan.
              </p>
              {/* AI-assisted: promo subscriptions have no Stripe ID — show expiry note instead of billing portal button */}
              {subscription?.stripe_subscription_id === null ||
              subscription?.stripe_subscription_id === undefined ? (
                <>
                  {periodEnd && (
                    <p>
                      Your free promo month expires on{' '}
                      <strong className="text-foreground">{periodEnd}</strong>. After that, your
                      account will return to the Free plan automatically.
                    </p>
                  )}
                </>
              ) : (
                <>
                  {periodEnd && <p>Your current billing period ends on {periodEnd}.</p>}
                  {/* AI-assisted: upgrade nudge for premium users — links to /premium to start premium_plus checkout */}
                  {tier === 'premium' && (
                    <div className="pt-3">
                      <Link
                        href="/premium"
                        className="inline-block rounded-lg bg-amber-500 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-600"
                      >
                        Upgrade to Premium Plus
                      </Link>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        Get 300 AI identifications/month plus MTG &amp; Yu-Gi-Oh! support.
                      </p>
                    </div>
                  )}
                  <DowngradePlanButton />
                </>
              )}
            </div>
          ) : (
            <div className="mt-4">
              <p className="text-sm text-muted-foreground">
                You are on the Free plan. Upgrade to unlock AI card identification, higher
                collection limits, and more.
              </p>
              <Link
                href="/premium"
                className="mt-4 inline-block rounded-lg bg-primary px-6 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Upgrade to Premium
              </Link>
              {/* Promo code redemption — shown only to free-tier users */}
              <PromoCodeForm />
            </div>
          )}

          {/* Admin-only testing utility — visible for any subscription state */}
          {userProfile.role === 'admin' && (
            <div className="mt-4 border-t border-border pt-4">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Admin
              </p>
              <CancelSubscriptionButton />
            </div>
          )}
        </section>

        {/* ── AI Usage ─────────────────────────────────────────────────── */}
        <section
          aria-labelledby="ai-usage-heading"
          className="mt-6 rounded-xl border border-border bg-background p-6"
        >
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="ai-usage-heading" className="text-lg font-semibold text-foreground">
              AI Card Identification
            </h2>
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary ring-1 ring-primary/20">
              Premium
            </span>
          </div>

          {isPremium ? (
            <div className="mt-4">
              <div className="flex items-baseline justify-between">
                <p className="text-sm text-muted-foreground">Identifications used this month</p>
                <p className="text-sm font-semibold text-foreground">
                  {aiUsed}
                  <span className="font-normal text-muted-foreground"> / {aiLimit}</span>
                </p>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    aiUsed >= aiLimit
                      ? 'bg-red-500'
                      : aiPercent >= 80
                        ? 'bg-amber-500'
                        : 'bg-primary'
                  )}
                  style={{ width: `${aiPercent}%` }}
                  role="progressbar"
                  aria-valuenow={aiUsed}
                  aria-valuemin={0}
                  aria-valuemax={aiLimit}
                  aria-label="AI identifications used this month"
                />
              </div>
              {aiResetLabel && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Usage resets on <strong className="text-foreground">{aiResetLabel}</strong>.
                </p>
              )}
              {aiUsed >= aiLimit && aiLimit > 0 && (
                <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-300">
                  You have used all {aiLimit} identifications for this month. Your limit resets on{' '}
                  {aiResetLabel}.
                  {/* AI-assisted: upgrade nudge for premium users who hit their monthly AI limit */}
                  {tier === 'premium' && (
                    <>
                      {' '}
                      Want more?{' '}
                      <Link
                        href="/premium"
                        className="font-medium underline underline-offset-2 hover:text-amber-900 dark:hover:text-amber-200"
                      >
                        Upgrade to Premium Plus
                      </Link>{' '}
                      for 300 checks/month.
                    </>
                  )}
                </p>
              )}
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              AI card identification is a{' '}
              <Link href="/premium" className="text-primary underline-offset-2 hover:underline">
                Premium feature
              </Link>
              . Upgrade your plan to receive monthly identification credits.
            </p>
          )}
        </section>

        {/* ── Security ─────────────────────────────────────────────────── */}
        <section
          aria-labelledby="security-heading"
          className="mt-6 rounded-xl border border-border bg-background p-6"
        >
          <h2 id="security-heading" className="text-lg font-semibold text-foreground">
            Security
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your password and two-factor authentication.
          </p>
          <div className="mt-6 space-y-6">
            {/* Password Settings — only show for password-based users */}
            {hasPassword && (
              <div>
                <h3 className="text-sm font-medium text-foreground">Password</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Change your password to keep your account secure.
                </p>
                <div className="mt-3">
                  <ChangePasswordButton />
                </div>
              </div>
            )}

            {/* OAuth-only users message */}
            {!hasPassword && (
              <div className="rounded-lg border border-border bg-muted/30 p-4">
                <p className="text-sm text-muted-foreground">
                  You are signed in with GitHub. Password management is not available for OAuth
                  accounts.
                </p>
              </div>
            )}

            {/* Two-Factor Authentication */}
            <div>
              <h3 className="text-sm font-medium text-foreground">Two-Factor Authentication</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Add extra security with an authenticator app.
              </p>
              <div className="mt-3">
                <MfaSettings />
              </div>
            </div>
          </div>
        </section>

        {/* ── Collection Summary ───────────────────────────────────────── */}
        <section
          aria-labelledby="collections-heading"
          className="mt-6 rounded-xl border border-border bg-background p-6"
        >
          <h2 id="collections-heading" className="text-lg font-semibold text-foreground">
            Collections
          </h2>
          <div className="mt-4 flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              You have <strong className="text-foreground">{collectionCount}</strong>{' '}
              {collectionCount === 1 ? 'collection' : 'collections'}.
            </p>
            <Link
              href="/dashboard"
              className="text-sm font-medium text-primary underline-offset-2 hover:underline"
            >
              Manage collections →
            </Link>
          </div>
        </section>

        {/* ── Preferences ──────────────────────────────────────────────── */}
        <section
          aria-labelledby="preferences-heading"
          className="mt-6 rounded-xl border border-border bg-background p-6"
        >
          <h2 id="preferences-heading" className="text-lg font-semibold text-foreground">
            Preferences
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Customise how your dashboard looks and behaves.
          </p>
          <div className="mt-6">
            <DashboardViewSetting initialValue={dashboardCollectionView} />
          </div>
          <div className="mt-6 border-t border-border pt-6">
            <ThemeToggleSetting />
          </div>
        </section>

        {/* ── Danger Zone ──────────────────────────────────────────────── */}
        <section
          aria-labelledby="danger-heading"
          className="mt-6 rounded-xl border border-red-300 bg-background p-6 dark:border-red-800"
        >
          <h2 id="danger-heading" className="text-lg font-semibold text-red-700 dark:text-red-400">
            Danger Zone
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Permanently delete your account and all associated data. This action cannot be undone.
          </p>
          <DeleteAccountButton />
        </section>
      </div>
    </div>
  );
}
