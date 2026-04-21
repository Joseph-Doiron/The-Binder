// =============================================================================
// SUPABASE MFA UTILITIES (client-side)
// =============================================================================
// Client-side helpers for the Supabase MFA / TOTP flow.
// Import these in 'use client' components only.
// =============================================================================

import { createClient } from '@/lib/supabase/client';

// AI-assisted: encapsulates the challenge → verify TOTP step that is common to
// three flows: post-login MFA challenge, enrollment verification, and MFA disable.
// Returns null on success, or a user-facing error message string on failure.
export async function challengeAndVerifyTotp(
  factorId: string,
  code: string
): Promise<string | null> {
  const supabase = createClient();

  const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId,
  });

  if (challengeError || !challengeData) {
    return challengeError?.message ?? 'Could not start verification. Please try again.';
  }

  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challengeData.id,
    code,
  });

  if (verifyError) {
    return 'Invalid code. Please check your authenticator app and try again.';
  }

  return null;
}
