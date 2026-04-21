// =============================================================================
// ADMIN HELPER — lib/admin.ts
// =============================================================================
// Server-side utility for verifying the current user is an admin.
// Use requireAdmin() at the top of any Server Component or Route Handler
// that should be restricted to admins only.
//
// Provides a second layer of protection beyond proxy.ts — proxy checks auth
// and JWT claims at the edge; this verifies role with getUser() + claims
// inside the request to guard against proxy bypass.
// =============================================================================

import { redirect } from 'next/navigation';
import { createSupabaseClient } from '@/lib/supabase/server';
import { readClaimsFromAccessToken, readUserRoleClaim } from '@/lib/supabase/jwtClaims';

type AdminProfile = { user_id: number; username: string; email: string; role: 'admin' };

// AI-assisted: shared admin auth context to avoid duplicating auth checks across helpers.
// Returns the supabase client, the auth user, and the resolved DB user_id so callers
// do not need to make a second getUser() or DB lookup.
/**
 * Internal helper — creates a supabase client, refreshes the session, verifies
 * the caller is authenticated and an admin, and resolves their DB user_id.
 * Returns null if any check fails.
 */
async function resolveAdminContext() {
  const supabase = await createSupabaseClient();

  // AI-assisted: refreshSession() replaces the previous getUser() + getClaims() pair.
  // It refreshes the JWT and returns both the session (for synchronous claim decoding)
  // and the user in one network call.
  const { data: refreshData, error: authError } = await supabase.auth.refreshSession();
  const user = refreshData?.user ?? null;
  const session = refreshData?.session ?? null;

  if (authError || !user) return null;

  // AI-assisted: reject AAL1 sessions with a pending MFA challenge — an admin
  // API route must not be accessible with an incomplete login. Mirrors the same
  // guard in getAuthenticatedUserId(). Fails closed: error → return null.
  const { data: aalData, error: aalError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const needsMfa = aalData?.nextLevel === 'aal2' && aalData.nextLevel !== aalData.currentLevel;
  if (aalError || needsMfa) return null;

  // AI-assisted: read role from the refreshed JWT — zero extra network calls.
  const claims = readClaimsFromAccessToken(session);
  const roleFromClaims = readUserRoleClaim(claims);

  // Fetch the DB profile — needed for user_id and as the authoritative role fallback.
  const { data: profile } = await supabase
    .from('User')
    .select('user_id, role')
    .eq('auth_user_id', user.id)
    .single();

  // AI-assisted: fallback for older sessions where custom claims are not yet
  // refreshed; this prevents incorrectly blocking legitimate admins.
  const isAdmin = roleFromClaims === 'admin' || profile?.role === 'admin';
  if (!isAdmin) return null;

  // user_id is returned so callers don't need a second DB lookup or getUser() call.
  const userId: number | null = profile?.user_id ?? null;

  return { supabase, user, userId };
}

/**
 * Returns the admin profile for the current user, or null if they are not
 * authenticated or do not have the 'admin' role.
 *
 * Use this in API route handlers where you want to return a JSON error instead
 * of redirecting.
 */
export async function getAdminProfile(): Promise<AdminProfile | null> {
  const context = await resolveAdminContext();
  if (!context) return null;

  const { supabase, user } = context;

  const { data: profile } = await supabase
    .from('User')
    .select('user_id, username, email, role')
    .eq('auth_user_id', user.id)
    .single();

  if (!profile || profile.role !== 'admin') return null;

  return profile as AdminProfile;
}

/**
 * Returns true when the signed-in user is an admin.
 *
 * Reads `user_role` from JWT claims set by the custom access token hook.
 */
export async function isCurrentUserAdmin(): Promise<boolean> {
  return (await resolveAdminContext()) !== null;
}

/**
 * Returns the numeric User.user_id for the signed-in admin user.
 * AI-assisted: re-uses resolveAdminContext() to avoid a second getUser() network call.
 * Returns null if the user is not authenticated or not an admin.
 */
export async function getCurrentUserDatabaseId(): Promise<number | null> {
  const context = await resolveAdminContext();
  return context?.userId ?? null;
}

/**
 * Verifies the current user is an admin, redirecting to /dashboard otherwise.
 * Proxy already handles the unauthenticated → /login redirect before this runs.
 *
 * Use this at the top of Server Component pages that require admin access.
 */
export async function requireAdmin(): Promise<void> {
  const isAdmin = await isCurrentUserAdmin();
  if (!isAdmin) redirect('/dashboard');
}

/**
 * Verifies the current user is an admin (or redirects) and returns their
 * numeric DB user_id in a single auth round-trip.
 * AI-assisted: replaces the previous requireAdmin() + getCurrentUserDatabaseId()
 * pattern which called resolveAdminContext() twice (two separate network calls).
 */
export async function requireAdminAndGetUserId(): Promise<number | null> {
  const context = await resolveAdminContext();
  if (!context) redirect('/dashboard');
  return context.userId;
}
