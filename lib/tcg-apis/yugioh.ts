// =============================================================================
// SERVICE ADAPTER — Yu-Gi-Oh! (YGOPRODeck v7)
// =============================================================================
// Fetches card data from the free YGOPRODeck API (no API key required) and
// normalises the raw response to the shared ExternalCard type.
//
// Docs: https://db.ygoprodeck.com/api-guide/
// AI-assisted: normalisation logic maps YGOPRODeck v7 fields to ExternalCard
// =============================================================================

import type { ExternalCard, ExternalCardPrinting, PaginatedCardResponse } from '@/types';
import {
  yugiohApiSuccessSchema,
  yugiohApiErrorSchema,
  type YugiohApiError,
  type YugiohApiSuccess,
  type YugiohCardRaw,
} from '@/lib/schemas/external/yugioh';

const YUGIOH_API_BASE = 'https://db.ygoprodeck.com/api/v7';

// Maximum cards to return per search — keeps payloads small.
const RESULTS_PER_PAGE = 20;

// -----------------------------------------------------------------------------
// Normalisation
// -----------------------------------------------------------------------------

function normalise(raw: YugiohCardRaw): ExternalCard {
  const firstSet = raw.card_sets?.[0];
  const imageUrl = raw.card_images?.[0]?.image_url ?? '';

  // Build attributes object, omitting keys whose value is null or undefined.
  // Uses != null (loose inequality) to catch both null and undefined — necessary
  // because .nullish() in the Zod schema allows null from the YGOPRODeck API
  // (Spell/Trap cards have "atk": null, not absent) while the adapter expects
  // these keys to be fully absent when the card has no stats.
  const attributes: Record<string, unknown> = {};
  if (raw.race != null) attributes.race = raw.race;
  if (raw.attribute != null) attributes.attribute = raw.attribute;
  if (raw.atk != null) attributes.atk = raw.atk;
  if (raw.def != null) attributes.def = raw.def;
  if (raw.level != null) attributes.level = raw.level;
  if (raw.frameType != null) attributes.frameType = raw.frameType;

  // AI-assisted: map every set printing so users can select which specific print they own.
  // Rarity is included in setName because ExternalCardPrinting has no dedicated rarity field.
  const printings: ExternalCardPrinting[] = (raw.card_sets ?? []).map((set) => ({
    id: set.set_code,
    name: raw.name,
    imageUrl,
    setName: set.set_rarity ? `${set.set_name} (${set.set_rarity})` : set.set_name,
    setCode: set.set_code,
  }));

  return {
    id: String(raw.id),
    name: raw.name,
    game: 'yugioh',
    type: raw.type,
    description: raw.desc,
    imageUrl,
    setName: firstSet?.set_name,
    setCode: firstSet?.set_code,
    // YGOPRODeck uses the set_code as the card number (e.g. "LOB-EN001")
    cardNumber: firstSet?.set_code,
    attributes,
    ...(printings.length > 0 && { printings }),
  };
}

// -----------------------------------------------------------------------------
// Public API
// -----------------------------------------------------------------------------

/**
 * Search for Yu-Gi-Oh! cards by name using the YGOPRODeck v7 fuzzy-name search.
 *
 * @param query - Partial or full card name to search for.
 * @returns PaginatedCardResponse containing up to 20 normalised cards and hasMore metadata.
 * @throws On network failure or unexpected HTTP errors.
 */
export async function searchYugiohCards(query: string, page = 1): Promise<PaginatedCardResponse> {
  const offset = (page - 1) * RESULTS_PER_PAGE;
  const url = `${YUGIOH_API_BASE}/cardinfo.php?fname=${encodeURIComponent(query)}&num=${RESULTS_PER_PAGE}&offset=${offset}`;

  const response = await fetch(url);

  // YGOPRODeck returns 400 with an error JSON when no cards are found —
  // this is a valid "empty result" scenario, not an application error.
  if (!response.ok) {
    const rawError: unknown = await response.json();
    // AI-assisted: validates error response shape with Zod before reading .error field
    const errorParsed = yugiohApiErrorSchema.safeParse(rawError);
    if (errorParsed.success && errorParsed.data.error.toLowerCase().includes('no card')) {
      return { cards: [], hasMore: false };
    }
    const errorMsg = errorParsed.success ? errorParsed.data.error : String(rawError);
    throw new Error(`YGOPRODeck API error ${response.status}: ${errorMsg}`);
  }

  const rawBody: unknown = await response.json();
  // AI-assisted: validates success response shape with Zod before mapping
  const bodyParsed = yugiohApiSuccessSchema.safeParse(rawBody);
  if (!bodyParsed.success) {
    console.error('[yugioh] Unexpected API response shape:', bodyParsed.error.issues);
    return { cards: [], hasMore: false };
  }
  const body = bodyParsed.data;
  return {
    cards: body.data.map(normalise),
    hasMore: body.data.length === RESULTS_PER_PAGE,
  };
}

/**
 * Fetch full card details for a Yu-Gi-Oh! card by exact name.
 * Returns the complete raw YGOPRODeck response including card_sets and card_prices.
 *
 * AI-assisted: fetches the full YGOPRODeck card object for the card detail modal
 */
export async function getYugiohCardByName(
  cardName: string
): Promise<Record<string, unknown> | null> {
  const safeName = cardName.trim();
  if (safeName.length === 0) return null;

  const url = `${YUGIOH_API_BASE}/cardinfo.php?name=${encodeURIComponent(safeName)}`;

  try {
    const response = await fetch(url);

    if (!response.ok) {
      const body: YugiohApiError = await response.json();
      if (typeof body.error === 'string' && body.error.toLowerCase().includes('no card')) {
        return null;
      }
      throw new Error(`YGOPRODeck API error ${response.status}: ${body.error}`);
    }

    const body: YugiohApiSuccess = await response.json();
    if (!body.data || body.data.length === 0) return null;

    // Return the first (exact match) card as a plain object
    return body.data[0] as unknown as Record<string, unknown>;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`Failed to fetch Yu-Gi-Oh! card detail for "${cardName}":`, errorMessage);
    throw error;
  }
}
