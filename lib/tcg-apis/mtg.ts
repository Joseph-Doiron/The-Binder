// =============================================================================
// SERVICE ADAPTER — Magic: The Gathering (Scryfall)
// =============================================================================
// Fetches card data from the free Scryfall API (no API key required) and
// normalises the raw response to the shared ExternalCard type.
//
// Docs: https://scryfall.com/docs/api/cards/search
// AI-assisted: normalisation logic maps Scryfall fields to ExternalCard
// =============================================================================

import type { ExternalCard, ExternalCardPrinting, PaginatedCardResponse } from '@/types';
import { scryfallSearchResponseSchema } from '@/lib/schemas/external/mtg';

const SCRYFALL_API_BASE = 'https://api.scryfall.com';

// Maximum cards to return per search — keeps payloads small.
const RESULTS_PER_PAGE = 20;
const SCRYFALL_PAGE_SIZE = 175;

// -----------------------------------------------------------------------------
// Internal raw-response types (not exported — this module owns the contract)
// -----------------------------------------------------------------------------

interface ScryfallImageUris {
  normal?: string;
  small?: string;
  png?: string;
  art_crop?: string;
  border_crop?: string;
}

interface ScryfallCard {
  id: string;
  name: string;
  // Absent on reversible/double-faced cards — falls back to card_faces[0].type_line
  type_line?: string;
  oracle_text?: string;
  mana_cost?: string;
  colors?: string[];
  power?: string;
  toughness?: string;
  loyalty?: string;
  cmc?: number;
  collector_number: string;
  set: string;
  set_name: string;
  released_at?: string;
  image_uris?: ScryfallImageUris;
  card_faces?: Array<{
    type_line?: string;
    image_uris?: ScryfallImageUris;
  }>;
}

interface ScryfallSearchResponse {
  object: string;
  total_cards: number;
  has_more: boolean;
  next_page?: string;
  data: ScryfallCard[];
}

// -----------------------------------------------------------------------------
// Normalisation
// -----------------------------------------------------------------------------

function normalise(raw: ScryfallCard): ExternalCard {
  // Build attributes object, omitting keys whose value is undefined
  const attributes: Record<string, unknown> = {};
  if (raw.mana_cost !== undefined) attributes.manaCost = raw.mana_cost;
  if (raw.colors !== undefined) attributes.colors = raw.colors;
  if (raw.power !== undefined) attributes.power = raw.power;
  if (raw.toughness !== undefined) attributes.toughness = raw.toughness;
  if (raw.loyalty !== undefined) attributes.loyalty = raw.loyalty;
  if (raw.cmc !== undefined) attributes.cmc = raw.cmc;

  const fallbackFaceImage = raw.card_faces?.find((face) => face.image_uris?.normal)?.image_uris
    ?.normal;
  // AI-assisted: reversible/double-faced cards omit top-level type_line — fall back to first face
  const typeLine = raw.type_line ?? raw.card_faces?.[0]?.type_line ?? '';

  return {
    id: raw.id,
    name: raw.name,
    game: 'mtg',
    type: typeLine,
    description: raw.oracle_text ?? '',
    imageUrl: raw.image_uris?.normal ?? fallbackFaceImage ?? '',
    setName: raw.set_name,
    setCode: raw.set,
    cardNumber: raw.collector_number,
    releasedAt: raw.released_at,
    attributes,
  };
}

function comparePrintingsNewestFirst(left: ExternalCard, right: ExternalCard): number {
  const leftTimestamp = left.releasedAt ? Date.parse(left.releasedAt) : Number.NaN;
  const rightTimestamp = right.releasedAt ? Date.parse(right.releasedAt) : Number.NaN;

  const leftHasDate = Number.isFinite(leftTimestamp);
  const rightHasDate = Number.isFinite(rightTimestamp);

  if (leftHasDate && rightHasDate && leftTimestamp !== rightTimestamp) {
    return rightTimestamp - leftTimestamp;
  }

  if (leftHasDate !== rightHasDate) {
    return leftHasDate ? -1 : 1;
  }

  if (left.setCode !== right.setCode) {
    return (right.setCode ?? '').localeCompare(left.setCode ?? '');
  }

  return right.id.localeCompare(left.id);
}

async function fetchScryfallSearch(url: string): Promise<ScryfallSearchResponse> {
  const response = await fetch(url);

  if (!response.ok) {
    if (response.status === 404) {
      return {
        object: 'list',
        total_cards: 0,
        has_more: false,
        data: [],
      };
    }

    throw new Error(`Scryfall API returned ${response.status} ${response.statusText}`);
  }

  const rawJson: unknown = await response.json();
  // AI-assisted: validates Scryfall API response shape with Zod before mapping
  const parsed = scryfallSearchResponseSchema.safeParse(rawJson);
  if (!parsed.success) {
    console.error('[mtg] Unexpected Scryfall API response shape:', parsed.error.issues);
    return { object: 'list', total_cards: 0, has_more: false, data: [] };
  }
  return parsed.data;
}

// -----------------------------------------------------------------------------
// Public API
// -----------------------------------------------------------------------------

/**
 * Search for Magic: The Gathering cards by name using Scryfall's full-text search.
 *
 * @param query - Card name or partial name to search for.
 * @returns PaginatedCardResponse containing up to 20 normalised cards and hasMore metadata.
 * @throws On network failure or unexpected HTTP errors.
 */
export async function searchMtgCards(query: string, page = 1): Promise<PaginatedCardResponse> {
  // AI-assisted: unique=prints&order=name returns every printing of every matching card,
  // with all printings of the same card adjacent. One request per page gives us complete
  // printing data inline — no separate per-card requests, no Scryfall rate limits.
  const url = `${SCRYFALL_API_BASE}/cards/search?q=name:${encodeURIComponent(query)}&unique=prints&order=name&page=${page}`;

  try {
    const data = await fetchScryfallSearch(url);
    const rawCards = data.data.map(normalise);

    // Group adjacent same-name cards into one ExternalCard with printings[]
    const grouped = new Map<string, ExternalCard[]>();
    for (const card of rawCards) {
      const group = grouped.get(card.name);
      if (group) {
        group.push(card);
      } else {
        grouped.set(card.name, [card]);
      }
    }

    // For each unique name: sort newest-first, use newest as primary, rest as printings[]
    const cards: ExternalCard[] = [];
    for (const group of grouped.values()) {
      const sorted = [...group].sort(comparePrintingsNewestFirst);
      const primary: ExternalCard = {
        ...sorted[0],
        printings: sorted.map((p) => ({
          id: p.id,
          name: p.name,
          imageUrl: p.imageUrl,
          setName: p.setName,
          setCode: p.setCode,
          cardNumber: p.cardNumber,
          releasedAt: p.releasedAt,
        })),
      };
      cards.push(primary);
    }

    return { cards, hasMore: data.has_more };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`Failed to search MTG cards for "${query}":`, errorMessage);
    throw error;
  }
}

/**
 * Fetch all printings for a specific MTG card name.
 * Uses exact-name search and sorts newest-to-oldest for version selectors.
 */
export async function getMtgPrintingsByExactName(
  cardName: string
): Promise<ExternalCardPrinting[]> {
  const safeName = cardName.trim();
  if (safeName.length === 0) {
    return [];
  }

  const escapedName = safeName.replaceAll('"', '\\"');
  const query = `!"${escapedName}"`;
  const url = `${SCRYFALL_API_BASE}/cards/search?q=${encodeURIComponent(query)}&unique=prints&order=released&dir=desc`;

  try {
    const data = await fetchScryfallSearch(url);
    const cards = data.data.map(normalise).filter((card) => card.name === safeName);
    return cards.sort(comparePrintingsNewestFirst).map((card) => ({
      id: card.id,
      name: card.name,
      imageUrl: card.imageUrl,
      setName: card.setName,
      setCode: card.setCode,
      cardNumber: card.cardNumber,
      releasedAt: card.releasedAt,
    }));
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`Failed to fetch MTG printings for "${cardName}":`, errorMessage);
    throw error;
  }
}

/**
 * Fetch full card details for a Magic card by name using Scryfall's named endpoint.
 * Returns the complete raw Scryfall response including prices, legalities, etc.
 *
 * AI-assisted: fetches the full Scryfall card object for the card detail modal
 */
export async function getMtgCardByName(cardName: string): Promise<Record<string, unknown> | null> {
  const safeName = cardName.trim();
  if (safeName.length === 0) return null;

  const url = `${SCRYFALL_API_BASE}/cards/named?fuzzy=${encodeURIComponent(safeName)}`;

  try {
    const response = await fetch(url);

    if (!response.ok) {
      if (response.status === 404) return null;
      throw new Error(`Scryfall API returned ${response.status} ${response.statusText}`);
    }

    return (await response.json()) as Record<string, unknown>;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`Failed to fetch MTG card detail for "${cardName}":`, errorMessage);
    throw error;
  }
}
