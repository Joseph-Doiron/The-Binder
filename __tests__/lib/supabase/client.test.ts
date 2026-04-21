// =============================================================================
// TESTS — lib/supabase/client.ts
// =============================================================================
// Verifies that createClient() calls createBrowserClient with the correct env
// vars and returns its result.
// @supabase/ssr is mocked with vi.fn() — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// AI-assisted: mock @supabase/ssr before importing the module under test so
// vi.mock hoisting ensures the module receives the mock, not the real package.
vi.mock('@supabase/ssr', () => ({
  createBrowserClient: vi.fn(() => ({ _tag: 'mock-browser-client' })),
}));

import { createBrowserClient } from '@supabase/ssr';
import { createClient } from '@/lib/supabase/client';

describe('createClient (browser)', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test-anon-key');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('calls createBrowserClient with NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY', () => {
    createClient();
    expect(createBrowserClient).toHaveBeenCalledOnce();
    expect(createBrowserClient).toHaveBeenCalledWith('https://test.supabase.co', 'test-anon-key');
  });

  it('returns the value produced by createBrowserClient', () => {
    const client = createClient();
    expect(client).toEqual({ _tag: 'mock-browser-client' });
  });
});
