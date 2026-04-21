// =============================================================================
// TESTS — app/api/health/route.ts
// =============================================================================
// Verifies the GET /api/health handler returns the correct response shape and
// Supabase status for every connectivity scenario.
// Global fetch is mocked with vi.stubGlobal — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GET } from '@/app/api/health/route';

// AI-assisted: stub global fetch so health checks never make real HTTP requests
const mockFetch = vi.fn();

describe('GET /api/health', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test-anon-key');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  // ---------------------------------------------------------------------------
  // Response shape
  // ---------------------------------------------------------------------------

  it('response body includes data.timestamp, data.environment, data.status, data.supabase', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 200 });
    const body = await (await GET()).json();
    expect(body.data).toMatchObject({
      timestamp: expect.any(String),
      environment: expect.any(String),
      status: expect.any(String),
      supabase: expect.any(String),
    });
  });

  // ---------------------------------------------------------------------------
  // Supabase not_configured — env vars absent
  // ---------------------------------------------------------------------------

  it('reports supabase: not_configured and status: degraded when NEXT_PUBLIC_SUPABASE_URL is missing', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    const body = await (await GET()).json();
    expect(body.data.supabase).toBe('not_configured');
    expect(body.data.status).toBe('degraded');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('reports supabase: not_configured and status: degraded when NEXT_PUBLIC_SUPABASE_ANON_KEY is missing', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');
    const body = await (await GET()).json();
    expect(body.data.supabase).toBe('not_configured');
    expect(body.data.status).toBe('degraded');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  // ---------------------------------------------------------------------------
  // Supabase connected
  // ---------------------------------------------------------------------------

  it('reports supabase: connected and status: ok when fetch returns 200', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 200 });
    const body = await (await GET()).json();
    expect(body.data.supabase).toBe('connected');
    expect(body.data.status).toBe('ok');
  });

  it('hits the PostgREST root endpoint with the correct headers', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 200 });
    await GET();
    expect(mockFetch).toHaveBeenCalledWith(
      'https://test.supabase.co/rest/v1/',
      expect.objectContaining({
        headers: {
          apikey: 'test-anon-key',
          Authorization: 'Bearer test-anon-key',
        },
      })
    );
  });

  it('strips a trailing slash from the Supabase URL before building the fetch target', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test.supabase.co/');
    mockFetch.mockResolvedValue({ ok: true, status: 200 });
    await GET();
    const calledUrl = mockFetch.mock.calls[0][0];
    expect(calledUrl).toBe('https://test.supabase.co/rest/v1/');
  });

  // ---------------------------------------------------------------------------
  // Supabase invalid_key
  // ---------------------------------------------------------------------------

  it('reports supabase: invalid_key and status: degraded when fetch returns 401', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 401 });
    const body = await (await GET()).json();
    expect(body.data.supabase).toBe('invalid_key');
    expect(body.data.status).toBe('degraded');
  });

  // ---------------------------------------------------------------------------
  // Supabase unreachable
  // ---------------------------------------------------------------------------

  it('reports supabase: unreachable and status: degraded when fetch returns a non-200/non-401 status', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 503 });
    const body = await (await GET()).json();
    expect(body.data.supabase).toBe('unreachable');
    expect(body.data.status).toBe('degraded');
  });

  it('reports supabase: unreachable and status: degraded when fetch throws (e.g. network error)', async () => {
    mockFetch.mockRejectedValue(new Error('ECONNREFUSED'));
    const body = await (await GET()).json();
    expect(body.data.supabase).toBe('unreachable');
    expect(body.data.status).toBe('degraded');
  });

  it('reports supabase: unreachable and status: degraded when fetch times out (AbortError)', async () => {
    mockFetch.mockRejectedValue(new DOMException('The operation was aborted', 'AbortError'));
    const body = await (await GET()).json();
    expect(body.data.supabase).toBe('unreachable');
    expect(body.data.status).toBe('degraded');
  });

  // ---------------------------------------------------------------------------
  // Outer catch — unexpected error
  // ---------------------------------------------------------------------------

  it('returns HTTP 500 with a structured ApiError when an unexpected error is thrown', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 200 });

    // AI-assisted: toISOString() is called outside of the inner fetch try/catch,
    // so making it throw is the simplest way to reach the outer catch block.
    vi.spyOn(Date.prototype, 'toISOString').mockImplementationOnce(() => {
      throw new Error('Unexpected serialisation failure');
    });

    const res = await GET();
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toMatchObject({
      error: 'Internal Server Error',
      message: 'Health check failed',
      statusCode: 500,
    });
  });
});
