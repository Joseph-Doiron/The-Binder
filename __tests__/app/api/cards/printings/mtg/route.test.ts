import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/tcg-apis/mtg', () => ({
  getMtgPrintingsByExactName: vi.fn(),
}));

import { GET } from '@/app/api/cards/printings/mtg/route';
import { getMtgPrintingsByExactName } from '@/lib/tcg-apis/mtg';

const mockGetMtgPrintingsByExactName = vi.mocked(getMtgPrintingsByExactName);

function makeRequest(searchParams: Record<string, string> = {}) {
  const url = new URL('http://localhost:3000/api/cards/printings/mtg');
  for (const [key, value] of Object.entries(searchParams)) {
    url.searchParams.set(key, value);
  }
  return new NextRequest(url);
}

describe('GET /api/cards/printings/mtg', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 400 when q is missing', async () => {
    const response = await GET(makeRequest());
    expect(response.status).toBe(400);

    const body = await response.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toBe('Missing required query param: q');
  });

  it('returns printings from adapter on success', async () => {
    mockGetMtgPrintingsByExactName.mockResolvedValue([
      {
        id: 'arc-new',
        name: 'Arc Lightning',
        imageUrl: 'https://cards.scryfall.io/normal/front/new.jpg',
        setName: 'Dominaria United',
        setCode: 'dmu',
        cardNumber: '104',
        releasedAt: '2022-09-09',
      },
    ]);

    const response = await GET(makeRequest({ q: 'Arc Lightning' }));
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.data).toHaveLength(1);
    expect(mockGetMtgPrintingsByExactName).toHaveBeenCalledWith('Arc Lightning');
  });

  it('returns 500 when adapter throws', async () => {
    mockGetMtgPrintingsByExactName.mockRejectedValue(new Error('Network issue'));

    const response = await GET(makeRequest({ q: 'Arc Lightning' }));
    expect(response.status).toBe(500);

    const body = await response.json();
    expect(body.error).toBe('Internal Server Error');
  });
});
