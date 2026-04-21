// Domain: Collection types
// Collections, collection items, missing cards, CSV export types

import type { TcgGame } from './tcg';

/**
 * A card as it appears within a specific collection (`CardCollection` table).
 * Stores the display metadata alongside the card identity.
 */
export interface CardCollection {
  cardId: string;
  collectionId: number;
  cardName: string | null;
  cardArt: string;
  cardSet: string | null;
  cardNumber: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * A user's total card inventory (`UserCard` table).
 * Tracks how many copies of a card a user physically owns.
 */
export interface UserCard {
  userId: number;
  cardId: string;
  quantity: number | null;
  createdAt: string;
}

/** A named collection of cards tracked by a user (`Collection` table). */
export interface Collection {
  collectionId: number;
  userId: number;
  collectionName: string;
  description: string | null;
  gameId: number | null;
  /** false = private, true = public */
  visibility: boolean;
  value: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * A wishlist entry or buy offer for a card (`Bounty` table).
 * price = null means wishlist only; price set means the user is willing to pay that amount.
 */
export interface Bounty {
  bountyId: number;
  userId: number | null;
  cardId: string | null;
  /** Offer price — null if this is a wishlist entry only. */
  price: number | null;
  notes: string | null;
  isFulfilled: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Lightweight collection option used in card search add-to-collection UI. */
export interface CollectionOption {
  collectionId: number;
  collectionName: string;
  gameId: number | null;
}

/** API payload returned after adding a card to a collection. */
export interface AddCardResponse {
  collectionId: number;
  cardId: string;
  quantity: number;
  added: true;
}

/** A card within a collection enriched with its TCG game type for detail lookups. */
export interface CollectionCardWithGame {
  card_id: string;
  card_name: string | null;
  card_art: string | null;
  card_set: string | null;
  card_number: string | null;
  notes: string | null;
  game: TcgGame;
  /** How many physical copies the user owns (from the UserCard table). Defaults to 1 when no UserCard row exists. */
  quantity: number;
}

/** Game scope options for collection creation: single game or all games. */
export type CreateCollectionGame = 'all' | TcgGame;

/** Payload for creating a new collection. */
export interface CreateCollectionPayload {
  collectionName: string;
  game: CreateCollectionGame;
}

/** Response after successfully creating a collection. */
export interface CreateCollectionResponse {
  collectionId: number;
  collectionName: string;
  game: CreateCollectionGame;
}
