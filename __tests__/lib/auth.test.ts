import { describe, it, expect, vi } from 'vitest';
import { getAuthenticatedUserId } from '@/lib/auth';

describe('getAuthenticatedUserId', () => {
  it('returns null when no authenticated user exists', async () => {
    const result = await getAuthenticatedUserId({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }) },
      from: vi.fn(),
    });

    expect(result).toBeNull();
  });

  it('returns null when auth.getUser fails', async () => {
    const result = await getAuthenticatedUserId({
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: { message: 'fail' } }),
      },
      from: vi.fn(),
    });

    expect(result).toBeNull();
  });

  it('returns null when profile lookup fails', async () => {
    const result = await getAuthenticatedUserId({
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'auth-1' } }, error: null }),
      },
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({ data: null, error: { code: 'PGRST116' } }),
          })),
        })),
      })),
    });

    expect(result).toBeNull();
  });

  it('returns user_id when auth and profile both resolve', async () => {
    const result = await getAuthenticatedUserId({
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'auth-1' } }, error: null }),
      },
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({ data: { user_id: 42 }, error: null }),
          })),
        })),
      })),
    });

    expect(result).toBe(42);
  });
});
