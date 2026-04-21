// =============================================================================
// GLEAMVISION AI SERVICE HELPER
// =============================================================================
// AI-assisted: HTTP client for the GleamVision card-identification microservice.
// This module is SERVER-SIDE ONLY. Never import it in a 'use client' component.
//
// GleamVision runs locally and may not always be available. Use isAvailable()
// before calling other functions and handle 503 responses in route handlers.
//
// Environment variables required (server-only):
//   GLEAMVISION_API_URL  — e.g. http://localhost:8000
//   GLEAMVISION_API_KEY  — internal API key for X-Internal-Key header
// =============================================================================

import type {
  GleamVisionCardResult,
  GleamVisionIdentifyResult,
  GleamVisionMultiResult,
} from '@/types';
import {
  gleamVisionIdentifyResultSchema,
  gleamVisionMultiResultSchema,
  gleamVisionCardResultSchema,
} from '@/lib/schemas/external/gleamvision';

// AI-assisted: centralised env validation so missing config throws a descriptive error at call-site
function getConfig(): { base: string; key: string } {
  const base = process.env.GLEAMVISION_API_URL;
  const key = process.env.GLEAMVISION_API_KEY;
  if (!base) throw new Error('Missing required environment variable: GLEAMVISION_API_URL');
  if (!key) throw new Error('Missing required environment variable: GLEAMVISION_API_KEY');
  return { base, key };
}

/**
 * Checks whether the GleamVision service is reachable.
 * Uses a 3-second timeout so callers are not blocked when the service is down.
 * Returns false on any network error or non-ok response.
 */
export async function isAvailable(): Promise<boolean> {
  const base = process.env.GLEAMVISION_API_URL;
  if (!base) return false;
  try {
    const res = await fetch(`${base}/health`, {
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Sends a card image to GleamVision for identification.
 * @param file - The image file to identify.
 * @throws Error if the service returns a non-ok response.
 */
export async function identifyCard(file: File): Promise<GleamVisionIdentifyResult> {
  const { base, key } = getConfig();
  const form = new FormData();
  form.append('file', file);

  const res = await fetch(`${base}/identify`, {
    method: 'POST',
    headers: { 'X-Internal-Key': key },
    body: form,
  });

  if (!res.ok) {
    throw new Error(`GleamVision identify failed: ${await res.text()}`);
  }

  const raw: unknown = await res.json();
  // AI-assisted: validates the GleamVision identify response with Zod
  const parsed = gleamVisionIdentifyResultSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `GleamVision identify returned unexpected shape: ${JSON.stringify(parsed.error.issues)}`
    );
  }
  return parsed.data;
}

/**
 * Sends a card image to GleamVision for multi-card identification.
 * Detects and identifies all cards visible in the photo (up to 20).
 * @param file - The image file to identify.
 * @throws Error if the service returns a non-ok response.
 */
// AI-assisted: mirrors identifyCard but targets the /identify_multi endpoint which uses a YOLO detector
export async function identifyMultiCard(file: File): Promise<GleamVisionMultiResult> {
  const { base, key } = getConfig();
  const form = new FormData();
  form.append('file', file);

  const res = await fetch(`${base}/identify_multi`, {
    method: 'POST',
    headers: { 'X-Internal-Key': key },
    body: form,
  });

  if (!res.ok) {
    throw new Error(`GleamVision identify_multi failed: ${await res.text()}`);
  }

  const raw: unknown = await res.json();
  // AI-assisted: validates the GleamVision identify_multi response with Zod
  const parsed = gleamVisionMultiResultSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `GleamVision identify_multi returned unexpected shape: ${JSON.stringify(parsed.error.issues)}`
    );
  }
  return parsed.data;
}

/**
 * Searches GleamVision's card index by query parameters.
 * @param params - Key/value search parameters (e.g. { name: 'Pikachu' }).
 * @throws Error if the service returns a non-ok response.
 */
export async function searchCards(
  params: Record<string, string>
): Promise<GleamVisionCardResult[]> {
  const { base, key } = getConfig();
  const qs = new URLSearchParams(params).toString();

  const res = await fetch(`${base}/cards?${qs}`, {
    headers: { 'X-Internal-Key': key },
  });

  if (!res.ok) {
    throw new Error(`GleamVision card search failed: ${await res.text()}`);
  }

  // GleamVision wraps results in { count: number, results: GleamVisionCardResult[] }
  const raw: unknown = await res.json();
  const body = raw as { count: number; results: unknown[] };
  // AI-assisted: validates each card result in the GleamVision search response with Zod
  return (body.results ?? []).flatMap((item) => {
    const result = gleamVisionCardResultSchema.safeParse(item);
    if (!result.success) {
      console.error('[gleamvision] Skipping malformed card result:', result.error.issues);
      return [];
    }
    return [result.data];
  });
}

/**
 * Fetches a single card by its GleamVision card ID.
 * @param cardId - The card ID (e.g. 'base1-12').
 * @throws Error if the service returns a non-ok response.
 */
export async function getCard(cardId: string): Promise<GleamVisionCardResult> {
  const { base, key } = getConfig();

  const res = await fetch(`${base}/cards/${encodeURIComponent(cardId)}`, {
    headers: { 'X-Internal-Key': key },
  });

  if (!res.ok) {
    throw new Error(`GleamVision getCard failed: ${await res.text()}`);
  }

  const raw: unknown = await res.json();
  // AI-assisted: validates the GleamVision single card response with Zod
  const parsed = gleamVisionCardResultSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `GleamVision getCard returned unexpected shape: ${JSON.stringify(parsed.error.issues)}`
    );
  }
  return parsed.data;
}
