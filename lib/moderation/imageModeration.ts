// =============================================================================
// IMAGE MODERATION UTILITY
// =============================================================================
// Checks image content against Cloudflare Workers AI NSFW detection before
// storing or forwarding to downstream AI services.
//
// Model: @cf/falconsai/nsfw_image_detection (binary ViT classifier)
// API:   POST https://api.cloudflare.com/client/v4/accounts/{ID}/ai/run/{model}
//
// Fail-open: if credentials are missing or the Cloudflare API fails, the check
// is skipped and the upload is allowed through. This prevents a Cloudflare
// outage from blocking all uploads.
//
// Required env vars (server-only):
//   CLOUDFLARE_ACCOUNT_ID — Cloudflare dashboard → Overview page
//   CLOUDFLARE_API_TOKEN  — API token with "Workers AI:Run" permission
// =============================================================================

import { NextResponse } from 'next/server';
import type { ApiError } from '@/types';

const CF_MODEL = '@cf/falconsai/nsfw_image_detection';
const TIMEOUT_MS = 7000;

export interface ModerationResult {
  /** true = content passed; false = content was rejected as NSFW */
  safe: boolean;
  /** Winning label returned by the model, or 'unknown' when skipped */
  label: 'normal' | 'nsfw' | 'unknown';
  /** Confidence score of the winning label (0–1), or 0 when skipped */
  score: number;
  /** true when the check was bypassed (missing credentials or API error) */
  skipped: boolean;
}

const SKIPPED: ModerationResult = { safe: true, label: 'unknown', score: 0, skipped: true };

/**
 * Runs the image through Cloudflare's NSFW detection model.
 * Returns { safe: true, skipped: true } if credentials are absent or the API fails.
 */
export async function moderateImage(
  imageBytes: Buffer | ArrayBuffer | Uint8Array
): Promise<ModerationResult> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;

  if (!accountId || !apiToken) {
    console.warn(
      '[imageModeration] Skipping — CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN not set.'
    );
    return SKIPPED;
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${CF_MODEL}`;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiToken}` },
      // Buffer<ArrayBufferLike> / Uint8Array<ArrayBufferLike> are not assignable
      // to BlobPart because TypeScript requires ArrayBufferView<ArrayBuffer>.
      // Calling .slice() returns Uint8Array<ArrayBuffer> (a concrete copy),
      // which satisfies BlobPart. ArrayBuffer is already valid as-is.
      body: new Blob([
        imageBytes instanceof ArrayBuffer ? imageBytes : (imageBytes as Uint8Array).slice(),
      ]),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      console.warn(`[imageModeration] Cloudflare API returned ${res.status} — skipping check.`);
      return SKIPPED;
    }

    const json: unknown = await res.json();
    const result = (json as { result?: { label: string; score: number }[] }).result;

    if (!Array.isArray(result) || result.length === 0) {
      console.warn('[imageModeration] Unexpected response shape — skipping check.', json);
      return SKIPPED;
    }

    const top = result[0];
    if (!top || typeof top.label !== 'string' || typeof top.score !== 'number') {
      console.warn('[imageModeration] Malformed result entry — skipping check.', top);
      return SKIPPED;
    }

    const label = top.label === 'nsfw' ? 'nsfw' : 'normal';
    return { safe: label !== 'nsfw', label, score: top.score, skipped: false };
  } catch (err) {
    console.warn('[imageModeration] API call failed — skipping check.', err);
    return SKIPPED;
  }
}

/**
 * Convenience wrapper for route handlers. Runs moderation and returns a
 * pre-built 422 NextResponse if the image is rejected, or null if it passes.
 *
 * Usage:
 *   const block = await rejectIfUnsafe(imageBytes);
 *   if (block) return block;
 */
export async function rejectIfUnsafe(
  imageBytes: Buffer | ArrayBuffer | Uint8Array
): Promise<NextResponse<ApiError> | null> {
  const result = await moderateImage(imageBytes);
  if (!result.safe) {
    return NextResponse.json<ApiError>(
      {
        error: 'Unprocessable Content',
        message: 'This image was rejected by our content filter. Please upload a different image.',
        statusCode: 422,
      },
      { status: 422 }
    );
  }
  return null;
}
