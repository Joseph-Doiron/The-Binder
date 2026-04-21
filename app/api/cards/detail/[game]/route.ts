import { NextRequest, NextResponse } from 'next/server';
import type { ApiError, ApiResponse, TcgGame } from '@/types';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { getMtgCardByName } from '@/lib/tcg-apis/mtg';
import { getFullCardById } from '@/lib/tcg-apis/pokemontcg';
import { getYugiohCardByName } from '@/lib/tcg-apis/yugioh';
import { tcgGameSchema } from '@/lib/schemas/cards';

// AI-assisted: 5-minute in-memory TTL cache for card detail lookups
const CACHE_TTL = 5 * 60 * 1000;
const cache = new Map<string, { data: Record<string, unknown>; timestamp: number }>();

function getCached(key: string): Record<string, unknown> | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function setCache(key: string, data: Record<string, unknown>): void {
  cache.set(key, { data, timestamp: Date.now() });
}

export function clearDetailCache(): void {
  cache.clear();
}

interface RouteContext {
  params: Promise<{ game: string }>;
}

/**
 * GET /api/cards/detail/[game]
 *
 * Fetches full card details from the appropriate external TCG API.
 *
 * Query params:
 * - MTG & Yu-Gi-Oh!: ?name=<cardName>
 * - Pokémon: ?id=<tcgdexCardId>
 *
 * AI-assisted: routes card detail requests to the correct TCG API adapter
 */
export async function GET(
  request: NextRequest,
  context: RouteContext
): Promise<NextResponse<ApiResponse<Record<string, unknown>> | ApiError>> {
  try {
    const { game } = await context.params;

    // AI-assisted: validates game path param with Zod enum
    const gameParsed = tcgGameSchema.safeParse(game);
    if (!gameParsed.success) {
      return NextResponse.json<ApiError>(
        { error: 'Bad Request', message: `Invalid game: ${game}`, statusCode: 400 },
        { status: 400 }
      );
    }
    const tcgGame = gameParsed.data;

    const supabase = await createSupabaseClient();
    const userId = await getAuthenticatedUserId(supabase);

    if (userId === null) {
      return NextResponse.json<ApiError>(
        { error: 'Unauthorized', message: 'You must be logged in.', statusCode: 401 },
        { status: 401 }
      );
    }

    const searchParams = request.nextUrl.searchParams;

    let cacheKey: string;
    let result: Record<string, unknown> | null = null;

    if (tcgGame === 'pokemon') {
      const cardId = searchParams.get('id')?.trim();
      if (!cardId) {
        return NextResponse.json<ApiError>(
          {
            error: 'Bad Request',
            message: 'Query param "id" is required for Pokémon.',
            statusCode: 400,
          },
          { status: 400 }
        );
      }
      cacheKey = `pokemon:${cardId.toLowerCase()}`;
      result = getCached(cacheKey);
      if (!result) {
        result = await getFullCardById(cardId);
      }
    } else {
      const cardName = searchParams.get('name')?.trim();
      if (!cardName) {
        return NextResponse.json<ApiError>(
          { error: 'Bad Request', message: 'Query param "name" is required.', statusCode: 400 },
          { status: 400 }
        );
      }
      cacheKey = `${tcgGame}:${cardName.toLowerCase()}`;
      result = getCached(cacheKey);
      if (!result) {
        if (tcgGame === 'mtg') {
          result = await getMtgCardByName(cardName);
        } else {
          result = await getYugiohCardByName(cardName);
        }
      }
    }

    if (!result) {
      return NextResponse.json<ApiError>(
        { error: 'Not Found', message: 'Card not found.', statusCode: 404 },
        { status: 404 }
      );
    }

    setCache(cacheKey, result);

    return NextResponse.json<ApiResponse<Record<string, unknown>>>({ data: result });
  } catch {
    return NextResponse.json<ApiError>(
      { error: 'Internal Server Error', message: 'Failed to fetch card details.', statusCode: 500 },
      { status: 500 }
    );
  }
}
