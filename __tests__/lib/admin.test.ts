import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockGetUser,
  mockCreateSupabaseClient,
  mockGetCurrentJwtClaims,
  mockReadUserRoleClaim,
  mockSingle,
  mockEq,
  mockSelect,
  mockFrom,
} = vi.hoisted(() => {
  const mockGetUser = vi.fn();
  const mockSingle = vi.fn();
  const mockEq = vi.fn(() => ({ single: mockSingle }));
  const mockSelect = vi.fn(() => ({ eq: mockEq }));
  const mockFrom = vi.fn(() => ({ select: mockSelect }));
  const mockCreateSupabaseClient = vi.fn(() => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  }));
  const mockGetCurrentJwtClaims = vi.fn();
  const mockReadUserRoleClaim = vi.fn();

  return {
    mockGetUser,
    mockCreateSupabaseClient,
    mockGetCurrentJwtClaims,
    mockReadUserRoleClaim,
    mockSingle,
    mockEq,
    mockSelect,
    mockFrom,
  };
});

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseClient: mockCreateSupabaseClient,
}));

vi.mock('@/lib/supabase/jwtClaims', () => ({
  getCurrentJwtClaims: mockGetCurrentJwtClaims,
  readUserRoleClaim: mockReadUserRoleClaim,
}));

import { isCurrentUserAdmin } from '@/lib/admin';

describe('isCurrentUserAdmin', () => {
  beforeEach(() => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'auth-user-1' } }, error: null });
    mockGetCurrentJwtClaims.mockResolvedValue({ user_role: 'admin' });
    mockReadUserRoleClaim.mockReturnValue('admin');
    mockSingle.mockResolvedValue({ data: { role: 'user' } });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('returns true immediately when the JWT claim is admin', async () => {
    const result = await isCurrentUserAdmin();

    expect(result).toBe(true);
  });

  it('returns false when the JWT claim is user', async () => {
    mockReadUserRoleClaim.mockReturnValue('user');
    mockSingle.mockResolvedValue({ data: { role: 'user' } });

    const result = await isCurrentUserAdmin();

    expect(result).toBe(false);
  });

  it('returns true when the JWT claim is user but DB fallback role is admin', async () => {
    mockReadUserRoleClaim.mockReturnValue('user');
    mockSingle.mockResolvedValue({ data: { role: 'admin' } });

    const result = await isCurrentUserAdmin();

    expect(result).toBe(true);
  });

  it('returns false when the JWT claim is missing', async () => {
    mockReadUserRoleClaim.mockReturnValue(null);
    mockSingle.mockResolvedValue({ data: null });

    const result = await isCurrentUserAdmin();

    expect(result).toBe(false);
  });

  it('returns true when the JWT claim is missing but DB fallback role is admin', async () => {
    mockReadUserRoleClaim.mockReturnValue(null);
    mockSingle.mockResolvedValue({ data: { role: 'admin' } });

    const result = await isCurrentUserAdmin();

    expect(result).toBe(true);
  });

  it('returns false when there is no authenticated user', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const result = await isCurrentUserAdmin();

    expect(result).toBe(false);
  });
});
