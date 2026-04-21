// =============================================================================
// TESTS — lib/ai/usage.ts
// =============================================================================
// Verifies every exported function:
//   - getAiUsageThisMonth: returns count, returns 0 for no row, throws on error
//   - checkAiUsageAllowed: allowed/denied logic, limit boundary, error propagation
//   - incrementAiUsage: calls rpc with correct args, throws on rpc error
//   - AI_TIER_LIMITS: sanity-check tier ordering
//   - nextResetDate: always returns first day of next month
//
// Supabase client is mocked via vi.fn() — no real network calls.
// =============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getAiUsageThisMonth,
  checkAiUsageAllowed,
  incrementAiUsage,
  AI_TIER_LIMITS,
  nextResetDate,
} from '@/lib/ai/usage';
import type { SupabaseClient } from '@supabase/supabase-js';

// -----------------------------------------------------------------------------
// Mock factory
// Builds a minimal SupabaseClient stub covering the two call patterns used
// in usage.ts: `.from().select().eq().eq().maybeSingle()` and `.rpc()`.
// Each `.eq()` call returns the same inner object so the chain terminates on
// `.maybeSingle()` regardless of how many eq() calls are chained.
// -----------------------------------------------------------------------------
function makeMockSupabase({
  selectData = null as unknown,
  selectError = null as unknown,
  rpcError = null as unknown,
} = {}) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: selectData, error: selectError });
  const innerChain = { eq: vi.fn(), maybeSingle };
  // Each .eq() resolves to the same inner chain so `.eq().eq().maybeSingle()` works
  innerChain.eq.mockReturnValue(innerChain);
  const select = vi.fn().mockReturnValue(innerChain);
  const from = vi.fn().mockReturnValue({ select });
  const rpc = vi.fn().mockResolvedValue({ data: null, error: rpcError });

  return { from, select, rpc, maybeSingle, innerChain } as unknown as SupabaseClient & {
    from: ReturnType<typeof vi.fn>;
    rpc: ReturnType<typeof vi.fn>;
    maybeSingle: ReturnType<typeof vi.fn>;
    innerChain: typeof innerChain;
  };
}

// -----------------------------------------------------------------------------
// getAiUsageThisMonth
// -----------------------------------------------------------------------------
describe('getAiUsageThisMonth()', () => {
  it('returns the count when a row exists for the current month', async () => {
    const supabase = makeMockSupabase({ selectData: { count: 7 } });
    expect(await getAiUsageThisMonth(supabase, 42)).toBe(7);
  });

  it('returns 0 when no row exists yet (maybeSingle data is null)', async () => {
    const supabase = makeMockSupabase({ selectData: null });
    expect(await getAiUsageThisMonth(supabase, 42)).toBe(0);
  });

  it('queries the AiUsage table with the correct user_id and month', async () => {
    const supabase = makeMockSupabase({ selectData: { count: 3 } });
    await getAiUsageThisMonth(supabase, 99);

    expect(supabase.from).toHaveBeenCalledWith('AiUsage');
    // Both .eq() calls should have been made
    const { innerChain } = supabase as ReturnType<typeof makeMockSupabase>;
    expect(innerChain.eq).toHaveBeenCalledWith('user_id', 99);
    expect(innerChain.eq).toHaveBeenCalledWith('month', expect.stringMatching(/^\d{4}-\d{2}-01$/));
  });

  it('throws when Supabase returns an error', async () => {
    const supabase = makeMockSupabase({
      selectData: null,
      selectError: { message: 'connection refused', code: '08006' },
    });
    await expect(getAiUsageThisMonth(supabase, 42)).rejects.toThrow('Failed to read AI usage');
  });
});

// -----------------------------------------------------------------------------
// checkAiUsageAllowed
// -----------------------------------------------------------------------------
describe('checkAiUsageAllowed()', () => {
  it('returns allowed=true and correct used/limit when used < limit', async () => {
    const supabase = makeMockSupabase({ selectData: { count: 5 } });
    const result = await checkAiUsageAllowed(supabase, 42, 'premium');
    expect(result).toEqual({ allowed: true, used: 5, limit: AI_TIER_LIMITS.premium });
  });

  it('returns allowed=false when used equals the limit', async () => {
    const supabase = makeMockSupabase({ selectData: { count: AI_TIER_LIMITS.premium } });
    const result = await checkAiUsageAllowed(supabase, 42, 'premium');
    expect(result.allowed).toBe(false);
    expect(result.used).toBe(AI_TIER_LIMITS.premium);
  });

  it('returns allowed=false when used exceeds the limit', async () => {
    const supabase = makeMockSupabase({ selectData: { count: AI_TIER_LIMITS.premium + 50 } });
    const result = await checkAiUsageAllowed(supabase, 42, 'premium');
    expect(result.allowed).toBe(false);
  });

  it('uses the correct limit for premium_plus tier', async () => {
    const supabase = makeMockSupabase({ selectData: { count: 0 } });
    const result = await checkAiUsageAllowed(supabase, 42, 'premium_plus');
    expect(result.limit).toBe(AI_TIER_LIMITS.premium_plus);
    expect(result.allowed).toBe(true);
  });

  it('returns allowed=false for free tier (limit is 0)', async () => {
    const supabase = makeMockSupabase({ selectData: { count: 0 } });
    const result = await checkAiUsageAllowed(supabase, 42, 'free');
    expect(result.allowed).toBe(false);
    expect(result.limit).toBe(0);
  });

  it('propagates errors thrown by getAiUsageThisMonth', async () => {
    const supabase = makeMockSupabase({
      selectError: { message: 'db error', code: '08006' },
    });
    await expect(checkAiUsageAllowed(supabase, 42, 'premium')).rejects.toThrow(
      'Failed to read AI usage'
    );
  });
});

// -----------------------------------------------------------------------------
// incrementAiUsage
// -----------------------------------------------------------------------------
describe('incrementAiUsage()', () => {
  it('calls rpc with the correct function name and a valid month key', async () => {
    const supabase = makeMockSupabase();
    await incrementAiUsage(supabase, 42);

    expect(supabase.rpc).toHaveBeenCalledOnce();
    expect(supabase.rpc).toHaveBeenCalledWith(
      'increment_ai_usage',
      expect.objectContaining({
        p_user_id: 42,
        p_month: expect.stringMatching(/^\d{4}-\d{2}-01$/),
      })
    );
  });

  it('passes the provided user_id to the rpc call', async () => {
    const supabase = makeMockSupabase();
    await incrementAiUsage(supabase, 99);
    expect(supabase.rpc).toHaveBeenCalledWith(
      'increment_ai_usage',
      expect.objectContaining({ p_user_id: 99 })
    );
  });

  it('resolves without error on success', async () => {
    const supabase = makeMockSupabase();
    await expect(incrementAiUsage(supabase, 42)).resolves.toBeUndefined();
  });

  it('throws when the rpc call returns an error', async () => {
    const supabase = makeMockSupabase({
      rpcError: { message: 'function does not exist', code: '42883' },
    });
    await expect(incrementAiUsage(supabase, 42)).rejects.toThrow('Failed to increment AI usage');
  });
});

// -----------------------------------------------------------------------------
// AI_TIER_LIMITS — sanity checks
// -----------------------------------------------------------------------------
describe('AI_TIER_LIMITS', () => {
  it('free tier has a limit of 0', () => {
    expect(AI_TIER_LIMITS.free).toBe(0);
  });

  it('premium tier has a limit greater than 0', () => {
    expect(AI_TIER_LIMITS.premium).toBeGreaterThan(0);
  });

  it('premium_plus has a higher limit than premium', () => {
    expect(AI_TIER_LIMITS.premium_plus).toBeGreaterThan(AI_TIER_LIMITS.premium);
  });
});

// -----------------------------------------------------------------------------
// nextResetDate
// -----------------------------------------------------------------------------
describe('nextResetDate()', () => {
  it('returns a valid ISO string', () => {
    expect(() => new Date(nextResetDate())).not.toThrow();
    expect(isNaN(new Date(nextResetDate()).getTime())).toBe(false);
  });

  it('always returns the first day of a month', () => {
    const date = new Date(nextResetDate());
    expect(date.getUTCDate()).toBe(1);
  });

  it('returns a date that is in the future', () => {
    expect(new Date(nextResetDate()).getTime()).toBeGreaterThan(Date.now());
  });
});
