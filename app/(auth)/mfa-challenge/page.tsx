// =============================================================================
// MFA CHALLENGE PAGE — /mfa-challenge
// =============================================================================
// Shown after a successful password login when the user has an enrolled TOTP
// factor (nextLevel === 'aal2'). The user must enter their 6-digit code to
// reach AAL2 and access the dashboard.
//
// Server-side guards:
//   1. No authenticated user → redirect to /login (also handled by proxy.ts)
//   2. Session is already AAL2 → redirect to /dashboard (idempotency)
// =============================================================================

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createSupabaseClient } from '@/lib/supabase/server';
import MfaChallengeForm from '@/components/auth/MfaChallengeForm';

export const metadata: Metadata = {
  title: 'Two-Factor Authentication',
  description: 'Enter your authenticator code to finish signing in.',
};

export default async function MfaChallengePage() {
  const supabase = await createSupabaseClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  // If the session is already at AAL2 the user has already passed MFA — send
  // them to the dashboard rather than showing the challenge form again.
  const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aalData?.currentLevel === 'aal2') redirect('/dashboard');

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-foreground">Two-Factor Authentication</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account is protected with two-factor authentication.
          </p>
        </div>

        <MfaChallengeForm />
      </div>
    </div>
  );
}
