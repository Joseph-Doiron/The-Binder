// @vitest-environment node
// =============================================================================
// INTEGRATION TEST — GleamVision AI Service (Live)
// =============================================================================
// This test makes real HTTP requests to the locally-running GleamVision service.
// No mocking — this validates our lib/ai/gleamvision.ts implementation against
// the actual API.
//
// Prerequisites:
//   1. GleamVision must be running locally (GLEAMVISION_API_URL in .env.local)
//   2. Place a card image at: __tests__/fixtures/card.jpg
//      (any real trading card photo or scan will do)
//
// Usage:
//   pnpm test run gleamvision.integration
//
// The test suite skips automatically when GleamVision is not reachable,
// so it will not fail CI if the service is offline.
// =============================================================================

import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { isAvailable, identifyCard, searchCards } from '@/lib/ai/gleamvision';

// ---------------------------------------------------------------------------
// Skip the entire suite if GleamVision is offline
// ---------------------------------------------------------------------------

let serviceAvailable = false;

beforeAll(async () => {
  serviceAvailable = await isAvailable();
  if (!serviceAvailable) {
    console.warn(
      '\n[gleamvision.integration] GleamVision is not running — skipping all tests.\n' +
        'Start the service and set GLEAMVISION_API_URL in .env.local to run these.\n'
    );
  }
});

// ---------------------------------------------------------------------------
// isAvailable
// ---------------------------------------------------------------------------

describe('isAvailable() — live', () => {
  it('returns true when the service is running', async () => {
    if (!serviceAvailable) return;
    expect(await isAvailable()).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// identifyCard — real image upload
// ---------------------------------------------------------------------------

describe('identifyCard() — live', () => {
  it('returns a valid GleamVisionIdentifyResult for a card image', async () => {
    if (!serviceAvailable) return;

    const fixturePath = join(process.cwd(), '__tests__/fixtures/card.jpg');
    let imageBuffer: Buffer;

    try {
      imageBuffer = readFileSync(fixturePath);
    } catch {
      console.warn(
        `[gleamvision.integration] No fixture image found at __tests__/fixtures/card.jpg — skipping identifyCard test.\n` +
          'Add any trading card image there and re-run.'
      );
      return;
    }

    const file = new File([new Uint8Array(imageBuffer)], 'card.jpg', { type: 'image/jpeg' });
    const result = await identifyCard(file);

    console.log('GleamVision identify result:', JSON.stringify(result, null, 2));

    // Shape validation
    expect(typeof result.success).toBe('boolean');
    expect(typeof result.card_detected).toBe('boolean');
    expect(typeof result.confident).toBe('boolean');
    expect(typeof result.message).toBe('string');
    expect(Array.isArray(result.top_matches)).toBe(true);

    if (result.top_matches.length > 0) {
      const match = result.top_matches[0];
      expect(typeof match.card_id).toBe('string');
      expect(typeof match.score).toBe('number');
      expect(match.score).toBeGreaterThan(0);
      expect(match.score).toBeLessThanOrEqual(1);
      expect(typeof match.name).toBe('string');
      expect(Array.isArray(match.subtypes)).toBe(true);
      expect(Array.isArray(match.types)).toBe(true);
      expect(typeof match.images.small).toBe('string');
      expect(typeof match.images.large).toBe('string');
    }
  });
});

// ---------------------------------------------------------------------------
// searchCards — real query
// ---------------------------------------------------------------------------

describe('searchCards() — live', () => {
  it('returns an array of results for a known card name', async () => {
    if (!serviceAvailable) return;

    const results = await searchCards({ name: 'Pikachu' });

    console.log(`searchCards({ name: 'Pikachu' }) returned ${results.length} result(s)`);

    expect(Array.isArray(results)).toBe(true);

    if (results.length > 0) {
      const card = results[0];
      expect(typeof card.card_id).toBe('string');
      expect(typeof card.name).toBe('string');
      expect(typeof card.supertype).toBe('string');
      expect(Array.isArray(card.subtypes)).toBe(true);
      expect(Array.isArray(card.types)).toBe(true);
      expect(typeof card.images.small).toBe('string');
    }
  });
});
