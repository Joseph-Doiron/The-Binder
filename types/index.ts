// =============================================================================
// SHARED TYPE DEFINITIONS
// =============================================================================
// Place your shared TypeScript types and interfaces in this file.
// Types that are used across multiple components or pages belong here.
//
// Types specific to a single component can stay in that component's file.
// =============================================================================

// -----------------------------------------------------------------------------
// Domain Types
// -----------------------------------------------------------------------------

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

/** A user profile record (`User` table — linked to auth.users via auth_user_id). */
export interface UserProfile {
  userId: number;
  /** UUID from auth.users — use this to link Supabase auth to this profile. */
  authUserId: string;
  username: string;
  email: string;
  role: UserRole;
  stripeCustomerId: string | null;
  profilePictureUrl: string | null;
  createdAt: string;
}

export type UserRole = 'user' | 'admin';

/** A subscription record for a user (`Subscription` table). */
export interface Subscription {
  subscriptionId: number;
  userId: number;
  /** null for promo-code subscriptions that were not created via Stripe. */
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  currentPeriodEnd: string | null;
  createdAt: string;
  updatedAt: string;
}

// AI-assisted: defines subscription tiers for freemium feature gating across the app
/** Subscription tier for freemium feature gating. */
export type SubscriptionTier = 'free' | 'premium' | 'premium_plus';

export type SubscriptionStatus = 'active' | 'cancelled' | 'past_due' | 'trialing' | 'incomplete';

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

/** Lightweight collection option used in card search add-to-collection UI. */
export interface CollectionOption {
  collectionId: number;
  collectionName: string;
  gameId: number | null;
}

/** Enriched collection summary used by the dashboard All Collections grid view. */
export interface DashboardCollectionSummary {
  collectionId: number;
  collectionName: string;
  /** Name of the game this collection is restricted to, or null for all-games collections. */
  gameName: string | null;
  /** Total number of cards in this collection. */
  cardCount: number;
}

/** API payload returned after adding a card to a collection. */
export interface AddCardResponse {
  collectionId: number;
  cardId: string;
  quantity: number;
  added: true;
}

// -----------------------------------------------------------------------------
// Collection View Types
// -----------------------------------------------------------------------------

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

// -----------------------------------------------------------------------------
// Collection Creation Types
// -----------------------------------------------------------------------------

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

// -----------------------------------------------------------------------------
// GleamVision AI Service Types
// -----------------------------------------------------------------------------

/** A single card match returned by the GleamVision /identify endpoint. */
export interface GleamVisionMatch {
  card_id: string;
  score: number;
  name: string;
  set_id: string;
  number: string;
  supertype: string;
  subtypes: string[];
  rarity: string;
  types: string[];
  images: {
    small: string;
    large: string;
  };
}

/** Full response shape from the GleamVision POST /identify endpoint. */
export interface GleamVisionIdentifyResult {
  success: boolean;
  card_detected: boolean;
  confident: boolean;
  top_matches: GleamVisionMatch[];
  message: string;
}

/** A single card detection entry from the GleamVision POST /identify_multi endpoint. */
export interface GleamVisionMultiCard {
  /** Bounding box in the original image: [x, y, width, height] in pixels. */
  bbox: [number, number, number, number];
  confident: boolean;
  top_matches: GleamVisionMatch[];
  /** Base64-encoded JPEG crop of the detected card region. Use as `data:image/jpeg;base64,<crop_b64>`. */
  crop_b64: string;
}

/** Full response shape from the GleamVision POST /identify_multi endpoint. */
export interface GleamVisionMultiResult {
  success: boolean;
  cards_found: number;
  cards: GleamVisionMultiCard[];
}

/**
 * A card result from the GleamVision GET /cards endpoint.
 * Same shape as GleamVisionMatch but without a similarity score.
 */
export interface GleamVisionCardResult {
  card_id: string;
  name: string;
  set_id: string;
  number: string;
  supertype: string;
  subtypes: string[];
  rarity: string;
  types: string[];
  images: {
    small: string;
    large: string;
  };
}

// -----------------------------------------------------------------------------
// AI Usage Types
// -----------------------------------------------------------------------------

/** A monthly AI identification usage record per user (`AiUsage` table). */
export interface AiUsage {
  usageId: number;
  userId: number;
  /** First day of the month this record covers (YYYY-MM-01). */
  month: string;
  count: number;
  createdAt: string;
  updatedAt: string;
}

// -----------------------------------------------------------------------------
// API Response Types
// -----------------------------------------------------------------------------

/**
 * Standard API response wrapper.
 * Use this pattern to keep your API responses consistent.
 */
export interface ApiResponse<T> {
  data: T;
  message?: string;
}

/**
 * Standard API error response.
 */
export interface ApiError {
  error: string;
  message: string;
  statusCode: number;
}

/**
 * Server Action state shape — compatible with React 19 useActionState.
 * Return this type from every Server Action so form components can consume
 * status, optional error/success message, and optional typed result data.
 */
export interface ActionState<T = void> {
  status: 'idle' | 'success' | 'error';
  message?: string;
  data?: T;
}

// -----------------------------------------------------------------------------
// Promo Code Types
// -----------------------------------------------------------------------------

/** A promotional code record — matches the `promo_codes` DB row shape. */
export interface PromoCode {
  id: number;
  code: string;
  is_active: boolean;
  expires_at: string;
  description: string | null;
  created_at: string;
}

/** A promo code redemption record — matches the `promo_code_redemptions` DB row shape. */
export interface PromoCodeRedemption {
  id: number;
  promo_code_id: number;
  user_id: number;
  redeemed_at: string;
}

// -----------------------------------------------------------------------------
// UI Types
// -----------------------------------------------------------------------------

/** The user's current UI theme preference. */
export type Theme = 'light' | 'dark';
