// =============================================================================
// ROUTE HANDLER — GET /api/cards/printings/mtg
// =============================================================================
// Returns all printings for an exact MTG card name, sorted newest to oldest.
//
// AI-assisted: exact-name printings endpoint used by card versions panel
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import type { ApiError, ApiResponse, ExternalCardPrinting } from '@/types';
import { getMtgPrintingsByExactName } from '@/lib/tcg-apis/mtg';
import { cardPrintingsParamsSchema } from '@/lib/schemas/cards';

export async function GET(
  request: NextRequest
): Promise<NextResponse<ApiResponse<ExternalCardPrinting[]> | ApiError>> {
  try {
    // AI-assisted: validates q query param with Zod
    const parsed = cardPrintingsParamsSchema.safeParse({
      q: request.nextUrl.searchParams.get('q') ?? '',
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

    const printings = await getMtgPrintingsByExactName(parsed.data.q.trim());
    return NextResponse.json<ApiResponse<ExternalCardPrinting[]>>({ data: printings });
  } catch {
    return NextResponse.json<ApiError>(
      {
        error: 'Internal Server Error',
        message: 'An unexpected error occurred while fetching card printings.',
        statusCode: 500,
      },
      { status: 500 }
    );
  }
}
