import { NextRequest, NextResponse } from 'next/server';
import type { ApiError, ApiResponse } from '@/types';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';

// AI-assisted: batch-fetches the authenticated user's owned quantity for a set of card IDs.
// Accepts ?ids=game:id1,game:id2,... (comma-separated, normalised card IDs).
// Returns a map of cardId → quantity for cards the user owns at least one of.
export async function GET(
  request: NextRequest
): Promise<NextResponse<ApiResponse<Record<string, number>> | ApiError>> {
  try {
    const idsParam = request.nextUrl.searchParams.get('ids');

    if (!idsParam || idsParam.trim().length === 0) {
      return NextResponse.json<ApiResponse<Record<string, number>>>({ data: {} });
    }

    const cardIds = idsParam
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);

    if (cardIds.length === 0) {
      return NextResponse.json<ApiResponse<Record<string, number>>>({ data: {} });
    }

    const supabase = await createSupabaseClient();
    const userId = await getAuthenticatedUserId(supabase);

    if (userId === null) {
      return NextResponse.json<ApiError>(
        { error: 'Unauthorized', message: 'You must be logged in.', statusCode: 401 },
        { status: 401 }
      );
    }

    const { data, error } = await supabase
      .from('UserCard')
      .select('card_id, quantity')
      .eq('user_id', userId)
      .in('card_id', cardIds);

    if (error) {
      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Failed to fetch card quantities.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    const result: Record<string, number> = {};
    for (const row of data ?? []) {
      result[row.card_id] = row.quantity;
    }

    return NextResponse.json<ApiResponse<Record<string, number>>>({ data: result });
  } catch {
    return NextResponse.json<ApiError>(
      {
        error: 'Internal Server Error',
        message: 'Something went wrong while fetching card quantities.',
        statusCode: 500,
      },
      { status: 500 }
    );
  }
}
