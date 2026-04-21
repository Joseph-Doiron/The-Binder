'use server';

// =============================================================================
// SERVER ACTION — createCollection
// =============================================================================
// Replaces the POST /api/collections route handler for form-based mutations.
// Called directly from CreateCollectionForm via useActionState — no fetch() needed.
// Calling revalidatePath('/dashboard') fixes the pre-existing issue where the
// collection list did not refresh after a successful creation.
// =============================================================================

// AI-assisted: creates a user-owned collection scoped to one game or all games; revalidates the dashboard cache
import { revalidatePath } from 'next/cache';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { createCollectionSchema } from '@/lib/schemas/collections';
import type { ActionState, CreateCollectionResponse } from '@/types';

type CollectionActionState = ActionState<CreateCollectionResponse>;

export async function createCollection(
  _prevState: CollectionActionState,
  formData: FormData
): Promise<CollectionActionState> {
  const supabase = await createSupabaseClient();
  const userId = await getAuthenticatedUserId(supabase);

  if (userId === null) {
    return { status: 'error', message: 'You must be signed in to create collections.' };
  }

  const rawName = formData.get('collectionName');
  const rawGame = formData.get('game');

  const parsed = createCollectionSchema.safeParse({
    collectionName: rawName,
    game: rawGame,
  });

  if (!parsed.success) {
    return {
      status: 'error',
      message: parsed.error.issues[0]?.message ?? 'Invalid input.',
    };
  }

  const { collectionName, game } = parsed.data;

  let gameId: number | null = null;

  if (game !== 'all') {
    const { data: gameRecord, error: gameError } = await supabase
      .from('Game')
      .select('game_id')
      .eq('api_slug', game)
      .single();

    if (gameError || !gameRecord) {
      return { status: 'error', message: 'Selected game is not configured.' };
    }

    gameId = gameRecord.game_id;
  }

  const { data: insertedCollection, error: insertError } = await supabase
    .from('Collection')
    .insert({
      user_id: userId,
      collection_name: collectionName,
      game_id: gameId,
      visibility: false,
      value: 0,
    })
    .select('collection_id, collection_name')
    .single();

  if (insertError || !insertedCollection) {
    console.error('[createCollection]', insertError);
    return { status: 'error', message: 'Failed to create collection. Please try again.' };
  }

  revalidatePath('/dashboard');
  return {
    status: 'success',
    data: {
      collectionId: insertedCollection.collection_id,
      collectionName: insertedCollection.collection_name,
      game,
    },
    message: `Collection "${insertedCollection.collection_name}" created.`,
  };
}
