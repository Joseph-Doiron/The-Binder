// =============================================================================
// TESTS — app/api/admin/users/[userId]/route.ts
// =============================================================================
// Verifies PATCH /api/admin/users/[userId]:
//   - Returns 403 when the caller is not an admin
//   - Returns 400 when `role` is missing from the body
//   - Returns 400 when `role` is an invalid value
//   - Returns 400 when the userId param is not a valid number
//   - Returns 403 when an admin tries to remove their own admin role
//   - Returns 200 with { userId, role } on a successful update
//   - Returns 500 when the DB update fails
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const {
  mockIsCurrentUserAdmin,
  mockGetCurrentUserDatabaseId,
  mockUpdate,
  mockSignOut,
  mockUpdateUserById,
} = vi.hoisted(() => ({
  mockIsCurrentUserAdmin: vi.fn(),
  mockGetCurrentUserDatabaseId: vi.fn(),
  mockUpdate: vi.fn(),
  mockSignOut: vi.fn().mockResolvedValue({ error: null }),
  mockUpdateUserById: vi.fn().mockResolvedValue({ data: {}, error: null }),
}));

vi.mock('@/lib/admin', () => ({
  isCurrentUserAdmin: mockIsCurrentUserAdmin,
  getCurrentUserDatabaseId: mockGetCurrentUserDatabaseId,
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    auth: {
      admin: {
        signOut: mockSignOut,
        updateUserById: mockUpdateUserById,
      },
    },
    from: () => ({
      update: mockUpdate,
      // select chain for the auth_user_id lookup after a successful role update
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi
            .fn()
            .mockResolvedValue({ data: { auth_user_id: 'test-auth-uuid' }, error: null }),
        })),
      })),
    }),
  })),
}));

import { PATCH } from '@/app/api/admin/users/[userId]/route';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/admin/users/2', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function makeParams(userId: string) {
  return { params: Promise.resolve({ userId }) };
}

function mockUpdateChain(error: unknown = null) {
  mockUpdate.mockReturnValue({ eq: vi.fn().mockResolvedValue({ error }) });
}

describe('PATCH /api/admin/users/[userId]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsCurrentUserAdmin.mockResolvedValue(true);
    mockGetCurrentUserDatabaseId.mockResolvedValue(1);
    mockUpdateChain();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // ── Auth ─────────────────────────────────────────────────────────────────

  it('returns 403 when the caller is not an admin', async () => {
    mockIsCurrentUserAdmin.mockResolvedValue(false);
    const res = await PATCH(makeRequest({ role: 'user' }), makeParams('2'));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe('Forbidden');
  });

  // ── Input validation ──────────────────────────────────────────────────────

  it('returns 400 when `role` is missing from the body', async () => {
    const res = await PATCH(makeRequest({}), makeParams('2'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toMatch(/role/i);
  });

  it('returns 400 when `role` is not "user" or "admin"', async () => {
    const res = await PATCH(makeRequest({ role: 'superadmin' }), makeParams('2'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toMatch(/user.*admin|admin.*user/i);
  });

  it('returns 400 when the userId param is not a valid number', async () => {
    const res = await PATCH(makeRequest({ role: 'user' }), makeParams('abc'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toMatch(/invalid user id/i);
  });

  // ── Self-demotion guard ───────────────────────────────────────────────────

  it('returns 403 when an admin tries to remove their own admin role', async () => {
    // Caller's user_id is 1; targeting themselves with role 'user'
    const res = await PATCH(makeRequest({ role: 'user' }), makeParams('1'));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe('Forbidden');
    expect(body.message).toMatch(/own admin role/i);
  });

  it('allows an admin to keep their own admin role', async () => {
    const res = await PATCH(makeRequest({ role: 'admin' }), makeParams('1'));
    expect(res.status).toBe(200);
  });

  // ── Success ───────────────────────────────────────────────────────────────

  it('returns 200 with { userId, role } on a successful update', async () => {
    const res = await PATCH(makeRequest({ role: 'user' }), makeParams('2'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toEqual({ userId: 2, role: 'user' });
  });

  it('returns 200 when promoting a user to admin', async () => {
    const res = await PATCH(makeRequest({ role: 'admin' }), makeParams('2'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toEqual({ userId: 2, role: 'admin' });
  });

  // ── Error handling ────────────────────────────────────────────────────────

  it('returns 500 when the DB update fails', async () => {
    mockUpdateChain({ message: 'connection refused', code: '08006' });
    const res = await PATCH(makeRequest({ role: 'user' }), makeParams('2'));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe('Internal Server Error');
  });
});
