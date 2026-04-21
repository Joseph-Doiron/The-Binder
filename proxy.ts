// =============================================================================
// PROXY (proxy.ts)
// =============================================================================
// Runs on every request matching the configured matcher pattern.
// Responsibilities:
//   1. Refresh the Supabase auth session so it stays alive across navigations.
//   2. Protect route groups:
//      - (auth) pages  → redirect to /dashboard if already logged in
//      - (dashboard)   → redirect to /login if not authenticated
//      - (admin)       → redirect to /login if not authenticated
//      - (admin)       → redirect non-admin users to /dashboard via JWT claims
//      - premium APIs  → return 403 for free-tier users via JWT claims
//   3. MFA enforcement:
//      - AAL1 users with a verified TOTP factor who navigate away from
//        /mfa-challenge have their session cookies cleared immediately.
//        They must complete the full login flow again from /login.
//
// IMPORTANT: Authorization checks here must remain JWT-only. Do not add database
// queries to proxy.ts.
// =============================================================================

import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

function asClaimRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null) return null;
  return value as Record<string, unknown>;
}

function readStringClaim(claims: Record<string, unknown> | null, key: string): string | null {
  if (!claims) return null;
  const value = claims[key];
  return typeof value === 'string' ? value : null;
}

// Prevents CDN or shared caches from storing authenticated responses.
// Applied to every response this proxy emits (except the unconfigured passthrough).
function withNoStore(res: NextResponse): NextResponse {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

// AI-assisted: Supabase session refresh middleware pattern for Next.js App Router
export async function proxy(request: NextRequest) {
  // Guard: if Supabase env vars are missing the app is not yet configured.
  // Early-return so all requests pass through rather than throwing, which keeps
  // the app bootable and allows /api/health to report 'not_configured'.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({
    request,
  });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        // First, write the new cookies onto the outgoing request so any Server
        // Component rendered during this request can read the refreshed session.
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));

        // Re-create the response so it carries the updated request headers.
        response = NextResponse.next({ request });

        // Then write the cookies onto the response so the browser persists them.
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // Calling getUser() refreshes the session if it has expired.
  // Using getUser() (not getSession()) is required for secure server-side auth.
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const claims = claimsError ? null : asClaimRecord(claimsData?.claims);
  const claimUserRole = readStringClaim(claims, 'user_role');
  const subscriptionTier = readStringClaim(claims, 'subscription_tier');

  // AI-assisted: getAuthenticatorAssuranceLevel() reads the in-memory session
  // (populated by the getUser() call above) — no extra network request.
  // needsMfaChallenge is true when the user has a verified TOTP factor but the
  // current session is still at AAL1 (i.e. they have not yet completed the
  // challenge after this login). Follows the official Supabase pattern:
  //   nextLevel === 'aal2' && nextLevel !== currentLevel
  const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const needsMfaChallenge =
    user != null && aalData?.nextLevel === 'aal2' && aalData?.nextLevel !== aalData?.currentLevel;

  const { pathname } = request.nextUrl;

  // --- Stale / invalid refresh token ---
  // When the browser holds cookies from a session that has since been
  // invalidated (e.g. signed out on another device, token rotation), every
  // request triggers an AuthApiError in the console. Clear the stale Supabase
  // cookies so the noise stops and the user starts fresh.
  if (authError) {
    const staleAuthCookies = request.cookies.getAll().filter(({ name }) => name.startsWith('sb-'));

    const isProtected =
      pathname.startsWith('/dashboard') ||
      pathname.startsWith('/admin') ||
      pathname.startsWith('/profile') ||
      pathname.startsWith('/api/gleamvision');

    if (staleAuthCookies.length > 0) {
      const target = isProtected
        ? NextResponse.redirect(new URL('/login', request.url))
        : NextResponse.next({ request });
      staleAuthCookies.forEach(({ name }) => target.cookies.delete(name));
      return withNoStore(target);
    }

    if (isProtected) {
      return withNoStore(NextResponse.redirect(new URL('/login', request.url)));
    }

    return withNoStore(response);
  }

  // --- MFA interception: block access to all routes while MFA challenge is pending ---
  // AI-assisted: an AAL1 session with a pending MFA challenge is not a valid logged-in
  // state. Routes other than /mfa-challenge must not be accessible until the user
  // completes their TOTP challenge.
  //
  // Behaviour by destination:
  //   - Auth / password-reset pages: clear cookies so the user can start a fresh login.
  //   - Everything else (back button, new tab, link click, etc.): redirect back to
  //     /mfa-challenge WITHOUT clearing cookies. The session stays intact so the user
  //     can complete MFA without having to re-enter their password. Cookie clearing
  //     only happens when the user explicitly navigates to an auth page.
  if (needsMfaChallenge && !pathname.startsWith('/mfa-challenge')) {
    const isAuthOrReset =
      pathname.startsWith('/login') ||
      pathname.startsWith('/signup') ||
      pathname.startsWith('/forgot-password') ||
      pathname.startsWith('/reset-password');

    if (isAuthOrReset) {
      // User is intentionally starting over — clear session cookies and allow through.
      const sessionCookies = request.cookies.getAll().filter(({ name }) => name.startsWith('sb-'));
      const target = NextResponse.next({ request });
      sessionCookies.forEach(({ name }) => target.cookies.delete(name));
      return withNoStore(target);
    }

    // All other routes: bounce back to the challenge page; cookies preserved.
    return withNoStore(NextResponse.redirect(new URL('/mfa-challenge', request.url)));
  }

  // --- Auth pages: redirect already-authenticated (AAL2) users away ---
  const isAuthPage =
    pathname.startsWith('/login') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/reset-password');
  if (isAuthPage && user) {
    return withNoStore(NextResponse.redirect(new URL('/dashboard', request.url)));
  }

  // --- MFA challenge page: require an active session ---
  if (pathname.startsWith('/mfa-challenge') && !user) {
    return withNoStore(NextResponse.redirect(new URL('/login', request.url)));
  }

  // --- Dashboard pages: require authentication ---
  if (pathname.startsWith('/dashboard') && !user) {
    return withNoStore(NextResponse.redirect(new URL('/login', request.url)));
  }

  // --- Cards pages: require authentication ---
  if (pathname.startsWith('/cards') && !user) {
    return withNoStore(NextResponse.redirect(new URL('/login', request.url)));
  }

  // --- Admin pages: require authentication and admin role ---
  if (pathname.startsWith('/admin') && !user) {
    return withNoStore(NextResponse.redirect(new URL('/login', request.url)));
  }
  // AI-assisted: fail-closed check — only pass if claim is explicitly 'admin'.
  // null or any other value redirects. app_metadata must not be used here.
  if (pathname.startsWith('/admin') && claimUserRole !== 'admin') {
    return withNoStore(NextResponse.redirect(new URL('/dashboard', request.url)));
  }

  // --- Profile pages: require authentication ---
  if (pathname.startsWith('/profile') && !user) {
    return withNoStore(NextResponse.redirect(new URL('/login', request.url)));
  }

  // --- Premium success page: require authentication ---
  // Prevents unauthenticated visitors from seeing the "Welcome to Premium!" UI.
  if (pathname.startsWith('/premium/success') && !user) {
    return withNoStore(NextResponse.redirect(new URL('/login', request.url)));
  }

  // --- Premium API routes: require auth and non-free subscription tier ---
  if (pathname.startsWith('/api/gleamvision')) {
    if (!user) {
      return withNoStore(
        NextResponse.json(
          {
            error: 'Unauthorized',
            message: 'You must be signed in.',
            statusCode: 401,
          },
          { status: 401 }
        )
      );
    }

    if (subscriptionTier !== 'premium' && subscriptionTier !== 'premium_plus') {
      return withNoStore(
        NextResponse.json(
          {
            error: 'Forbidden',
            message: 'AI card identification is a Premium feature. Upgrade to access it.',
            statusCode: 403,
          },
          { status: 403 }
        )
      );
    }
  }

  return withNoStore(response);
}

export const config = {
  matcher: [
    /*
     * Only match routes that require auth redirects:
     *   - /login, /signup, /forgot-password, /reset-password  (redirect authenticated users away)
     *   - /dashboard and all sub-paths  (require authentication)
     *   - /cards and all sub-paths      (require authentication)
     *   - /admin and all sub-paths      (require authentication + JWT claim check)
     *   - /profile and all sub-paths    (require authentication)
     *
     * Public pages, /api/*, and static assets are intentionally excluded to
     * avoid the overhead of a supabase.auth.getUser() call on every request.
     */
    '/login',
    '/signup',
    '/forgot-password',
    '/reset-password',
    '/mfa-challenge',
    '/dashboard/:path*',
    '/cards/:path*',
    '/admin/:path*',
    '/profile/:path*',
    '/premium/success',
    '/api/gleamvision/:path*',
  ],
};
