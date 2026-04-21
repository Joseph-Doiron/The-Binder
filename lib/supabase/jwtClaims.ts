import type { SubscriptionTier, UserRole } from '@/types';

type ClaimsResult = {
  data: { claims: unknown } | null;
  error: unknown;
};

type ClaimsCapableClient = {
  auth: {
    getClaims: () => Promise<ClaimsResult>;
  };
};

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

// AI-assisted: reads subscription_tier directly from a session's access_token JWT
// without making a network call to getClaims(). The session must already be valid
// (e.g. from refreshSession() or after proxy validation).
export function readTierFromAccessToken(
  session: { access_token: string } | null
): SubscriptionTier {
  if (!session?.access_token) return 'free';
  try {
    const payload = JSON.parse(atob(session.access_token.split('.')[1]));
    const tier = payload?.subscription_tier;
    return tier === 'premium' || tier === 'premium_plus' ? tier : 'free';
  } catch {
    return 'free';
  }
}

// AI-assisted: reads all JWT claims from a session's access_token without a network call
export function readClaimsFromAccessToken(
  session: { access_token: string } | null
): Record<string, unknown> | null {
  if (!session?.access_token) return null;
  try {
    return JSON.parse(atob(session.access_token.split('.')[1])) as Record<string, unknown>;
  } catch {
    return null;
  }
}

// AI-assisted: normalizes optional JWT custom claims so auth checks can prefer token data with safe fallback
/**
 * Reads decoded JWT claims from the current session.
 *
 * Returns null when claims are unavailable so callers can use a fallback path.
 */
export async function getCurrentJwtClaims(
  supabase: ClaimsCapableClient
): Promise<Record<string, unknown> | null> {
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data || !isObjectRecord(data.claims)) return null;
  return data.claims;
}

/**
 * Parses the custom `user_role` claim from JWT claims.
 */
export function readUserRoleClaim(claims: unknown): UserRole | null {
  if (!isObjectRecord(claims)) return null;
  const role = claims['user_role'];
  if (role === 'admin' || role === 'user') return role;
  return null;
}

/**
 * Parses the custom `subscription_tier` claim from JWT claims.
 */
export function readSubscriptionTierClaim(claims: unknown): SubscriptionTier | null {
  if (!isObjectRecord(claims)) return null;
  const tier = claims['subscription_tier'];
  if (tier === 'free' || tier === 'premium' || tier === 'premium_plus') return tier;
  return null;
}
