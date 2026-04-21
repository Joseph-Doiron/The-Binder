// =============================================================================
// TESTS — proxy.ts
// =============================================================================
// Verifies session-refresh proxy route protection logic:
//   - Early return when Supabase env vars are missing
//   - Authenticated users on /login or /signup are redirected to /dashboard
//   - Unauthenticated users on /dashboard, /admin, /profile are redirected to /login
//   - Authenticated users on protected pages pass through
//   - Unauthenticated users on auth pages pass through
//   - Stale/invalid refresh token: sb- cookies are cleared; protected routes
//     redirect to /login; public routes pass through
// @supabase/ssr is mocked with vi.fn() — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

// AI-assisted: vi.hoisted() ensures these declarations are available when
// vi.mock() factories run (which are hoisted to the top of the file by Vitest)
const { mockGetUser, mockGetClaims, mockCreateServerClient } = vi.hoisted(() => {
  const mockGetUser = vi.fn();
  const mockGetClaims = vi.fn();
  const mockCreateServerClient = vi.fn(() => ({
    auth: { getUser: mockGetUser, getClaims: mockGetClaims },
  }));
  return { mockGetUser, mockGetClaims, mockCreateServerClient };
});

// Mock @supabase/ssr before importing proxy to intercept createServerClient
// calls without making real network requests
vi.mock('@supabase/ssr', () => ({
  createServerClient: mockCreateServerClient,
}));

import { proxy } from '@/proxy';

function makeRequest(path: string): NextRequest {
  return new NextRequest(`http://localhost${path}`);
}

/** Creates a request that includes stale Supabase auth cookies. */
function makeRequestWithStaleCookies(path: string): NextRequest {
  return new NextRequest(`http://localhost${path}`, {
    headers: {
      cookie: 'sb-access-token=stale-access; sb-refresh-token=stale-refresh',
    },
  });
}

/** An AuthApiError-like object returned when the refresh token is invalid. */
const STALE_TOKEN_ERROR = {
  message: 'Invalid Refresh Token: Refresh Token Not Found',
  status: 400,
};

describe('proxy', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test-anon-key');
    mockGetUser.mockResolvedValue({ data: { user: null } });
    mockGetClaims.mockResolvedValue({ data: { claims: {} }, error: null });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  // ---------------------------------------------------------------------------
  // Env var guard
  // ---------------------------------------------------------------------------

  describe('when Supabase env vars are missing', () => {
    it('passes through without creating a Supabase client when URL is absent', async () => {
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
      const res = await proxy(makeRequest('/dashboard'));
      expect(mockCreateServerClient).not.toHaveBeenCalled();
      // NextResponse.next() does not set a Location header
      expect(res.headers.get('location')).toBeNull();
    });

    it('passes through without creating a Supabase client when anon key is absent', async () => {
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');
      const res = await proxy(makeRequest('/dashboard'));
      expect(mockCreateServerClient).not.toHaveBeenCalled();
      expect(res.headers.get('location')).toBeNull();
    });
  });

  // ---------------------------------------------------------------------------
  // Auth pages — already authenticated
  // ---------------------------------------------------------------------------

  describe('auth pages (/login, /signup)', () => {
    beforeEach(() => {
      mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    });

    it('redirects authenticated user from /login to /dashboard', async () => {
      const res = await proxy(makeRequest('/login'));
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('http://localhost/dashboard');
    });

    it('redirects authenticated user from /signup to /dashboard', async () => {
      const res = await proxy(makeRequest('/signup'));
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('http://localhost/dashboard');
    });

    it('lets unauthenticated user access /login', async () => {
      mockGetUser.mockResolvedValue({ data: { user: null } });
      const res = await proxy(makeRequest('/login'));
      expect(res.headers.get('location')).toBeNull();
    });

    it('lets unauthenticated user access /signup', async () => {
      mockGetUser.mockResolvedValue({ data: { user: null } });
      const res = await proxy(makeRequest('/signup'));
      expect(res.headers.get('location')).toBeNull();
    });
  });

  // ---------------------------------------------------------------------------
  // Protected pages — unauthenticated
  // ---------------------------------------------------------------------------

  describe('protected pages — unauthenticated user', () => {
    it('redirects /dashboard to /login', async () => {
      const res = await proxy(makeRequest('/dashboard'));
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('http://localhost/login');
    });

    it('redirects /dashboard/collections to /login', async () => {
      const res = await proxy(makeRequest('/dashboard/collections'));
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('http://localhost/login');
    });

    it('redirects /admin to /login', async () => {
      const res = await proxy(makeRequest('/admin'));
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('http://localhost/login');
    });

    it('redirects /admin/dashboard to /login', async () => {
      const res = await proxy(makeRequest('/admin/dashboard'));
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('http://localhost/login');
    });

    it('redirects /profile to /login', async () => {
      const res = await proxy(makeRequest('/profile'));
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('http://localhost/login');
    });
  });

  // ---------------------------------------------------------------------------
  // Protected pages — authenticated
  // ---------------------------------------------------------------------------

  describe('protected pages — authenticated user', () => {
    beforeEach(() => {
      mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockGetClaims.mockResolvedValue({
        data: { claims: { user_role: 'admin', subscription_tier: 'premium' } },
        error: null,
      });
    });

    it('passes through /dashboard for an authenticated user', async () => {
      const res = await proxy(makeRequest('/dashboard'));
      expect(res.headers.get('location')).toBeNull();
    });

    it('passes through /admin for an authenticated user', async () => {
      const res = await proxy(makeRequest('/admin'));
      expect(res.headers.get('location')).toBeNull();
    });

    it('passes through /profile for an authenticated user', async () => {
      const res = await proxy(makeRequest('/profile'));
      expect(res.headers.get('location')).toBeNull();
    });

    it('redirects non-admin users away from /admin using JWT claims', async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: 'user-1', app_metadata: { user_role: 'user' } } },
      });
      mockGetClaims.mockResolvedValue({
        data: { claims: { user_role: 'user', subscription_tier: 'premium' } },
        error: null,
      });
      const res = await proxy(makeRequest('/admin'));
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('http://localhost/dashboard');
    });

    it('allows /admin through when user_role claim is temporarily missing', async () => {
      mockGetClaims.mockResolvedValue({
        data: { claims: { subscription_tier: 'premium' } },
        error: null,
      });
      const res = await proxy(makeRequest('/admin'));
      expect(res.status).toBe(200);
      expect(res.headers.get('location')).toBeNull();
    });

    it('returns 403 for free-tier user on /api/gleamvision route', async () => {
      mockGetClaims.mockResolvedValue({
        data: { claims: { user_role: 'admin', subscription_tier: 'free' } },
        error: null,
      });
      const res = await proxy(makeRequest('/api/gleamvision/identify'));
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error).toBe('Forbidden');
    });

    it('allows premium-tier user through /api/gleamvision route', async () => {
      const res = await proxy(makeRequest('/api/gleamvision/identify'));
      expect(res.headers.get('location')).toBeNull();
      expect(res.status).toBe(200);
    });
  });

  // ---------------------------------------------------------------------------
  // Stale / invalid refresh token
  // ---------------------------------------------------------------------------

  describe('stale or invalid refresh token (authError returned by getUser)', () => {
    beforeEach(() => {
      mockGetUser.mockResolvedValue({
        data: { user: null },
        error: STALE_TOKEN_ERROR,
      });
    });

    it('redirects to /login on a protected route when stale cookies are present', async () => {
      const res = await proxy(makeRequestWithStaleCookies('/dashboard'));
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('http://localhost/login');
    });

    it('redirects to /login on a protected route even without stale cookies', async () => {
      const res = await proxy(makeRequest('/dashboard'));
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('http://localhost/login');
    });

    it('clears sb- cookies when redirecting from a protected route', async () => {
      const res = await proxy(makeRequestWithStaleCookies('/dashboard'));
      // The Set-Cookie header should instruct the browser to delete the stale cookies
      const setCookie = res.headers.get('set-cookie') ?? '';
      expect(setCookie).toMatch(/sb-access-token/);
      expect(setCookie).toMatch(/sb-refresh-token/);
    });

    it('passes through on a public route when stale cookies are present', async () => {
      const res = await proxy(makeRequestWithStaleCookies('/login'));
      expect(res.headers.get('location')).toBeNull();
    });

    it('clears sb- cookies on a public route too', async () => {
      const res = await proxy(makeRequestWithStaleCookies('/login'));
      const setCookie = res.headers.get('set-cookie') ?? '';
      expect(setCookie).toMatch(/sb-access-token/);
    });

    it('passes through cleanly on a public route without stale cookies', async () => {
      const res = await proxy(makeRequest('/login'));
      expect(res.headers.get('location')).toBeNull();
    });
  });
});
