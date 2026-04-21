// =============================================================================
// AUTH CALLBACK ROUTE — /auth/callback
// =============================================================================
// Handles two auth flows that Supabase redirects back to this route:
//
//  1. Email confirmation / OTP (email_confirmation, password recovery, etc.)
//     Supabase sends: ?token_hash=...&type=signup|recovery|...&next=...
//     We call verifyOtp to exchange the hash for a session.
//
//  2. OAuth PKCE (e.g. GitHub)
//     Supabase sends: ?code=...&next=...
//     We call exchangeCodeForSession to exchange the code for a session.
//
// On failure we redirect to /login with a descriptive error query param.
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createSupabaseClient } from '@/lib/supabase/server';

// AI-assisted: open-redirect guard — only allow plain relative paths
function safeNext(raw: string): string {
  return raw.startsWith('/') && !raw.startsWith('//') ? raw : '/dashboard';
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const next = safeNext(searchParams.get('next') ?? '');

  // AI-assisted: after any successful auth exchange, if the user has an enrolled
  // TOTP factor that hasn't been satisfied yet (AAL1 session, nextLevel === 'aal2'),
  // they must complete the MFA challenge before accessing the app. Routing them to
  // /mfa-challenge here means they never land on a protected route with an
  // incomplete session, so the proxy session-clearing logic is never triggered.
  async function resolveDestination(
    supabase: Awaited<ReturnType<typeof createSupabaseClient>>,
    fallback: string
  ): Promise<string> {
    const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const needsMfa = aalData?.nextLevel === 'aal2' && aalData?.nextLevel !== aalData?.currentLevel;
    return needsMfa ? '/mfa-challenge' : fallback;
  }

  // ── Email confirmation / OTP flow ──────────────────────────────────────────
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;

  if (tokenHash && type) {
    const supabase = await createSupabaseClient();
    // AI-assisted: verifyOtp exchanges the token_hash from the confirmation
    // email for a live session using the PKCE-compatible token hash flow.
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });

    if (!error) {
      const destination = await resolveDestination(supabase, next);
      return NextResponse.redirect(new URL(destination, origin));
    }

    return NextResponse.redirect(new URL('/login?error=email_confirmation_failed', origin));
  }

  // ── OAuth PKCE code exchange flow ──────────────────────────────────────────
  const code = searchParams.get('code');

  if (code) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const destination = await resolveDestination(supabase, next);
      return NextResponse.redirect(new URL(destination, origin));
    }
  }

  // Something went wrong — send the user back to login with a descriptive error
  return NextResponse.redirect(new URL('/login?error=oauth_failed', origin));
}
