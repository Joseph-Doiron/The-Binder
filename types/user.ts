// Domain: User types
// User profiles, auth-related types, roles, subscription tiers, theme

/** A user profile record (`User` table — linked to auth.users via auth_user_id). */
export interface UserProfile {
  userId: number;
  /** UUID from auth.users — use this to link Supabase auth to this profile. */
  authUserId: string;
  username: string;
  email: string;
  role: UserRole;
  stripeCustomerId: string | null;
  createdAt: string;
}

export type UserRole = 'user' | 'admin';

/** A subscription record for a user (`Subscription` table). */
export interface Subscription {
  subscriptionId: number;
  userId: number;
  /** null for promo-code subscriptions that were not created via Stripe. */
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  currentPeriodEnd: string | null;
  createdAt: string;
  updatedAt: string;
}

// AI-assisted: defines subscription tiers for freemium feature gating across the app
/** Subscription tier for freemium feature gating. */
export type SubscriptionTier = 'free' | 'premium' | 'premium_plus';

export type SubscriptionStatus = 'active' | 'cancelled' | 'past_due' | 'trialing' | 'incomplete';

/** The user's current UI theme preference. */
export type Theme = 'light' | 'dark';
