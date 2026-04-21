// =============================================================================
// NAVBAR CLIENT COMPONENT
// =============================================================================
// Handles all interactive navbar behaviour: mobile menu, avatar dropdown,
// theme toggle, logout, and staying in sync with client-side auth events.
//
// Receives initial auth state as props from the Navbar Server Component so the
// correct UI is present in the initial HTML — no flash, no skeleton needed.
// onAuthStateChange keeps state current after client-side sign-in or sign-out.
// =============================================================================

'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import {
  readClaimsFromAccessToken,
  readUserRoleClaim,
  readSubscriptionTierClaim,
} from '@/lib/supabase/jwtClaims';
import type { SubscriptionTier } from '@/types';
import { useTheme } from '@/hooks/useTheme';

// AI-assisted: derives a 1–2 char initials string from an email address
function getInitials(email: string): string {
  const local = email.split('@')[0] ?? '';
  const parts = local.split(/[._-]/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return local.slice(0, 2).toUpperCase();
}

interface NavbarClientProps {
  initialUser: User | null;
  initialIsAdmin: boolean;
  initialProfilePictureUrl: string | null;
  initialSubscriptionTier: SubscriptionTier | null;
}

export default function NavbarClient({
  initialUser,
  initialIsAdmin,
  initialProfilePictureUrl,
  initialSubscriptionTier,
}: NavbarClientProps) {
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [user, setUser] = useState<User | null>(initialUser);
  const [isAdmin, setIsAdmin] = useState(initialIsAdmin);
  const [profilePictureUrl, setProfilePictureUrl] = useState<string | null>(
    initialProfilePictureUrl
  );
  const [subscriptionTier, setSubscriptionTier] = useState<SubscriptionTier | null>(
    initialSubscriptionTier
  );
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  // AI-assisted: dark mode toggle with localStorage persistence and system preference fallback
  const { theme } = useTheme();

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        dropdownRef.current &&
        e.target instanceof Node &&
        !dropdownRef.current.contains(e.target)
      ) {
        setDropdownOpen(false);
      }
    }
    if (dropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [dropdownOpen]);

  // AI-assisted: keeps auth state current after client-side sign-in or sign-out.
  // Initial state comes from the server, so no loading phase is needed here.
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      return;
    }

    const supabase = createClient();

    // AI-assisted: INITIAL_SESSION is skipped — the server already provided correct
    // state via props, so handling it would cause a redundant re-render and flash.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;

      const authUser = session?.user ?? null;

      if (!authUser) {
        setUser(null);
        setIsAdmin(false);
        setProfilePictureUrl(null);
        setSubscriptionTier(null);
        return;
      }

      // Keep avatar source consistent: User.profile_picture_url is primary.
      void (async () => {
        try {
          // AI-assisted: check AAL before setting user state — an AAL1 session
          // with a pending TOTP challenge must not show the user as logged in.
          // onAuthStateChange fires on public pages outside the proxy matcher,
          // so the proxy's cookie-clearing hasn't run yet at this point.
          // Fails closed: if the AAL call errors, treat as unauthenticated.
          const { data: aalData, error: aalError } =
            await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
          const needsMfa =
            aalData?.nextLevel === 'aal2' && aalData.nextLevel !== aalData.currentLevel;

          if (aalError || needsMfa) {
            setUser(null);
            setIsAdmin(false);
            setProfilePictureUrl(null);
            setSubscriptionTier(null);
            return;
          }

          setUser(authUser);

          // AI-assisted: profile DB query and JWT claim reading are independent after the
          // AAL check. Run them in parallel to avoid sequential network round-trips.
          // readClaimsFromAccessToken(session) decodes the JWT synchronously — zero extra
          // network call vs the previous supabase.auth.getClaims() approach.
          const [{ data: userProfile }] = await Promise.all([
            supabase
              .from('User')
              .select('user_id, role, profile_picture_url')
              .eq('auth_user_id', authUser.id)
              .maybeSingle(),
          ]);

          // Session is available as the second arg of onAuthStateChange — decode synchronously.
          const claims = readClaimsFromAccessToken(session);
          const claimedRole = readUserRoleClaim(claims);
          // AI-assisted: reads subscription_tier claim; falls back to Subscription table for stale tokens
          const claimedTier = readSubscriptionTierClaim(claims);

          setProfilePictureUrl(
            userProfile?.profile_picture_url ??
              (authUser.user_metadata?.avatar_url as string | null) ??
              null
          );

          if (claimedTier !== null) {
            setSubscriptionTier(claimedTier);
          } else if (userProfile?.user_id) {
            const { data: subData } = await supabase
              .from('Subscription')
              .select('tier')
              .eq('user_id', userProfile.user_id)
              .maybeSingle();
            setSubscriptionTier((subData?.tier as SubscriptionTier | null) ?? 'free');
          } else {
            setSubscriptionTier('free');
          }

          if (claimedRole === 'admin') {
            setIsAdmin(true);
            return;
          }

          if (claimedRole === 'user') {
            setIsAdmin(false);
            return;
          }

          // Fallback for older tokens: use DB role until the next token refresh.
          setIsAdmin(userProfile?.role === 'admin');
        } catch {
          // Last-resort fallback: decode in-memory session token if available.
          if (session?.access_token) {
            try {
              const payload = JSON.parse(atob(session.access_token.split('.')[1])) as Record<
                string,
                unknown
              >;
              setIsAdmin(readUserRoleClaim(payload) === 'admin');
              return;
            } catch {
              // fall through
            }
          }
          setIsAdmin(false);
          setProfilePictureUrl((authUser.user_metadata?.avatar_url as string | null) ?? null);
        }
      })();
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleLogout = async () => {
    setLogoutError(null);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push('/');
    } catch {
      setLogoutError('Could not log out. Please try again.');
    }
  };

  return (
    <nav className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* --- Logo --- */}
          {/* AI-assisted: logged-in users get ?home so they bypass the dashboard redirect */}
          <Link href={user ? '/?home' : '/'} className="flex items-center gap-0.5">
            <Image
              src="/TCGLogo.png"
              alt="The Binder logo"
              width={56}
              height={56}
              className="h-14 w-auto object-contain"
              priority
            />
            The Binder
          </Link>

          {/* --- Desktop Nav + Auth --- */}
          <div className="hidden items-center gap-4 md:flex">
            {/* AI-assisted: search cards always visible; dashboard only for signed-in users */}
            <Link
              href="/cards/search"
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Search Cards
            </Link>
            {/* AI-assisted: hide Premium link for paid subscribers — they see upgrade options in profile dropdown */}
            {(!user || !subscriptionTier || subscriptionTier === 'free') && (
              <Link
                href="/premium"
                className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                Premium
              </Link>
            )}
            {user && (
              <Link
                href="/dashboard"
                className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                Dashboard
              </Link>
            )}
            {user ? (
              // AI-assisted: avatar button with click-outside-closing dropdown
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setDropdownOpen((prev) => !prev)}
                  aria-expanded={dropdownOpen}
                  aria-haspopup="menu"
                  aria-label="Open account menu"
                  className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 border-border bg-muted transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  {profilePictureUrl ? (
                    <Image
                      src={profilePictureUrl}
                      alt="Profile"
                      fill
                      sizes="36px"
                      className="object-cover"
                    />
                  ) : (
                    <span className="text-xs font-semibold text-foreground" aria-hidden="true">
                      {getInitials(user.email ?? '?')}
                    </span>
                  )}
                </button>

                {dropdownOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-52 origin-top-right rounded-xl border border-border bg-background shadow-lg"
                  >
                    {/* User info header */}
                    <div className="border-b border-border px-4 py-3">
                      <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                    </div>

                    <div className="py-1">
                      <Link
                        href="/dashboard"
                        role="menuitem"
                        onClick={() => setDropdownOpen(false)}
                        className="flex items-center gap-2 px-4 py-2 text-sm text-foreground hover:bg-muted"
                      >
                        <svg
                          className="h-4 w-4 text-muted-foreground"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z"
                          />
                        </svg>
                        Dashboard
                      </Link>
                      <Link
                        href="/profile"
                        role="menuitem"
                        onClick={() => setDropdownOpen(false)}
                        className="flex items-center gap-2 px-4 py-2 text-sm text-foreground hover:bg-muted"
                      >
                        <svg
                          className="h-4 w-4 text-muted-foreground"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 010 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 010-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28z"
                          />
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                          />
                        </svg>
                        Account Settings
                      </Link>
                    </div>

                    {/* AI-assisted: upgrade prompt for premium users — reminder to unlock Premium Plus */}
                    {subscriptionTier === 'premium' && (
                      <div className="border-t border-border py-1">
                        <Link
                          href="/premium"
                          role="menuitem"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-amber-600 hover:bg-muted dark:text-amber-400"
                        >
                          <svg
                            className="h-4 w-4"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={1.5}
                            stroke="currentColor"
                            aria-hidden="true"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"
                            />
                          </svg>
                          Upgrade to Premium Plus
                        </Link>
                      </div>
                    )}

                    {isAdmin && (
                      <div className="border-t border-border py-1">
                        <Link
                          href="/admin/dashboard"
                          role="menuitem"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-primary hover:bg-muted"
                        >
                          <svg
                            className="h-4 w-4"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={1.5}
                            stroke="currentColor"
                            aria-hidden="true"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
                            />
                          </svg>
                          Admin Dashboard
                        </Link>
                      </div>
                    )}

                    <div className="border-t border-border py-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setDropdownOpen(false);
                          void handleLogout();
                        }}
                        className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-muted dark:text-red-400"
                      >
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9"
                          />
                        </svg>
                        Log out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>

          {/* --- Mobile Controls (hamburger) --- */}
          <div className="flex items-center gap-1 md:hidden">
            {/* Hamburger / close button */}
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-md p-2 text-muted-foreground hover:text-foreground"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? (
                // X icon
                <svg
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                // Hamburger icon
                <svg
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                  />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* --- Mobile Menu --- */}
        <div
          className={`overflow-hidden transition-all duration-300 ease-in-out md:hidden ${
            mobileMenuOpen ? 'max-h-screen opacity-100' : 'max-h-0 opacity-0'
          }`}
        >
          <div className="border-t border-border pb-4">
            <div className="flex flex-col gap-2 pt-4">
              {/* AI-assisted: show Dashboard link for logged-in users, hide Home for logged-out */}
              {user && (
                <Link
                  href="/dashboard"
                  className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Dashboard
                </Link>
              )}
              <Link
                href="/cards/search"
                className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => setMobileMenuOpen(false)}
              >
                Search Cards {/* AI-assisted: added card search nav link */}
              </Link>
              {/* AI-assisted: hide Premium link for paid subscribers — they see upgrade options in their mobile menu */}
              {(!user || !subscriptionTier || subscriptionTier === 'free') && (
                <Link
                  href="/premium"
                  className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Premium
                </Link>
              )}
              <hr className="my-2 border-border" />
              {user ? (
                <>
                  {/* Avatar + email identity row */}
                  <div className="flex items-center gap-3 px-3 py-2">
                    <div className="relative flex h-8 w-8 flex-shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted">
                      {profilePictureUrl ? (
                        <Image
                          src={profilePictureUrl}
                          alt="Your avatar"
                          fill
                          sizes="32px"
                          className="object-cover"
                        />
                      ) : (
                        <span className="text-xs font-semibold text-foreground" aria-hidden="true">
                          {getInitials(user.email ?? '?')}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-sm text-muted-foreground">{user.email}</p>
                  </div>
                  <Link
                    href="/profile"
                    className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Account Settings
                  </Link>
                  {isAdmin && (
                    <Link
                      href="/admin/dashboard"
                      className="rounded-md px-3 py-2 text-sm font-medium text-primary hover:bg-muted"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      Admin Dashboard
                    </Link>
                  )}
                  {/* AI-assisted: upgrade prompt for premium users in mobile menu */}
                  {subscriptionTier === 'premium' && (
                    <Link
                      href="/premium"
                      className="rounded-md px-3 py-2 text-sm font-medium text-amber-600 hover:bg-muted dark:text-amber-400"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      Upgrade to Premium Plus
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void handleLogout();
                    }}
                    className="rounded-md px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-muted dark:text-red-400"
                  >
                    Log out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Log in
                  </Link>
                  <Link
                    href="/signup"
                    className="mx-3 rounded-lg bg-primary px-4 py-2 text-center text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Sign up
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      {/* Logout error — announced to screen readers */}
      {logoutError && (
        <div
          role="alert"
          aria-live="polite"
          className="border-t border-red-300 bg-red-50 px-4 py-2 text-center text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {logoutError}
        </div>
      )}
    </nav>
  );
}
