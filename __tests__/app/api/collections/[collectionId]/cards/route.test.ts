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

import {
  POST,
  DELETE,
  PATCH,
} from '../../../../../../app/api/collections/[collectionId]/cards/route.ts';

describe('POST /api/collections/[collectionId]/cards', () => {
  beforeEach(() => {
    mockGetAuthenticatedUserId.mockResolvedValue(7);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('returns 400 when quantity is invalid', async () => {
    const request = new NextRequest('http://localhost:3000/api/collections/2/cards', {
      method: 'POST',
      body: JSON.stringify({
        card: {
          id: '123',
          name: 'Blue-Eyes White Dragon',
          game: 'yugioh',
          imageUrl: 'https://example.com/blue-eyes.jpg',
        },
        quantity: 0,
      }),
      headers: { 'content-type': 'application/json' },
    });

    const response = await POST(request, { params: Promise.resolve({ collectionId: '2' }) });
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toMatchObject({
      error: 'Bad Request',
    });
  });

  it('returns 404 when the target collection is not owned by the current user', async () => {
    const collectionQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      single: vi.fn(),
    };
    collectionQuery.select.mockReturnValue(collectionQuery);
    collectionQuery.eq.mockReturnValue(collectionQuery);
    collectionQuery.single.mockResolvedValue({ data: null, error: { message: 'not found' } });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'Collection') return collectionQuery;
      return {
        select: vi.fn(),
        eq: vi.fn(),
        single: vi.fn(),
        upsert: vi.fn(),
      };
    });

    const request = new NextRequest('http://localhost:3000/api/collections/3/cards', {
      method: 'POST',
      body: JSON.stringify({
        card: {
          id: '123',
          name: 'Blue-Eyes White Dragon',
          game: 'yugioh',
          imageUrl: 'https://example.com/blue-eyes.jpg',
        },
      }),
      headers: { 'content-type': 'application/json' },
    });

    const response = await POST(request, { params: Promise.resolve({ collectionId: '3' }) });
    expect(response.status).toBe(404);
  });

  it('increments quantity for duplicates without rewriting the Card row', async () => {
    const collectionQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      single: vi.fn(),
    };
    collectionQuery.select.mockReturnValue(collectionQuery);
    collectionQuery.eq.mockReturnValue(collectionQuery);
    collectionQuery.single.mockResolvedValue({
      data: { collection_id: 3, user_id: 7, game_id: 2 },
      error: null,
    });

    const gameQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      single: vi.fn(),
    };
    gameQuery.select.mockReturnValue(gameQuery);
    gameQuery.eq.mockReturnValue(gameQuery);
    gameQuery.single.mockResolvedValue({ data: { game_id: 2 }, error: null });

    const cardSelectQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn(),
    };
    cardSelectQuery.select.mockReturnValue(cardSelectQuery);
    cardSelectQuery.eq.mockReturnValue(cardSelectQuery);
    cardSelectQuery.maybeSingle.mockResolvedValue({ data: { card_id: 'yugioh:123' }, error: null });

    const cardCollectionSelectQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn(),
    };
    cardCollectionSelectQuery.select.mockReturnValue(cardCollectionSelectQuery);
    cardCollectionSelectQuery.eq.mockReturnValue(cardCollectionSelectQuery);
    cardCollectionSelectQuery.maybeSingle.mockResolvedValue({
      data: { card_id: 'yugioh:123' },
      error: null,
    });

    const cardCollectionUpdateQuery = {
      update: vi.fn(),
      eq: vi.fn(),
    };
    cardCollectionUpdateQuery.update.mockReturnValue(cardCollectionUpdateQuery);
    cardCollectionUpdateQuery.eq.mockReturnValue(cardCollectionUpdateQuery);

    const userCardSelectQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn(),
    };
    userCardSelectQuery.select.mockReturnValue(userCardSelectQuery);
    userCardSelectQuery.eq.mockReturnValue(userCardSelectQuery);
    userCardSelectQuery.maybeSingle.mockResolvedValue({ data: { quantity: 2 }, error: null });

    const userCardUpdateQuery = {
      update: vi.fn(),
      eq: vi.fn(),
    };
    userCardUpdateQuery.update.mockReturnValue(userCardUpdateQuery);
    userCardUpdateQuery.eq.mockReturnValue(userCardUpdateQuery);

    let cardFromCalls = 0;
    let userCardFromCalls = 0;
    let cardCollectionFromCalls = 0;

    mockFrom.mockImplementation((table: string) => {
      if (table === 'Collection') return collectionQuery;
      if (table === 'Game') return gameQuery;
      if (table === 'Card') {
        cardFromCalls += 1;
        return cardSelectQuery;
      }
      if (table === 'CardCollection') {
        cardCollectionFromCalls += 1;
        return cardCollectionFromCalls === 1
          ? cardCollectionSelectQuery
          : cardCollectionUpdateQuery;
      }
      if (table === 'UserCard') {
        userCardFromCalls += 1;
        return userCardFromCalls === 1 ? userCardSelectQuery : userCardUpdateQuery;
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const request = new NextRequest('http://localhost:3000/api/collections/3/cards', {
      method: 'POST',
      body: JSON.stringify({
        card: {
          id: '123',
          name: 'Blue-Eyes White Dragon',
          game: 'yugioh',
          setName: 'Legend of Blue Eyes White Dragon',
          cardNumber: 'LOB-001',
        },
        quantity: 3,
        notes: 'First edition',
      }),
      headers: { 'content-type': 'application/json' },
    });

    const response = await POST(request, { params: Promise.resolve({ collectionId: '3' }) });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual({
      collectionId: 3,
      cardId: 'yugioh:123',
      quantity: 5,
      added: true,
    });

    expect(cardSelectQuery.maybeSingle).toHaveBeenCalled();
    expect(cardCollectionUpdateQuery.update).toHaveBeenCalledWith(
      expect.objectContaining({
        card_name: 'Blue-Eyes White Dragon',
      })
    );
    expect(userCardUpdateQuery.update).toHaveBeenCalledWith({ quantity: 5 });
  });
});

// =============================================================================
// DELETE /api/collections/[collectionId]/cards
// =============================================================================

describe('DELETE /api/collections/[collectionId]/cards', () => {
  beforeEach(() => {
    mockGetAuthenticatedUserId.mockResolvedValue(7);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  function makeDeleteRequest(collectionId = '5', body: unknown = { cardId: 'mtg:bolt-uuid' }) {
    return new NextRequest(`http://localhost:3000/api/collections/${collectionId}/cards`, {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  function makeCollectionQuery(resolvedData: unknown) {
    const q = { select: vi.fn(), eq: vi.fn(), single: vi.fn() };
    q.select.mockReturnValue(q);
    q.eq.mockReturnValue(q);
    q.single.mockResolvedValue(resolvedData);
    return q;
  }

  function makeDeleteQuery(deleteResult: unknown) {
    const q = { delete: vi.fn(), eq: vi.fn() };
    q.delete.mockReturnValue(q);
    q.eq
      .mockReturnValueOnce(q) // first .eq('card_id', ...) → chainable
      .mockResolvedValueOnce(deleteResult); // second .eq('collection_id', ...) → Promise
    return q;
  }

  function makeCardExistsQuery(resolvedData: unknown) {
    const q = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn() };
    q.select.mockReturnValue(q);
    q.eq.mockReturnValue(q);
    q.maybeSingle.mockResolvedValue(resolvedData);
    return q;
  }

  it('returns 400 when cardId is missing from the payload', async () => {
    const response = await DELETE(makeDeleteRequest('5', {}), {
      params: Promise.resolve({ collectionId: '5' }),
    });
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toMatch(/cardId/);
  });

  it('returns 400 when cardId is an empty string', async () => {
    const response = await DELETE(makeDeleteRequest('5', { cardId: '   ' }), {
      params: Promise.resolve({ collectionId: '5' }),
    });
    expect(response.status).toBe(400);
  });

  it('returns 400 when the request body is not valid JSON', async () => {
    const request = new NextRequest('http://localhost:3000/api/collections/5/cards', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: 'not-json{{{',
    });
    const response = await DELETE(request, { params: Promise.resolve({ collectionId: '5' }) });
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe('Bad Request');
  });

  it('returns 401 when user is not authenticated', async () => {
    mockGetAuthenticatedUserId.mockResolvedValue(null);
    mockFrom.mockReturnValue(makeCollectionQuery({ data: null, error: null }));

    const response = await DELETE(makeDeleteRequest(), {
      params: Promise.resolve({ collectionId: '5' }),
    });
    expect(response.status).toBe(401);
  });

  it('returns 404 when collection is not owned by the user', async () => {
    const collectionQuery = makeCollectionQuery({ data: null, error: { message: 'not found' } });
    mockFrom.mockReturnValue(collectionQuery);

    const response = await DELETE(makeDeleteRequest(), {
      params: Promise.resolve({ collectionId: '5' }),
    });
    expect(response.status).toBe(404);
  });

  it('returns 404 when card is not in the collection', async () => {
    const collectionQuery = makeCollectionQuery({ data: { collection_id: 5 }, error: null });
    const cardExistsQuery = makeCardExistsQuery({ data: null, error: null });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'Collection') return collectionQuery;
      if (table === 'CardCollection') return cardExistsQuery;
      return {};
    });

    const response = await DELETE(makeDeleteRequest(), {
      params: Promise.resolve({ collectionId: '5' }),
    });
    expect(response.status).toBe(404);
    const body = await response.json();
    expect(body.message).toMatch(/not found/);
  });

  it('returns 500 when the delete query fails', async () => {
    const collectionQuery = makeCollectionQuery({ data: { collection_id: 5 }, error: null });
    const cardExistsQuery = makeCardExistsQuery({
      data: { card_id: 'mtg:bolt-uuid' },
      error: null,
    });
    const deleteQuery = makeDeleteQuery({ error: { message: 'DB error' } });

    let cardCollectionCalls = 0;
    mockFrom.mockImplementation((table: string) => {
      if (table === 'Collection') return collectionQuery;
      if (table === 'CardCollection') {
        cardCollectionCalls += 1;
        return cardCollectionCalls === 1 ? cardExistsQuery : deleteQuery;
      }
      return {};
    });

    const response = await DELETE(makeDeleteRequest(), {
      params: Promise.resolve({ collectionId: '5' }),
    });
    expect(response.status).toBe(500);
  });

  it('returns 200 with removed: true on success', async () => {
    const collectionQuery = makeCollectionQuery({ data: { collection_id: 5 }, error: null });
    const cardExistsQuery = makeCardExistsQuery({
      data: { card_id: 'mtg:bolt-uuid' },
      error: null,
    });
    const deleteQuery = makeDeleteQuery({ error: null });

    let cardCollectionCalls = 0;
    mockFrom.mockImplementation((table: string) => {
      if (table === 'Collection') return collectionQuery;
      if (table === 'CardCollection') {
        cardCollectionCalls += 1;
        return cardCollectionCalls === 1 ? cardExistsQuery : deleteQuery;
      }
      return {};
    });

    const response = await DELETE(makeDeleteRequest(), {
      params: Promise.resolve({ collectionId: '5' }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.removed).toBe(true);
  });
});

// =============================================================================
// PATCH /api/collections/[collectionId]/cards
// =============================================================================

describe('PATCH /api/collections/[collectionId]/cards', () => {
  beforeEach(() => {
    mockGetAuthenticatedUserId.mockResolvedValue(7);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  function makePatchRequest(
    collectionId = '5',
    body: unknown = { cardId: 'mtg:bolt-uuid', quantity: 3 }
  ) {
    return new NextRequest(`http://localhost:3000/api/collections/${collectionId}/cards`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  function makeCollectionQuery(resolvedData: unknown) {
    const q = { select: vi.fn(), eq: vi.fn(), single: vi.fn() };
    q.select.mockReturnValue(q);
    q.eq.mockReturnValue(q);
    q.single.mockResolvedValue(resolvedData);
    return q;
  }

  function makeCardCollectionQuery(resolvedData: unknown) {
    const q = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn() };
    q.select.mockReturnValue(q);
    q.eq.mockReturnValue(q);
    q.maybeSingle.mockResolvedValue(resolvedData);
    return q;
  }

  function makeUpsertQuery(resolvedData: unknown) {
    const q = { upsert: vi.fn() };
    q.upsert.mockResolvedValue(resolvedData);
    return q;
  }

  it('returns 400 when cardId is missing from the payload', async () => {
    const response = await PATCH(makePatchRequest('5', { quantity: 3 }), {
      params: Promise.resolve({ collectionId: '5' }),
    });
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toMatch(/cardId/);
  });

  it('returns 400 when quantity is zero or negative', async () => {
    const response = await PATCH(makePatchRequest('5', { cardId: 'mtg:bolt-uuid', quantity: 0 }), {
      params: Promise.resolve({ collectionId: '5' }),
    });
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe('Bad Request');
  });

  it('returns 400 when the request body is not valid JSON', async () => {
    const request = new NextRequest('http://localhost:3000/api/collections/5/cards', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: 'not-json{{{',
    });
    const response = await PATCH(request, { params: Promise.resolve({ collectionId: '5' }) });
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe('Bad Request');
  });

  it('returns 401 when user is not authenticated', async () => {
    mockGetAuthenticatedUserId.mockResolvedValue(null);
    mockFrom.mockReturnValue(makeCollectionQuery({ data: null, error: null }));

    const response = await PATCH(makePatchRequest(), {
      params: Promise.resolve({ collectionId: '5' }),
    });
    expect(response.status).toBe(401);
  });

  it('returns 404 when collection is not owned by the user', async () => {
    mockFrom.mockReturnValue(makeCollectionQuery({ data: null, error: { message: 'not found' } }));

    const response = await PATCH(makePatchRequest(), {
      params: Promise.resolve({ collectionId: '5' }),
    });
    expect(response.status).toBe(404);
  });

  it('returns 404 when card is not in this collection', async () => {
    const collectionQuery = makeCollectionQuery({
      data: { collection_id: 5 },
      error: null,
    });
    const cardCollectionQuery = makeCardCollectionQuery({ data: null, error: null });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'Collection') return collectionQuery;
      if (table === 'CardCollection') return cardCollectionQuery;
      return {};
    });

    const response = await PATCH(makePatchRequest(), {
      params: Promise.resolve({ collectionId: '5' }),
    });
    expect(response.status).toBe(404);
    const body = await response.json();
    expect(body.message).toMatch(/not found/);
  });

  it('returns 500 when the UserCard upsert fails', async () => {
    const collectionQuery = makeCollectionQuery({ data: { collection_id: 5 }, error: null });
    const cardCollectionQuery = makeCardCollectionQuery({
      data: { card_id: 'mtg:bolt-uuid' },
      error: null,
    });
    const upsertQuery = makeUpsertQuery({ error: { message: 'DB error' } });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'Collection') return collectionQuery;
      if (table === 'CardCollection') return cardCollectionQuery;
      if (table === 'UserCard') return upsertQuery;
      return {};
    });

    const response = await PATCH(makePatchRequest(), {
      params: Promise.resolve({ collectionId: '5' }),
    });
    expect(response.status).toBe(500);
  });

  it('returns 200 with cardId and quantity on success', async () => {
    const collectionQuery = makeCollectionQuery({ data: { collection_id: 5 }, error: null });
    const cardCollectionQuery = makeCardCollectionQuery({
      data: { card_id: 'mtg:bolt-uuid' },
      error: null,
    });
    const upsertQuery = makeUpsertQuery({ error: null });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'Collection') return collectionQuery;
      if (table === 'CardCollection') return cardCollectionQuery;
      if (table === 'UserCard') return upsertQuery;
      return {};
    });

    const response = await PATCH(makePatchRequest(), {
      params: Promise.resolve({ collectionId: '5' }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.cardId).toBe('mtg:bolt-uuid');
    expect(body.data.quantity).toBe(3);
  });
});
