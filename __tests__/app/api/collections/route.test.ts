import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { mockCreateClient, mockFrom, mockGetAuthenticatedUserId } = vi.hoisted(() => {
  const mockFrom = vi.fn();
  const mockCreateClient = vi.fn(async () => ({
    from: mockFrom,
  }));

  const mockGetAuthenticatedUserId = vi.fn();
  return { mockCreateClient, mockFrom, mockGetAuthenticatedUserId };
});

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseClient: mockCreateClient,
}));

vi.mock('@/lib/auth', () => ({
  getAuthenticatedUserId: mockGetAuthenticatedUserId,
}));

import { GET } from '../../../../app/api/collections/route.ts';

describe('GET /api/collections', () => {
  beforeEach(() => {
    mockGetAuthenticatedUserId.mockResolvedValue(7);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when there is no authenticated user', async () => {
    mockGetAuthenticatedUserId.mockResolvedValue(null);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toMatchObject({
      error: 'Unauthorized',
    });
  });

  it('returns current user collections sorted by name', async () => {
    const collectionsQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
    };
    collectionsQuery.select.mockReturnValue(collectionsQuery);
    collectionsQuery.eq.mockReturnValue(collectionsQuery);
    collectionsQuery.order.mockResolvedValue({
      data: [
        { collection_id: 2, collection_name: 'Main Binder', game_id: 1 },
        { collection_id: 3, collection_name: 'Trades', game_id: 1 },
      ],
      error: null,
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'Collection') return collectionsQuery;
      throw new Error(`Unexpected table: ${table}`);
    });

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual([
      { collectionId: 2, collectionName: 'Main Binder', gameId: 1 },
      { collectionId: 3, collectionName: 'Trades', gameId: 1 },
    ]);
    expect(collectionsQuery.order).toHaveBeenCalledWith('collection_name', { ascending: true });
  });
});
// POST /api/collections has been migrated to the createCollection Server Action
// (app/actions/collections.ts). No POST route handler exists here.
