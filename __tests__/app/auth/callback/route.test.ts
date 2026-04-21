// =============================================================================
// TESTS — app/auth/callback/route.ts
// =============================================================================
// Verifies the GET /auth/callback handler for both auth flows:
//
//  Email OTP / confirmation flow:
//   - Calls verifyOtp with token_hash + type and redirects to /dashboard
//   - Respects a valid ?next= param on success
//   - Redirects to /login?error=email_confirmation_failed when verifyOtp fails
//
//  OAuth PKCE code exchange flow:
//   - Calls exchangeCodeForSession with the code and redirects to /dashboard
//   - Respects a valid ?next= param on success
//   - Redirects to /login?error=oauth_failed when exchangeCodeForSession fails
//
//  Security — open redirect guard:
//   - Rejects absolute URLs in ?next=
//   - Rejects protocol-relative URLs in ?next=
//
// @lib/supabase/server is mocked — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockVerifyOtp, mockExchangeCode, mockCreateSupabaseClient } = vi.hoisted(() => {
  const mockVerifyOtp = vi.fn();
  const mockExchangeCode = vi.fn();
  const mockCreateSupabaseClient = vi.fn(async () => ({
    auth: { verifyOtp: mockVerifyOtp, exchangeCodeForSession: mockExchangeCode },
  }));
  return { mockVerifyOtp, mockExchangeCode, mockCreateSupabaseClient };
});

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseClient: mockCreateSupabaseClient,
}));

import { GET } from '@/app/auth/callback/route';

function makeRequest(search: string): NextRequest {
  return new NextRequest(`http://localhost/auth/callback${search}`);
}

describe('GET /auth/callback', () => {
  beforeEach(() => {
    mockVerifyOtp.mockResolvedValue({ error: null });
    mockExchangeCode.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // ---------------------------------------------------------------------------
  // Email OTP / confirmation flow
  // ---------------------------------------------------------------------------

  describe('email OTP flow (token_hash + type)', () => {
    it('calls verifyOtp with token_hash and type', async () => {
      const res = await GET(makeRequest('?token_hash=abc123&type=signup'));
      expect(mockVerifyOtp).toHaveBeenCalledWith({ token_hash: 'abc123', type: 'signup' });
      expect(mockExchangeCode).not.toHaveBeenCalled();
      expect(res.status).toBe(307);
    });

    it('redirects to /dashboard by default on success', async () => {
      const res = await GET(makeRequest('?token_hash=abc123&type=signup'));
      expect(new URL(res.headers.get('location')!).pathname).toBe('/dashboard');
    });

    it('redirects to a valid ?next= path on success', async () => {
      const res = await GET(makeRequest('?token_hash=abc123&type=signup&next=/profile'));
      expect(new URL(res.headers.get('location')!).pathname).toBe('/profile');
    });

    it('redirects to /login?error=email_confirmation_failed when verifyOtp fails', async () => {
      mockVerifyOtp.mockResolvedValue({ error: { message: 'Token has expired or is invalid' } });
      const res = await GET(makeRequest('?token_hash=bad&type=signup'));
      const location = new URL(res.headers.get('location')!);
      expect(location.pathname).toBe('/login');
      expect(location.searchParams.get('error')).toBe('email_confirmation_failed');
    });
  });

  // ---------------------------------------------------------------------------
  // OAuth PKCE code exchange flow
  // ---------------------------------------------------------------------------

  describe('OAuth PKCE flow (code)', () => {
    it('calls exchangeCodeForSession with the code', async () => {
      const res = await GET(makeRequest('?code=oauth-code-xyz'));
      expect(mockExchangeCode).toHaveBeenCalledWith('oauth-code-xyz');
      expect(mockVerifyOtp).not.toHaveBeenCalled();
      expect(res.status).toBe(307);
    });

    it('redirects to /dashboard by default on success', async () => {
      const res = await GET(makeRequest('?code=oauth-code-xyz'));
      expect(new URL(res.headers.get('location')!).pathname).toBe('/dashboard');
    });

    it('redirects to a valid ?next= path on success', async () => {
      const res = await GET(makeRequest('?code=oauth-code-xyz&next=/dashboard/collections'));
      expect(new URL(res.headers.get('location')!).pathname).toBe('/dashboard/collections');
    });

    it('redirects to /login?error=oauth_failed when exchangeCodeForSession fails', async () => {
      mockExchangeCode.mockResolvedValue({ error: { message: 'Invalid code' } });
      const res = await GET(makeRequest('?code=bad-code'));
      const location = new URL(res.headers.get('location')!);
      expect(location.pathname).toBe('/login');
      expect(location.searchParams.get('error')).toBe('oauth_failed');
    });
  });

  // ---------------------------------------------------------------------------
  // No recognised params
  // ---------------------------------------------------------------------------

  it('redirects to /login?error=oauth_failed when neither token_hash nor code are present', async () => {
    const res = await GET(makeRequest(''));
    const location = new URL(res.headers.get('location')!);
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('error')).toBe('oauth_failed');
  });

  // ---------------------------------------------------------------------------
  // Open-redirect guard
  // ---------------------------------------------------------------------------

  it('ignores an absolute URL in ?next= and falls back to /dashboard', async () => {
    const res = await GET(makeRequest('?token_hash=abc&type=signup&next=https://evil.com'));
    expect(new URL(res.headers.get('location')!).pathname).toBe('/dashboard');
  });

  it('ignores a protocol-relative URL in ?next= and falls back to /dashboard', async () => {
    const res = await GET(makeRequest('?code=xyz&next=//evil.com'));
    expect(new URL(res.headers.get('location')!).pathname).toBe('/dashboard');
  });
});
