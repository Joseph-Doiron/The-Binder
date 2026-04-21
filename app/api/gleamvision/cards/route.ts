// =============================================================================
// ROUTE HANDLER — GET /api/gleamvision/cards
// =============================================================================
// Searches GleamVision's card index using query parameters forwarded from the
// client (e.g. ?name=Pikachu&set=base1).
//
// Auth:      Supabase — user must be signed in (401 otherwise)
// Tier gate: premium or premium_plus only — enforced by proxy.ts on all /api/gleamvision/* routes
// Offline:   Returns 503 if GleamVision is unreachable
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { createSupabaseClient } from '@/lib/supabase/server';
import { aiRatelimit, getClientIp, checkRateLimit } from '@/lib/ratelimit';
import { searchCards } from '@/lib/ai/gleamvision';
import type { ApiResponse, ApiError, GleamVisionCardResult } from '@/types';

export async function GET(
  request: NextRequest
): Promise<NextResponse<ApiResponse<GleamVisionCardResult[]> | ApiError>> {
  try {
    // -------------------------------------------------------------------------
    // Rate limiting — protect expensive AI endpoint
    // -------------------------------------------------------------------------
    const ip = getClientIp(request.headers);
    const rateLimitResult = await checkRateLimit(aiRatelimit, `ai-cards:${ip}`);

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
    // Forward search params to GleamVision
    // AI-assisted: removed separate isAvailable() health-check; service errors
    // are detected from the searchCards call itself (see catch block).
    // -------------------------------------------------------------------------
    const params = Object.fromEntries(request.nextUrl.searchParams);
    const results = await searchCards(params);

    return NextResponse.json<ApiResponse<GleamVisionCardResult[]>>({ data: results });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('GET /api/gleamvision/cards error:', message);
    // AI-assisted: detect service unavailability from fetch errors instead of
    // a separate health-check round-trip.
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
