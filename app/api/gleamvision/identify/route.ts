// =============================================================================
// ROUTE HANDLER — POST /api/gleamvision/identify
// =============================================================================
// Accepts a multipart form upload with a `file` field (card image), sends it
// to GleamVision, and returns the top card matches.
//
// Auth:      Supabase — user must be signed in (401 otherwise)
// Tier gate: subscription tier must be 'premium' or 'premium_plus' (403 for free-tier)
// Offline:   Returns 503 if GleamVision is unreachable
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';

// AI-assisted: allow up to 30s for cold-starting Modal service on Vercel
export const maxDuration = 30;

import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { aiRatelimit, getClientIp, checkRateLimit } from '@/lib/ratelimit';
import { readTierFromAccessToken } from '@/lib/supabase/jwtClaims';
import { identifyCard } from '@/lib/ai/gleamvision';
import { checkAiUsageAllowed, incrementAiUsage } from '@/lib/ai/usage';
import type { ApiResponse, ApiError, GleamVisionIdentifyResult, SubscriptionTier } from '@/types';
import { gleamVisionFileSchema } from '@/lib/schemas/cards';
import { rejectIfUnsafe } from '@/lib/moderation/imageModeration';

export async function POST(
  request: NextRequest
): Promise<NextResponse<ApiResponse<GleamVisionIdentifyResult> | ApiError>> {
  try {
    // -------------------------------------------------------------------------
    // Rate limiting — protect expensive AI endpoint
    // -------------------------------------------------------------------------
    const ip = getClientIp(request.headers);
    const rateLimitResult = await checkRateLimit(aiRatelimit, `ai:${ip}`);

    if (!rateLimitResult.allowed) {
      return NextResponse.json<ApiError>(
        {
          error: 'Too Many Requests',
          message: 'Too many AI requests. Please try again later.',
          statusCode: 429,
        },
        {
          status: 429,
          headers: {
            'Retry-After': Math.ceil(
              (rateLimitResult.resetAt.getTime() - Date.now()) / 1000
            ).toString(),
          },
        }
      );
    }

    // -------------------------------------------------------------------------
    // Authentication
    // -------------------------------------------------------------------------
    const supabase = await createSupabaseClient();
    const userId = await getAuthenticatedUserId(supabase);

    if (userId === null) {
      return NextResponse.json<ApiError>(
        { error: 'Unauthorized', message: 'You must be signed in.', statusCode: 401 },
        { status: 401 }
      );
    }

    // -------------------------------------------------------------------------
    // Tier gate — premium or premium_plus subscribers only.
    // AI-assisted: read tier from JWT synchronously via getSession() (cached
    // cookie read after getUser() validated) — no network round-trip.
    // -------------------------------------------------------------------------
    const { data: sessionData } = await supabase.auth.getSession();
    const tier: SubscriptionTier = readTierFromAccessToken(sessionData?.session ?? null);

    if (tier !== 'premium' && tier !== 'premium_plus') {
      return NextResponse.json<ApiError>(
        {
          error: 'Forbidden',
          message: 'AI card identification is a Premium feature. Upgrade to access it.',
          statusCode: 403,
        },
        { status: 403 }
      );
    }

    // -------------------------------------------------------------------------
    // Parse and validate the uploaded file
    // -------------------------------------------------------------------------
    // AI-assisted: validates FormData file field with Zod (type, MIME, size checks)
    const form = await request.formData();
    const fileParsed = gleamVisionFileSchema.safeParse(form.get('file'));

    if (!fileParsed.success) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message: fileParsed.error.issues[0]?.message ?? 'Invalid file.',
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    const file = fileParsed.data;
    const fileBytes = await file.arrayBuffer();

    // -------------------------------------------------------------------------
    // AI-assisted: run usage check and content moderation in parallel —
    // each is an independent network call (Supabase DB + Cloudflare AI).
    // Removes the old sequential isAvailable() health-check; service errors
    // are detected from the identifyCard call itself (see catch block).
    // -------------------------------------------------------------------------
    const [usageResult, moderationBlock] = await Promise.all([
      checkAiUsageAllowed(supabase, userId, tier),
      rejectIfUnsafe(fileBytes),
    ]);

    if (!usageResult.allowed) {
      return NextResponse.json<ApiError>(
        {
          error: 'Too Many Requests',
          message: `You have used all ${usageResult.limit} AI identifications for this month. Your limit resets on the 1st of next month.`,
          statusCode: 429,
        },
        { status: 429 }
      );
    }

    if (moderationBlock) return moderationBlock;

    // Increment usage before calling the AI so the attempt is always metered,
    // even when identifyCard throws (e.g. upstream timeout or bad image).
    await incrementAiUsage(supabase, userId);

    // Log to the daily totals table for admin analytics.
    // Uses try/finally so the image count is always recorded; cards_matched is
    // only non-zero when identifyCard returns successfully.
    const today = new Date().toISOString().slice(0, 10);
    let cardsMatched = 0;

    try {
      const result = await identifyCard(file);
      cardsMatched = result.top_matches.length > 0 ? 1 : 0;
      return NextResponse.json<ApiResponse<GleamVisionIdentifyResult>>({ data: result });
    } finally {
      supabase
        .rpc('increment_ai_daily_total', { p_date: today, p_cards_matched: cardsMatched })
        .then(({ error }) => {
          if (error) console.error('increment_ai_daily_total failed:', error.message);
        });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('POST /api/gleamvision/identify error:', message);
    // AI-assisted: detect service unavailability from fetch errors instead of
    // a separate health-check round-trip — saves ~200–3000 ms per request.
    if (
      message.includes('fetch failed') ||
      message.includes('ECONNREFUSED') ||
      message.includes('UND_ERR')
    ) {
      return NextResponse.json<ApiError>(
        {
          error: 'Service Unavailable',
          message: 'AI features are currently offline. Please try again later.',
          statusCode: 503,
        },
        { status: 503 }
      );
    }
    return NextResponse.json<ApiError>(
      { error: 'Internal Server Error', message: 'Something went wrong.', statusCode: 500 },
      { status: 500 }
    );
  }
}
