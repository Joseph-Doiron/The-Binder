// =============================================================================
// TESTS — app/api/gleamvision/identify/route.ts
// =============================================================================
// Verifies POST /api/gleamvision/identify:
//   - Returns 401 when the user is not signed in
//   - Returns 403 when the user's subscription tier is not premium/premium_plus
//   - Returns 503 when GleamVision is unreachable
//   - Returns 400 when no file is attached
//   - Returns 200 with GleamVisionIdentifyResult for a valid premium user
//
// Supabase server client and lib/ai/gleamvision are mocked — no real calls.
// Tier is resolved solely from JWT claims; no DB fallback path exists.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

// AI-assisted: vi.hoisted ensures mock factories are available before vi.mock hoisting
const {
  mockGetClaims,
  mockGetAuthenticatedUserId,
  mockIsAvailable,
  mockIdentifyCard,
  mockCheckAiUsageAllowed,
  mockIncrementAiUsage,
} = vi.hoisted(() => {
  const mockGetClaims = vi.fn();
  const mockGetAuthenticatedUserId = vi.fn();
  const mockIsAvailable = vi.fn();
  const mockIdentifyCard = vi.fn();
  const mockCheckAiUsageAllowed = vi.fn();
  const mockIncrementAiUsage = vi.fn();
  return {
    mockGetClaims,
    mockGetAuthenticatedUserId,
    mockIsAvailable,
    mockIdentifyCard,
    mockCheckAiUsageAllowed,
    mockIncrementAiUsage,
  };
});

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseClient: vi.fn(async () => ({
    auth: { getClaims: mockGetClaims },
    rpc: vi.fn().mockReturnValue({ then: vi.fn() }),
  })),
}));

vi.mock('@/lib/auth', () => ({
  getAuthenticatedUserId: mockGetAuthenticatedUserId,
}));

vi.mock('@/lib/ai/gleamvision', () => ({
  isAvailable: mockIsAvailable,
  identifyCard: mockIdentifyCard,
}));

vi.mock('@/lib/ai/usage', () => ({
  checkAiUsageAllowed: mockCheckAiUsageAllowed,
  incrementAiUsage: mockIncrementAiUsage,
}));

import { POST } from '@/app/api/gleamvision/identify/route';
import type { GleamVisionIdentifyResult } from '@/types';

const MOCK_RESULT: GleamVisionIdentifyResult = {
  success: true,
  card_detected: true,
  confident: true,
  top_matches: [
    {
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
    },
  ],
  message: 'Card identified.',
};

function makeRequest(file?: File): NextRequest {
  const req = new NextRequest('http://localhost:3000/api/gleamvision/identify', {
    method: 'POST',
  });
  // Mock formData() on the instance — NextRequest.formData() hangs in jsdom
  // when parsing a real multipart body, so we stub it to return a controlled value.
  const mockFormData = {
    get: vi.fn((key: string) => (key === 'file' ? (file ?? null) : null)),
  };
  Object.defineProperty(req, 'formData', {
    value: vi.fn().mockResolvedValue(mockFormData),
    configurable: true,
  });
  return req;
}

describe('POST /api/gleamvision/identify', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default to a signed-in premium user and available service
    mockGetAuthenticatedUserId.mockResolvedValue(1);
    mockGetClaims.mockResolvedValue({
      data: { claims: { subscription_tier: 'premium' } },
      error: null,
    });
    mockIsAvailable.mockResolvedValue(true);
    mockIdentifyCard.mockResolvedValue(MOCK_RESULT);
    mockCheckAiUsageAllowed.mockResolvedValue({ allowed: true, used: 5, limit: 100 });
    mockIncrementAiUsage.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // ---------------------------------------------------------------------------
  // Authentication
  // ---------------------------------------------------------------------------

  it('returns 401 when no user is signed in', async () => {
    mockGetAuthenticatedUserId.mockResolvedValue(null);
    const res = await POST(makeRequest(new File(['img'], 'card.jpg')));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('Unauthorized');
    expect(body.statusCode).toBe(401);
  });

  // ---------------------------------------------------------------------------
  // Tier gating
  // ---------------------------------------------------------------------------

  it('returns 403 when user subscriptionTier is free', async () => {
    mockGetClaims.mockResolvedValue({
      data: { claims: { subscription_tier: 'free' } },
      error: null,
    });
    const res = await POST(makeRequest(new File(['img'], 'card.jpg')));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe('Forbidden');
    expect(body.statusCode).toBe(403);
  });

  it('uses JWT subscription_tier claim for tier resolution', async () => {
    mockGetClaims.mockResolvedValue({
      data: { claims: { subscription_tier: 'premium' } },
      error: null,
    });

    const res = await POST(makeRequest(new File(['img'], 'card.jpg', { type: 'image/jpeg' })));

    expect(res.status).toBe(200);
  });

  it('returns 401 when authenticated user id cannot be resolved', async () => {
    mockGetAuthenticatedUserId.mockResolvedValue(null);
    const res = await POST(makeRequest(new File(['img'], 'card.jpg')));
    expect(res.status).toBe(401);
  });

  // ---------------------------------------------------------------------------
  // Availability
  // ---------------------------------------------------------------------------

  it('returns 503 when GleamVision is offline', async () => {
    mockIsAvailable.mockResolvedValue(false);
    const res = await POST(makeRequest(new File(['img'], 'card.jpg')));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toBe('Service Unavailable');
    expect(body.statusCode).toBe(503);
  });

  // ---------------------------------------------------------------------------
  // Input validation
  // ---------------------------------------------------------------------------

  it('returns 400 when no file field is included in the form', async () => {
    const res = await POST(makeRequest());
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.statusCode).toBe(400);
  });

  it('returns 400 when the uploaded file is not an image', async () => {
    const pdf = new File(['%PDF-1.4'], 'document.pdf', { type: 'application/pdf' });
    const res = await POST(makeRequest(pdf));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message).toMatch(/image/i);
  });

  // ---------------------------------------------------------------------------
  // Success
  // ---------------------------------------------------------------------------

  it('returns 200 with GleamVisionIdentifyResult for a valid premium user', async () => {
    const res = await POST(makeRequest(new File(['img'], 'card.jpg', { type: 'image/jpeg' })));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toEqual(MOCK_RESULT);
  });

  it('passes the file to identifyCard', async () => {
    const file = new File(['img'], 'card.jpg', { type: 'image/jpeg' });
    await POST(makeRequest(file));
    expect(mockIdentifyCard).toHaveBeenCalledOnce();
    expect(mockIdentifyCard).toHaveBeenCalledWith(expect.any(File));
  });

  // ---------------------------------------------------------------------------
  // Error handling
  // ---------------------------------------------------------------------------

  it('returns 500 when identifyCard throws', async () => {
    mockIdentifyCard.mockRejectedValue(new Error('upstream failure'));
    const res = await POST(makeRequest(new File(['img'], 'card.jpg', { type: 'image/jpeg' })));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe('Internal Server Error');
    expect(body.statusCode).toBe(500);
  });

  // ---------------------------------------------------------------------------
  // Metering order
  // ---------------------------------------------------------------------------

  it('increments usage before calling identifyCard so failed attempts are still metered', async () => {
    const callOrder: string[] = [];
    mockIncrementAiUsage.mockImplementation(async () => {
      callOrder.push('increment');
    });
    mockIdentifyCard.mockImplementation(async () => {
      callOrder.push('identify');
      return MOCK_RESULT;
    });

    await POST(makeRequest(new File(['img'], 'card.jpg', { type: 'image/jpeg' })));

    expect(callOrder).toEqual(['increment', 'identify']);
  });

  it('still counts the attempt when identifyCard throws', async () => {
    mockIdentifyCard.mockRejectedValue(new Error('upstream failure'));

    const res = await POST(makeRequest(new File(['img'], 'card.jpg', { type: 'image/jpeg' })));

    expect(res.status).toBe(500);
    expect(mockIncrementAiUsage).toHaveBeenCalledOnce();
  });
});
