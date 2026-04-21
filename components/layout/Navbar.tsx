// =============================================================================
// NAVBAR SERVER COMPONENT
// =============================================================================
// Reads the Supabase session from cookies server-side so the correct auth state
// is present in the initial HTML — no flash, no skeleton, no client-side fetch.
//
// Interactive behaviour (dropdown, mobile menu, logout, theme toggle) lives in
// NavbarClient.tsx which receives the resolved user and isAdmin as props.
// =============================================================================

import type { User } from '@supabase/supabase-js';
import { createSupabaseClient } from '@/lib/supabase/server';
import { readClaimsFromAccessToken } from '@/lib/supabase/jwtClaims';
import type { SubscriptionTier } from '@/types';
import NavbarClient from './NavbarClient';

export default async function Navbar() {
  let initialUser: User | null = null;
  let initialIsAdmin = false;
  let initialProfilePictureUrl: string | null = null;
  let initialSubscriptionTier: SubscriptionTier | null = null;

  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const supabase = await createSupabaseClient();

      // AI-assisted: refreshSession() replaces the previous getUser() + getSession() pair.
      // It refreshes the JWT, returns the session (for synchronous claim decoding) and the
      // user in one network call — no separate getSession() needed (which is forbidden
      // on the server as it cannot be trusted without getUser() validation).
      const { data: refreshData } = await supabase.auth.refreshSession();
      const user = refreshData?.user ?? null;
      const session = refreshData?.session ?? null;

      if (user) {
        // AI-assisted: AAL check and DB profile query are independent — run in parallel.
        // getAuthenticatorAssuranceLevel() reads the in-memory session state (no network call).
        const [{ data: aalData, error: aalError }, { data: profileData }] = await Promise.all([
          supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
          supabase
            .from('User')
            .select('user_id, role, profile_picture_url')
            .eq('auth_user_id', user.id)
            .maybeSingle(),
        ]);

        const needsMfa =
          aalData?.nextLevel === 'aal2' && aalData.nextLevel !== aalData.currentLevel;

        if (!aalError && !needsMfa) {
          initialUser = user;

          // AI-assisted: read claims from the refreshed JWT directly — zero extra network calls.
          const claims = readClaimsFromAccessToken(session);

          const claimedRole = claims?.['user_role'];
          initialIsAdmin =
            claimedRole === 'admin' || (claimedRole == null && profileData?.role === 'admin');

          // Uploaded profile image in User table has highest priority over OAuth metadata.
          initialProfilePictureUrl =
            profileData?.profile_picture_url ??
            (user.user_metadata?.avatar_url as string | null) ??
            null;

          // AI-assisted: read subscription_tier from JWT claims (set by custom access token hook)
          const claimedTier = claims?.['subscription_tier'];
          initialSubscriptionTier =
            claimedTier === 'premium' || claimedTier === 'premium_plus' ? claimedTier : 'free';
        } // end !needsMfa
      }
    } catch {
      // Supabase unavailable — render unauthenticated navbar
    }
  }

  return (
    <NavbarClient
      initialUser={initialUser}
      initialIsAdmin={initialIsAdmin}
      initialProfilePictureUrl={initialProfilePictureUrl}
      initialSubscriptionTier={initialSubscriptionTier}
    />
  );
}
