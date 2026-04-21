// =============================================================================
// TESTS — lib/ai/gleamvision.ts
// =============================================================================
// Verifies every exported function calls the correct GleamVision endpoint with
// the right headers and handles error responses properly.
// Global fetch is mocked with vi.stubGlobal — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { isAvailable, identifyCard, searchCards, getCard } from '@/lib/ai/gleamvision';

const MOCK_BASE = 'http://localhost:8000';
const MOCK_KEY = 'test-internal-key';

const mockFetch = vi.fn();

// Shared card fixture matching the real GleamVision response shape
const mockMatch = {
  card_id: 'base1-12',
  score: 0.8469,
  name: 'Ninetales',
  set_id: 'base1',
  number: '12',
  supertype: 'Pokémon',
  subtypes: ['Stage 1'],
  rarity: 'Rare Holo',
  types: ['Fire'],
  images: {
    small: 'https://assets.tcgdex.net/en/base/base1/12/low.png',
    large: 'https://assets.tcgdex.net/en/base/base1/12/high.png',
  },
};

const mockIdentifyResult = {
  success: true,
  card_detected: true,
  confident: true,
  top_matches: [mockMatch],
  message: 'Card identified.',
};

describe('lib/ai/gleamvision', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch);
    vi.stubEnv('GLEAMVISION_API_URL', MOCK_BASE);
    vi.stubEnv('GLEAMVISION_API_KEY', MOCK_KEY);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  // ---------------------------------------------------------------------------
  // isAvailable
  // ---------------------------------------------------------------------------

  describe('isAvailable()', () => {
    it('returns true when /health responds with 200', async () => {
      mockFetch.mockResolvedValue({ ok: true });
      expect(await isAvailable()).toBe(true);
    });

    it('hits the correct /health URL', async () => {
      mockFetch.mockResolvedValue({ ok: true });
      await isAvailable();
      expect(mockFetch).toHaveBeenCalledWith(
        `${MOCK_BASE}/health`,
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      );
    });

    it('returns false when /health responds with a non-ok status', async () => {
      mockFetch.mockResolvedValue({ ok: false });
      expect(await isAvailable()).toBe(false);
    });

    it('returns false when fetch throws (e.g. network error)', async () => {
      mockFetch.mockRejectedValue(new Error('ECONNREFUSED'));
      expect(await isAvailable()).toBe(false);
    });

    it('returns false when fetch times out (AbortError)', async () => {
      mockFetch.mockRejectedValue(new DOMException('Timeout', 'AbortError'));
      expect(await isAvailable()).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // identifyCard
  // ---------------------------------------------------------------------------

  describe('identifyCard()', () => {
    it('POSTs to /identify with the X-Internal-Key header', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => mockIdentifyResult,
      });
      const file = new File(['data'], 'card.jpg', { type: 'image/jpeg' });
      await identifyCard(file);

      expect(mockFetch).toHaveBeenCalledWith(
        `${MOCK_BASE}/identify`,
        expect.objectContaining({
          method: 'POST',
          headers: { 'X-Internal-Key': MOCK_KEY },
        })
      );
    });

    it('returns the parsed GleamVisionIdentifyResult on success', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => mockIdentifyResult,
      });
      const file = new File(['data'], 'card.jpg', { type: 'image/jpeg' });
      const result = await identifyCard(file);
      expect(result).toEqual(mockIdentifyResult);
    });

    it('throws when the response is not ok', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        text: async () => 'Unsupported Media Type',
      });
      const file = new File(['data'], 'card.jpg', { type: 'image/jpeg' });
      await expect(identifyCard(file)).rejects.toThrow('GleamVision identify failed');
    });
  });

  // ---------------------------------------------------------------------------
  // searchCards
  // ---------------------------------------------------------------------------

  describe('searchCards()', () => {
    const mockCardResult = { ...mockMatch };
    // score is not present on card search results
    const { score: _score, ...mockCardResultWithoutScore } = mockCardResult;

    it('GETs /cards with the correct querystring and auth header', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => ({ count: 1, results: [mockCardResultWithoutScore] }),
      });
      await searchCards({ name: 'Ninetales', set: 'base1' });

      const [calledUrl, calledOptions] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(calledUrl).toBe(`${MOCK_BASE}/cards?name=Ninetales&set=base1`);
      expect(calledOptions.headers).toEqual({ 'X-Internal-Key': MOCK_KEY });
    });

    it('returns the parsed card array on success', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => ({ count: 1, results: [mockCardResultWithoutScore] }),
      });
      const results = await searchCards({ name: 'Ninetales' });
      expect(results).toEqual([mockCardResultWithoutScore]);
    });

    it('throws when the response is not ok', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        text: async () => 'Bad Request',
      });
      await expect(searchCards({ name: '' })).rejects.toThrow('GleamVision card search failed');
    });
  });

  // ---------------------------------------------------------------------------
  // getCard
  // ---------------------------------------------------------------------------

  describe('getCard()', () => {
    const { score: _score, ...mockCardResultWithoutScore } = mockMatch;

    it('GETs /cards/:id with the auth header', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => mockCardResultWithoutScore,
      });
      await getCard('base1-12');

      const [calledUrl, calledOptions] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(calledUrl).toBe(`${MOCK_BASE}/cards/base1-12`);
      expect(calledOptions.headers).toEqual({ 'X-Internal-Key': MOCK_KEY });
    });

    it('returns the parsed card result on success', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => mockCardResultWithoutScore,
      });
      const card = await getCard('base1-12');
      expect(card).toEqual(mockCardResultWithoutScore);
    });

    it('URL-encodes the card ID', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => mockCardResultWithoutScore,
      });
      await getCard('base1 12');

      const [calledUrl] = mockFetch.mock.calls[0] as [string];
      expect(calledUrl).toBe(`${MOCK_BASE}/cards/base1%2012`);
    });

    it('throws when the response is not ok', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        text: async () => 'Not Found',
      });
      await expect(getCard('invalid-id')).rejects.toThrow('GleamVision getCard failed');
    });
  });
});
