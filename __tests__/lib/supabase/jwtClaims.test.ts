import { describe, it, expect, vi } from 'vitest';
import {
  getCurrentJwtClaims,
  readSubscriptionTierClaim,
  readUserRoleClaim,
} from '@/lib/supabase/jwtClaims';

describe('lib/supabase/jwtClaims', () => {
  it('reads user_role claim when present', () => {
    expect(readUserRoleClaim({ user_role: 'admin' })).toBe('admin');
    expect(readUserRoleClaim({ user_role: 'user' })).toBe('user');
  });

  it('returns null for invalid user_role values', () => {
    expect(readUserRoleClaim({ user_role: 'owner' })).toBeNull();
    expect(readUserRoleClaim(null)).toBeNull();
  });

  it('reads subscription_tier claim when present', () => {
    expect(readSubscriptionTierClaim({ subscription_tier: 'free' })).toBe('free');
    expect(readSubscriptionTierClaim({ subscription_tier: 'premium' })).toBe('premium');
    expect(readSubscriptionTierClaim({ subscription_tier: 'premium_plus' })).toBe('premium_plus');
  });

  it('returns null for invalid subscription_tier values', () => {
    expect(readSubscriptionTierClaim({ subscription_tier: 'pro' })).toBeNull();
    expect(readSubscriptionTierClaim(undefined)).toBeNull();
  });

  it('returns decoded claims from auth client getClaims()', async () => {
    const mockGetClaims = vi.fn().mockResolvedValue({
      data: { claims: { user_role: 'admin' } },
      error: null,
    });

    const claims = await getCurrentJwtClaims({
      auth: { getClaims: mockGetClaims },
    });

    expect(claims).toEqual({ user_role: 'admin' });
  });

  it('returns null when getClaims returns an error', async () => {
    const claims = await getCurrentJwtClaims({
      auth: {
        getClaims: vi.fn().mockResolvedValue({ data: null, error: { message: 'failed' } }),
      },
    });

    expect(claims).toBeNull();
  });
});
