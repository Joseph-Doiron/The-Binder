type AuthUserResult = {
  data: { user: { id: string } | null };
  error: unknown;
};

type ClaimsResult = {
  data: { claims: unknown } | null;
  error: unknown;
};

type UserIdLookupResult = {
  data: { user_id: number } | null;
  error: unknown;
};

type UserIdLookupPromise = PromiseLike<UserIdLookupResult>;

type MfaAssuranceResult = {
  data: {
    currentLevel: string | null;
    nextLevel: string | null;
  } | null;
  error: unknown;
};

type AuthCapableClient = {
  auth: {
    getUser: () => Promise<AuthUserResult>;
    getClaims?: () => Promise<ClaimsResult>;
    mfa?: {
      getAuthenticatorAssuranceLevel: () => Promise<MfaAssuranceResult>;
    };
  };
  from: (table: string) => unknown;
};

type UserIdLookupChain = {
  select: (columns: string) => {
    eq: (
      column: string,
      value: string
    ) => {
      single: () => UserIdLookupPromise;
    };
  };
};

type SubscriptionLookupResult = {
  data: { tier: string | null } | null;
  error: { code?: string } | null;
};

type SubscriptionLookupPromise = PromiseLike<SubscriptionLookupResult>;

type SubscriptionLookupChain = {
  select: (columns: string) => {
    eq: (
      column: string,
      value: number
    ) => {
      maybeSingle: () => SubscriptionLookupPromise;
    };
  };
};

function asClaimRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null) return null;
  return value as Record<string, unknown>;
}

// AI-assisted: consolidates common auth.user -> public.User lookup into one helper for route handlers
export async function getAuthenticatedUserId(supabase: AuthCapableClient): Promise<number | null> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  // AI-assisted: reject AAL1 sessions for users who have a TOTP factor enrolled
  // but haven't completed the MFA challenge yet. Without this check, a valid
  // AAL1 JWT (password done, TOTP skipped) could access every API route directly,
  // bypassing the MFA enforcement that only runs for page routes in proxy.ts.
  // Fails closed: if the AAL call errors, deny access rather than allow through.
  if (supabase.auth.mfa) {
    const { data: aalData, error: aalError } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const needsMfa = aalData?.nextLevel === 'aal2' && aalData.nextLevel !== aalData.currentLevel;
    if (aalError || needsMfa) return null;
  }

  // Safe cast: route handlers always pass the server Supabase client, and this
  // helper only uses the minimal from -> select -> eq -> single chain below.
  const userTable = supabase.from('User') as UserIdLookupChain;

  const { data: profile, error: profileError } = await userTable
    .select('user_id')
    .eq('auth_user_id', user.id)
    .single();

  if (profileError || !profile) return null;

  return profile.user_id;
}

// AI-assisted: reads subscription tier from JWT claims set by the custom access token hook.
// Accepts the session returned by refreshSession() and decodes the claim synchronously —
// no extra getClaims() network call. Falls back to 'free' for null sessions or missing claims.
export function getAuthenticatedSubscriptionTier(
  session: { access_token: string } | null
): 'free' | 'premium' | 'premium_plus' {
  if (!session) return 'free';
  try {
    const payload = JSON.parse(atob(session.access_token.split('.')[1])) as Record<string, unknown>;
    const tier = payload['subscription_tier'];
    return tier === 'premium' || tier === 'premium_plus' ? tier : 'free';
  } catch {
    return 'free';
  }
}

type PromoExpiryLookupResult = {
  data: { stripe_subscription_id: string | null; current_period_end: string | null } | null;
  error: unknown;
};

type PromoExpiryLookupPromise = PromiseLike<PromoExpiryLookupResult>;

type PromoExpiryLookupChain = {
  select: (columns: string) => {
    eq: (
      column: string,
      value: number
    ) => {
      maybeSingle: () => PromoExpiryLookupPromise;
    };
  };
};

type SubscriptionUpdateChain = {
  update: (values: Record<string, unknown>) => {
    eq: (column: string, value: number) => PromiseLike<{ error: unknown }>;
  };
};

// AI-assisted: detects and expires lapsed promo subscriptions so the DB row reflects
// free-tier status before the next JWT refresh. Returns true if a downgrade was applied.
// Call this at the top of any page that displays subscription status (e.g. /profile).
export async function expirePromoSubscriptionIfNeeded(
  supabase: AuthCapableClient,
  userId: number
): Promise<boolean> {
  // Safe cast: server Supabase client supports the select → eq → maybeSingle chain.
  const subTable = supabase.from('Subscription') as PromoExpiryLookupChain;

  const { data: sub, error } = await subTable
    .select('stripe_subscription_id, current_period_end')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !sub) return false;

  // A promo subscription has no Stripe subscription ID and is still marked active
  const isPromo = sub.stripe_subscription_id === null || sub.stripe_subscription_id === undefined;
  if (!isPromo || !sub.current_period_end) return false;

  const hasExpired = new Date(sub.current_period_end) < new Date();
  if (!hasExpired) return false;

  // Downgrade the row — the next refreshSession() will cause the hook to re-issue
  // the JWT with subscription_tier='free'.
  const updateTable = supabase.from('Subscription') as SubscriptionUpdateChain;
  const { error: updateError } = await updateTable
    .update({
      tier: 'free',
      status: 'cancelled',
      current_period_end: null,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId);

  if (updateError) {
    console.error('[expirePromoSubscriptionIfNeeded] update failed:', updateError);
    return false;
  }

  return true;
}
