// Domain: TCG types
// Card data shapes, TCG-specific enums, external API response types

/** A TCG game supported by the app (maps to the `Game` table). */
export interface Game {
  gameId: number;
  name: string;
  /** Slug used to select the correct API adapter — matches TcgGame. */
  apiSlug: TcgGame;
  createdAt: string;
}

/** The TCG games supported by the external card search adapters. */
export type TcgGame = 'yugioh' | 'pokemon' | 'mtg';

/**
 * A card identity record in the `Card` table.
 * card_id is the external API's own ID (e.g. Scryfall UUID or YGOPRODeck numeric ID as string).
 */
export interface Card {
  cardId: string;
  gameId: number;
  createdAt: string;
}

/**
 * A card returned from an external TCG API, normalised to a shared shape.
 * Each game adapter (lib/tcg-apis/) maps its raw API response to this type.
 */
export interface ExternalCard {
  /** Unique identifier from the source API (as a string). */
  id: string;
  name: string;
  game: TcgGame;
  /** Primary card type or supertype (e.g. "Effect Monster", "Pokémon", "Instant"). */
  type: string;
  description: string;
  imageUrl: string;
  /** Set / expansion name, if available. */
  setName?: string;
  /** Set code / series code, if available. */
  setCode?: string;
  /** Card number within the set, if available. */
  cardNumber?: string;
  /** Release date (YYYY-MM-DD), primarily available for MTG printings. */
  releasedAt?: string;
  /** Optional list of printings for this card, sorted newest to oldest. */
  printings?: ExternalCardPrinting[];
  /**
   * Game-specific extra attributes.
   * Yu-Gi-Oh!: { atk, def, level, race, attribute, frameType }
   * Pokémon: { hp, evolvesFrom, weaknesses, ... }
   * Magic: { manaCost, colors, power, toughness, ... }
   */
  attributes: Record<string, unknown>;
}

/** A lightweight card printing variant used in MTG versions selectors. */
export interface ExternalCardPrinting {
  id: string;
  name: string;
  imageUrl: string;
  setName?: string;
  setCode?: string;
  cardNumber?: string;
  releasedAt?: string;
}

/** Paginated external card search response used by infinite scroll. */
export interface PaginatedCardResponse {
  cards: ExternalCard[];
  hasMore: boolean;
}
