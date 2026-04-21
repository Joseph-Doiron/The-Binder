// =============================================================================
// TESTS — lib/supabase/server.ts
// =============================================================================
// Verifies that createClient() wires up createServerClient with the correct
// env vars and a cookie adapter that delegates to next/headers.
// @supabase/ssr and next/headers are mocked — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// AI-assisted: vi.hoisted() ensures these declarations are available when
// vi.mock() factories run (which are hoisted to the top of the file by Vitest)
const { mockGetAll, mockSet, mockCookieStore, mockCreateServerClient } = vi.hoisted(() => {
  const mockGetAll = vi.fn(() => [{ name: 'sb-token', value: 'abc' }]);
  const mockSet = vi.fn();
  const mockCookieStore = { getAll: mockGetAll, set: mockSet };
  const mockCreateServerClient = vi.fn(() => ({ _tag: 'mock-server-client' }));
  return { mockGetAll, mockSet, mockCookieStore, mockCreateServerClient };
});

// Mock next/headers so cookies() resolves to a fake cookie store
vi.mock('next/headers', () => ({
  cookies: vi.fn(() => Promise.resolve(mockCookieStore)),
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: mockCreateServerClient,
}));

import { createSupabaseClient as createClient } from '@/lib/supabase/server';

// Shape of the third argument passed to createServerClient — the cookie adapter
type CookieAdapter = {
  cookies: {
    getAll(): { name: string; value: string }[];
    setAll(cookies: { name: string; value: string; options: object }[]): void;
  };
};

// Typed helper to retrieve the cookie adapter captured by the mock,
// avoiding unsafe index access on the zero-argument tuple vi.fn() infers.
function getCapturedCookieOptions(): CookieAdapter {
  return (mockCreateServerClient.mock.calls[0] as unknown as [string, string, CookieAdapter])[2];
}

describe('createClient (server)', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test-anon-key');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('calls createServerClient with NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY', async () => {
    await createClient();
    expect(mockCreateServerClient).toHaveBeenCalledOnce();
    const [url, key] = mockCreateServerClient.mock.calls[0] as unknown as [
      string,
      string,
      CookieAdapter,
    ];
    expect(url).toBe('https://test.supabase.co');
    expect(key).toBe('test-anon-key');
  });

  it('returns the value produced by createServerClient', async () => {
    const client = await createClient();
    expect(client).toEqual({ _tag: 'mock-server-client' });
  });

  it('cookie adapter getAll() delegates to the next/headers cookie store', async () => {
    await createClient();
    const cookieOptions = getCapturedCookieOptions();
    const result = cookieOptions.cookies.getAll();
    expect(mockGetAll).toHaveBeenCalledOnce();
    expect(result).toEqual([{ name: 'sb-token', value: 'abc' }]);
  });

  it('cookie adapter setAll() calls cookieStore.set for each cookie', async () => {
    await createClient();
    const cookieOptions = getCapturedCookieOptions();
    cookieOptions.cookies.setAll([
      { name: 'a', value: '1', options: {} },
      { name: 'b', value: '2', options: {} },
    ]);
    expect(mockSet).toHaveBeenCalledTimes(2);
    expect(mockSet).toHaveBeenCalledWith('a', '1', {});
    expect(mockSet).toHaveBeenCalledWith('b', '2', {});
  });

  it('cookie adapter setAll() does not throw if the cookie store rejects (Server Component context)', async () => {
    mockSet.mockImplementation(() => {
      throw new Error('ReadonlyRequestCookiesError');
    });
    await createClient();
    const cookieOptions = getCapturedCookieOptions();
    expect(() =>
      cookieOptions.cookies.setAll([{ name: 'a', value: '1', options: {} }])
    ).not.toThrow();
  });
});
