import { NextRequest, NextResponse } from 'next/server';
import type { ApiError, ApiResponse, TcgGame } from '@/types';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import {
  addCardToCollectionSchema,
  deleteCardFromCollectionSchema,
  updateCardQuantitySchema,
} from '@/lib/schemas/collections';

interface AddCardPayload {
  card: {
    id: string;
    name: string;
    game: TcgGame;
    imageUrl?: string;
    setName?: string;
    cardNumber?: string;
  };
  quantity?: number;
  notes?: string;
}

interface AddCardResponse {
  collectionId: number;
  cardId: string;
  quantity: number;
  added: true;
}

interface RouteContext {
  params: Promise<{ collectionId: string }>;
}

const GAME_NAME_BY_SLUG: Record<TcgGame, string> = {
  mtg: 'Magic: The Gathering',
  yugioh: 'Yu-Gi-Oh!',
  pokemon: 'Pokemon',
};

// AI-assisted: validates ownership and performs deterministic insert/update
// flows for Card, CardCollection, and UserCard add-to-collection behavior.

function normalizeCardId(game: TcgGame, externalCardId: string): string {
  const trimmed = externalCardId.trim();
  return trimmed.startsWith(`${game}:`) ? trimmed : `${game}:${trimmed}`;
}

// AI-assisted: validates ownership and performs deterministic insert/update
// flows for Card, CardCollection, and UserCard add-to-collection behavior.
export async function POST(
  request: NextRequest,
  context: RouteContext
): Promise<NextResponse<ApiResponse<AddCardResponse> | ApiError>> {
  try {
    const { collectionId } = await context.params;
    const numericCollectionId = Number(collectionId);

    if (!Number.isInteger(numericCollectionId) || numericCollectionId <= 0) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message: 'collectionId must be a positive integer.',
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    const payload = (await request.json()) as unknown;

    // AI-assisted: validates add-card payload with Zod (replaces isValidPayload guard)
    const parsed = addCardToCollectionSchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message:
            parsed.error.issues[0]?.message ??
            'Invalid payload. Provide card details and a quantity greater than 0.',
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    const parsedPayload = parsed.data;
    const quantityToAdd = parsedPayload.quantity ?? 1;
    const supabase = await createSupabaseClient();

    const userId = await getAuthenticatedUserId(supabase);

    if (userId === null) {
      return NextResponse.json<ApiError>(
        {
          error: 'Unauthorized',
          message: 'You must be logged in to add cards with a valid profile.',
          statusCode: 401,
        },
        { status: 401 }
      );
    }

    const { data: collection, error: collectionError } = await supabase
      .from('Collection')
      .select('collection_id, user_id, game_id')
      .eq('collection_id', numericCollectionId)
      .eq('user_id', userId)
      .single();

    if (collectionError || !collection) {
      return NextResponse.json<ApiError>(
        {
          error: 'Not Found',
          message: 'Collection not found for this user.',
          statusCode: 404,
        },
        { status: 404 }
      );
    }

    const { data: game, error: gameError } = await supabase
      .from('Game')
      .select('game_id')
      .eq('api_slug', parsedPayload.card.game)
      .single();

    if (gameError || !game) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message: `Game '${GAME_NAME_BY_SLUG[parsedPayload.card.game]}' is not configured in the database.`,
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    if (collection.game_id !== null && collection.game_id !== game.game_id) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message: 'Card game does not match the target collection game.',
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    const normalizedCardId = normalizeCardId(parsedPayload.card.game, parsedPayload.card.id);

    const { data: existingCard, error: existingCardError } = await supabase
      .from('Card')
      .select('card_id')
      .eq('card_id', normalizedCardId)
      .maybeSingle();

    if (existingCardError) {
      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Failed to check existing card record.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    if (!existingCard) {
      const { error: cardInsertError } = await supabase
        .from('Card')
        .insert({ card_id: normalizedCardId, game_id: game.game_id });

      if (cardInsertError) {
        return NextResponse.json<ApiError>(
          {
            error: 'Internal Server Error',
            message: 'Failed to create or load card record.',
            statusCode: 500,
          },
          { status: 500 }
        );
      }
    }

    const { data: existingCollectionCard, error: collectionCardReadError } = await supabase
      .from('CardCollection')
      .select('card_id')
      .eq('card_id', normalizedCardId)
      .eq('collection_id', numericCollectionId)
      .maybeSingle();

    if (collectionCardReadError) {
      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Failed to check existing collection card.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    if (existingCollectionCard) {
      const { error: cardCollectionUpdateError } = await supabase
        .from('CardCollection')
        .update({
          card_name: parsedPayload.card.name,
          card_art: parsedPayload.card.imageUrl ?? '',
          card_set: parsedPayload.card.setName ?? null,
          card_number: parsedPayload.card.cardNumber ?? null,
          notes: parsedPayload.notes ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq('card_id', normalizedCardId)
        .eq('collection_id', numericCollectionId);

      if (cardCollectionUpdateError) {
        return NextResponse.json<ApiError>(
          {
            error: 'Internal Server Error',
            message: 'Failed to update card entry in the selected collection.',
            statusCode: 500,
          },
          { status: 500 }
        );
      }
    } else {
      const { error: cardCollectionInsertError } = await supabase.from('CardCollection').insert({
        card_id: normalizedCardId,
        collection_id: numericCollectionId,
        card_name: parsedPayload.card.name,
        card_art: parsedPayload.card.imageUrl ?? '',
        card_set: parsedPayload.card.setName ?? null,
        card_number: parsedPayload.card.cardNumber ?? null,
        notes: parsedPayload.notes ?? null,
        updated_at: new Date().toISOString(),
      });

      if (cardCollectionInsertError) {
        return NextResponse.json<ApiError>(
          {
            error: 'Internal Server Error',
            message: 'Failed to add card to the selected collection.',
            statusCode: 500,
          },
          { status: 500 }
        );
      }
    }

    const { data: existingUserCard, error: userCardReadError } = await supabase
      .from('UserCard')
      .select('quantity')
      .eq('user_id', userId)
      .eq('card_id', normalizedCardId)
      .maybeSingle();

    if (userCardReadError) {
      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Failed to load user inventory for this card.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    const existingQuantity = existingUserCard?.quantity ?? 0;
    const nextQuantity = existingQuantity + quantityToAdd;

    if (existingUserCard) {
      const { error: userCardUpdateError } = await supabase
        .from('UserCard')
        .update({ quantity: nextQuantity })
        .eq('user_id', userId)
        .eq('card_id', normalizedCardId);

      if (userCardUpdateError) {
        return NextResponse.json<ApiError>(
          {
            error: 'Internal Server Error',
            message: 'Failed to update user inventory for this card.',
            statusCode: 500,
          },
          { status: 500 }
        );
      }
    } else {
      const { error: userCardInsertError } = await supabase.from('UserCard').insert({
        user_id: userId,
        card_id: normalizedCardId,
        quantity: nextQuantity,
      });

      if (userCardInsertError) {
        return NextResponse.json<ApiError>(
          {
            error: 'Internal Server Error',
            message: 'Failed to create user inventory entry for this card.',
            statusCode: 500,
          },
          { status: 500 }
        );
      }
    }

    return NextResponse.json<ApiResponse<AddCardResponse>>({
      data: {
        collectionId: numericCollectionId,
        cardId: normalizedCardId,
        quantity: nextQuantity,
        added: true,
      },
    });
  } catch {
    return NextResponse.json<ApiError>(
      {
        error: 'Internal Server Error',
        message: 'Something went wrong while adding the card to a collection.',
        statusCode: 500,
      },
      { status: 500 }
    );
  }
}

interface RemoveCardResponse {
  removed: true;
}

// AI-assisted: removes a card from a collection by deleting the CardCollection row
export async function DELETE(
  request: NextRequest,
  context: RouteContext
): Promise<NextResponse<ApiResponse<RemoveCardResponse> | ApiError>> {
  try {
    const { collectionId } = await context.params;
    const numericCollectionId = Number(collectionId);

    if (!Number.isInteger(numericCollectionId) || numericCollectionId <= 0) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message: 'collectionId must be a positive integer.',
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return NextResponse.json<ApiError>(
        { error: 'Bad Request', message: 'Request body is not valid JSON.', statusCode: 400 },
        { status: 400 }
      );
    }

    // AI-assisted: validates delete-card body with Zod
    const parsed = deleteCardFromCollectionSchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message: parsed.error.issues[0]?.message ?? 'cardId is required.',
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    const cardId = parsed.data.cardId;

    const supabase = await createSupabaseClient();
    const userId = await getAuthenticatedUserId(supabase);

    if (userId === null) {
      return NextResponse.json<ApiError>(
        { error: 'Unauthorized', message: 'You must be logged in.', statusCode: 401 },
        { status: 401 }
      );
    }

    // Verify collection belongs to authenticated user
    const { data: collection, error: collectionError } = await supabase
      .from('Collection')
      .select('collection_id')
      .eq('collection_id', numericCollectionId)
      .eq('user_id', userId)
      .single();

    if (collectionError || !collection) {
      return NextResponse.json<ApiError>(
        { error: 'Not Found', message: 'Collection not found for this user.', statusCode: 404 },
        { status: 404 }
      );
    }

    // Verify the card exists in this collection before attempting to delete
    const { data: existingCard } = await supabase
      .from('CardCollection')
      .select('card_id')
      .eq('card_id', cardId)
      .eq('collection_id', numericCollectionId)
      .maybeSingle();

    if (!existingCard) {
      return NextResponse.json<ApiError>(
        { error: 'Not Found', message: 'Card not found in this collection.', statusCode: 404 },
        { status: 404 }
      );
    }

    const { error: deleteError } = await supabase
      .from('CardCollection')
      .delete()
      .eq('card_id', cardId)
      .eq('collection_id', numericCollectionId);

    if (deleteError) {
      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Failed to remove card from collection.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    return NextResponse.json<ApiResponse<RemoveCardResponse>>({ data: { removed: true } });
  } catch {
    return NextResponse.json<ApiError>(
      {
        error: 'Internal Server Error',
        message: 'Something went wrong while removing the card.',
        statusCode: 500,
      },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// PATCH — Update owned quantity for a card in a collection
// ---------------------------------------------------------------------------

interface UpdateQuantityPayload {
  cardId: string;
  quantity: number;
}

interface UpdateQuantityResponse {
  cardId: string;
  quantity: number;
}

// AI-assisted: PATCH handler sets the UserCard quantity for a card the user owns in a given collection
export async function PATCH(
  request: NextRequest,
  context: RouteContext
): Promise<NextResponse<ApiResponse<UpdateQuantityResponse> | ApiError>> {
  try {
    const { collectionId } = await context.params;
    const numericCollectionId = Number(collectionId);

    if (!Number.isInteger(numericCollectionId) || numericCollectionId <= 0) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message: 'collectionId must be a positive integer.',
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return NextResponse.json<ApiError>(
        { error: 'Bad Request', message: 'Request body is not valid JSON.', statusCode: 400 },
        { status: 400 }
      );
    }

    // AI-assisted: validates update-quantity body with Zod
    const parsed = updateCardQuantitySchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message:
            parsed.error.issues[0]?.message ??
            'Provide a non-empty cardId and a quantity greater than 0.',
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    const { cardId, quantity } = parsed.data;

    const supabase = await createSupabaseClient();
    const userId = await getAuthenticatedUserId(supabase);

    if (userId === null) {
      return NextResponse.json<ApiError>(
        { error: 'Unauthorized', message: 'You must be logged in.', statusCode: 401 },
        { status: 401 }
      );
    }

    // Verify collection belongs to authenticated user
    const { data: collection, error: collectionError } = await supabase
      .from('Collection')
      .select('collection_id')
      .eq('collection_id', numericCollectionId)
      .eq('user_id', userId)
      .single();

    if (collectionError || !collection) {
      return NextResponse.json<ApiError>(
        { error: 'Not Found', message: 'Collection not found for this user.', statusCode: 404 },
        { status: 404 }
      );
    }

    // Verify card belongs to this collection
    const { data: cardCollectionRow } = await supabase
      .from('CardCollection')
      .select('card_id')
      .eq('card_id', cardId)
      .eq('collection_id', numericCollectionId)
      .maybeSingle();

    if (!cardCollectionRow) {
      return NextResponse.json<ApiError>(
        {
          error: 'Not Found',
          message: 'Card not found in this collection.',
          statusCode: 404,
        },
        { status: 404 }
      );
    }

    const { error: upsertError } = await supabase
      .from('UserCard')
      .upsert({ user_id: userId, card_id: cardId, quantity });

    if (upsertError) {
      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Failed to update card quantity.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    return NextResponse.json<ApiResponse<UpdateQuantityResponse>>({
      data: { cardId, quantity },
    });
  } catch {
    return NextResponse.json<ApiError>(
      {
        error: 'Internal Server Error',
        message: 'Something went wrong while updating quantity.',
        statusCode: 500,
      },
      { status: 500 }
    );
  }
}
