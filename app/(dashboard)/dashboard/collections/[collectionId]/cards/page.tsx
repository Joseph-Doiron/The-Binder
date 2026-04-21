import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import type { CollectionCardWithGame } from '@/types';
import { GAME_SLUG_BY_ID } from '@/lib/collections/gameIds';
import CollectionCardGrid from '@/components/collection/CollectionCardGrid';

export const metadata: Metadata = {
  title: 'Collection',
  description: 'View all cards in your collection.',
};

interface PageProps {
  params: Promise<{ collectionId: string }>;
}

export default async function CollectionPage({ params }: PageProps) {
  const { collectionId } = await params;
  const numericId = Number(collectionId);

  if (!Number.isInteger(numericId) || numericId <= 0) {
    redirect('/');
  }

  const supabase = await createSupabaseClient();
  const userId = await getAuthenticatedUserId(supabase);

  if (userId === null) {
    redirect('/login');
  }

  // Fetch collection metadata
  const { data: collection, error: collectionError } = await supabase
    .from('Collection')
    .select('collection_id, collection_name, game_id')
    .eq('collection_id', numericId)
    .eq('user_id', userId)
    .single();

  if (collectionError || !collection) {
    redirect('/');
  }

  // Fetch all cards with game_id from the Card table join
  const { data: cardRows, error: cardsError } = await supabase
    .from('CardCollection')
    .select('card_id, card_name, card_art, card_set, card_number, notes, Card!inner(game_id)')
    .eq('collection_id', numericId)
    .order('card_name', { ascending: true });

  if (cardsError) {
    return (
      <div className="px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <Link
            href="/"
            className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M19 12H5" />
              <path d="m12 19-7-7 7-7" />
            </svg>
            Back to Collections
          </Link>
          <h1 className="mb-6 text-3xl font-bold text-foreground">{collection.collection_name}</h1>
          <section className="rounded-xl border border-border bg-background p-8 text-center">
            <p className="text-lg font-semibold text-foreground">Failed to load cards</p>
            <p className="mt-2 text-sm text-muted-foreground">
              There was a problem fetching your cards. Please try again later.
            </p>
          </section>
        </div>
      </div>
    );
  }

  // Fetch UserCard quantities so thumbnails can show how many copies are owned
  const cardIds = (cardRows ?? []).map((r) => r.card_id);
  const quantityMap = new Map<string, number>();
  if (cardIds.length > 0) {
    const { data: userCards } = await supabase
      .from('UserCard')
      .select('card_id, quantity')
      .eq('user_id', userId)
      .in('card_id', cardIds);
    for (const uc of userCards ?? []) {
      quantityMap.set(uc.card_id, uc.quantity ?? 1);
    }
  }

  const cards: CollectionCardWithGame[] = (cardRows ?? []).map((row) => {
    const cardData = row.Card as unknown as { game_id: number };
    const gameSlug = GAME_SLUG_BY_ID[cardData.game_id] ?? 'mtg';

    return {
      card_id: row.card_id,
      card_name: row.card_name,
      card_art: row.card_art,
      card_set: row.card_set,
      card_number: row.card_number,
      notes: row.notes,
      game: gameSlug,
      quantity: quantityMap.get(row.card_id) ?? 1,
    };
  });

  return (
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        {/* Back button */}
        <Link
          href="/"
          className="mb-4 inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M19 12H5" />
            <path d="m12 19-7-7 7-7" />
          </svg>
          Back to Collections
        </Link>

        {/* Collection header */}
        <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-bold text-foreground sm:text-3xl">
            {collection.collection_name}
          </h1>
          <Link
            href="/cards/search"
            className="shrink-0 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 sm:whitespace-nowrap"
          >
            Add New Cards
          </Link>
        </div>

        {cards.length === 0 ? (
          <section className="mt-8 rounded-xl border border-border bg-background p-8 text-center">
            <p className="text-lg text-muted-foreground">You haven&apos;t added any cards!</p>
            <Link
              href="/cards/search"
              className="mt-5 inline-block rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Add Cards
            </Link>
          </section>
        ) : (
          <div className="mt-6">
            <p className="mb-4 text-sm text-muted-foreground">
              {cards.length} {cards.length === 1 ? 'card' : 'cards'}
            </p>
            <CollectionCardGrid cards={cards} collectionId={numericId} />
          </div>
        )}
      </div>
    </div>
  );
}
