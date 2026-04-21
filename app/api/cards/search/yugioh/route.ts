// =============================================================================
// ROUTE HANDLER — GET /api/cards/search/yugioh
// =============================================================================
// Accepts a `q` (query) search param, delegates to the YGOPRODeck adapter,
// caches results in-memory for 5 minutes, and returns normalised ExternalCard[].
//
// AI-assisted: request validation, in-memory TTL cache, and error response shape
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import type { ApiResponse, ApiError, PaginatedCardResponse } from '@/types';
import { searchYugiohCards } from '@/lib/tcg-apis/yugioh';
import { cardSearchParamsSchema } from '@/lib/schemas/cards';

// ---------------------------------------------------------------------------
// In-memory cache — resets on server restart (acceptable for MVP)
// ---------------------------------------------------------------------------

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

interface CacheEntry {
  data: PaginatedCardResponse;
  expiresAt: number;
}

const searchCache = new Map<string, CacheEntry>();

/** Clears the in-memory search cache. Exported for use in tests only. */
export function clearSearchCache(): void {
  searchCache.clear();
}

// ---------------------------------------------------------------------------
// Route handler
// ---------------------------------------------------------------------------

export async function GET(
  request: NextRequest
): Promise<NextResponse<ApiResponse<PaginatedCardResponse> | ApiError>> {
  try {
    // AI-assisted: validates q and page query params with Zod before delegating to adapter
    const parsed = cardSearchParamsSchema.safeParse({
      q: request.nextUrl.searchParams.get('q') ?? '',
      page: request.nextUrl.searchParams.get('page') ?? '1',
    });

    if (!parsed.success) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message: parsed.error.issues[0]?.message ?? 'Invalid query parameters.',
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    const { q, page } = parsed.data;
    const cacheKey = `${q.toLowerCase().trim()}:${page}`;

    // Serve from cache if the entry is still fresh
    const cached = searchCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return NextResponse.json<ApiResponse<PaginatedCardResponse>>({ data: cached.data });
    }

    const cards = await searchYugiohCards(q.trim(), page);

    searchCache.set(cacheKey, {
      data: cards,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });

    return NextResponse.json<ApiResponse<PaginatedCardResponse>>({ data: cards });
  } catch {
    return NextResponse.json<ApiError>(
      {
        error: 'Internal Server Error',
        message: 'An unexpected error occurred while searching for cards.',
        statusCode: 500,
      },
      { status: 500 }
    );
  }
}
