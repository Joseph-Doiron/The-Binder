import { NextRequest, NextResponse } from 'next/server';
import type { ApiError, ApiResponse, CollectionOption } from '@/types';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { deleteCollectionSchema } from '@/lib/schemas/collections';

// Note: collection creation is handled by the createCollection Server Action
//       in app/actions/collections.ts — no POST route handler is needed.

interface DeleteCollectionResponse {
  collectionId: number;
  deleted: true;
}

interface DeleteCollectionResponse {
  collectionId: number;
  deleted: true;
}

// AI-assisted: returns authenticated user's collections for add-to-collection UI
export async function GET(): Promise<NextResponse<ApiResponse<CollectionOption[]> | ApiError>> {
  try {
    const supabase = await createSupabaseClient();

    const userId = await getAuthenticatedUserId(supabase);

    if (userId === null) {
      return NextResponse.json<ApiError>(
        {
          error: 'Unauthorized',
          message: 'You must be logged in to view collections with a valid profile.',
          statusCode: 401,
        },
        { status: 401 }
      );
    }

    const { data: collections, error: collectionError } = await supabase
      .from('Collection')
      .select('collection_id, collection_name, game_id')
      .eq('user_id', userId)
      .order('collection_name', { ascending: true });

    if (collectionError) {
      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Failed to load collections.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    const result: CollectionOption[] = (collections ?? []).map((collection) => ({
      collectionId: collection.collection_id,
      collectionName: collection.collection_name,
      gameId: collection.game_id,
    }));

    return NextResponse.json<ApiResponse<CollectionOption[]>>({ data: result });
  } catch {
    return NextResponse.json<ApiError>(
      {
        error: 'Internal Server Error',
        message: 'Something went wrong while loading collections.',
        statusCode: 500,
      },
      { status: 500 }
    );
  }
}

// AI-assisted: deletes a user-owned collection after validating ownership and payload.
export async function DELETE(
  request: NextRequest
): Promise<NextResponse<ApiResponse<DeleteCollectionResponse> | ApiError>> {
  try {
    const body: unknown = await request.json();
    const parsed = deleteCollectionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message:
            parsed.error.issues[0]?.message ??
            'Invalid payload. Provide a positive integer collectionId.',
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    const supabase = await createSupabaseClient();
    const userId = await getAuthenticatedUserId(supabase);

    if (userId === null) {
      return NextResponse.json<ApiError>(
        {
          error: 'Unauthorized',
          message: 'You must be logged in to delete collections with a valid profile.',
          statusCode: 401,
        },
        { status: 401 }
      );
    }

    const { collectionId } = parsed.data;

    const { data: existingCollection, error: collectionLookupError } = await supabase
      .from('Collection')
      .select('collection_id')
      .eq('collection_id', collectionId)
      .eq('user_id', userId)
      .maybeSingle();

    if (collectionLookupError) {
      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Failed to verify collection ownership.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    if (!existingCollection) {
      return NextResponse.json<ApiError>(
        {
          error: 'Not Found',
          message: 'Collection not found for this user.',
          statusCode: 404,
        },
        { status: 404 }
      );
    }

    const { error: deleteCardsError } = await supabase
      .from('CardCollection')
      .delete()
      .eq('collection_id', collectionId);

    if (deleteCardsError) {
      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Failed to remove cards from the selected collection.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    const { error: deleteCollectionError } = await supabase
      .from('Collection')
      .delete()
      .eq('collection_id', collectionId)
      .eq('user_id', userId);

    if (deleteCollectionError) {
      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Failed to delete collection.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    return NextResponse.json<ApiResponse<DeleteCollectionResponse>>({
      data: {
        collectionId,
        deleted: true,
      },
      message: 'Collection deleted successfully.',
    });
  } catch {
    return NextResponse.json<ApiError>(
      {
        error: 'Internal Server Error',
        message: 'Something went wrong while deleting a collection.',
        statusCode: 500,
      },
      { status: 500 }
    );
  }
}
