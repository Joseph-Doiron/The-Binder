// =============================================================================
// SERVICE ADAPTER — Pokémon TCG (pokemontcg.io v2)
// =============================================================================
// Fetches card data from the Pokémon TCG API and normalises responses to the
// shared ExternalCard type.
//
// Docs: https://docs.pokemontcg.io
// API key: set POKEMONTCG_API_KEY in .env.local (optional but raises rate limit
// from 1,000 to 20,000 requests/day).
// =============================================================================

import type { ExternalCard, PaginatedCardResponse } from '@/types';
import { pokemonTcgSearchResponseSchema } from '@/lib/schemas/external/pokemon';

const POKEMONTCG_API_BASE = 'https://api.pokemontcg.io/v2';
const RESULTS_PER_PAGE = 20;

// -----------------------------------------------------------------------------
// Internal raw-response types
// -----------------------------------------------------------------------------

interface PokemonTcgCard {
  id: string;
  name: string;
  supertype?: string;
  subtypes?: string[];
  hp?: string;
  types?: string[];
  evolvesFrom?: string;
  number: string;
  rarity?: string;
  set: {
    id: string;
    name: string;
    releaseDate?: string;
  };
  images: {
    small: string;
    large: string;
  };
}

interface PokemonTcgSearchResponse {
  data: PokemonTcgCard[];
  page: number;
  pageSize: number;
  count: number;
  totalCount: number;
}

// -----------------------------------------------------------------------------
// Query parsing — reuses the same #number token syntax as the old adapter
// -----------------------------------------------------------------------------

interface QueryFilters {
  name: string;
  number: string | null;
}

const NUMBER_TOKEN_RE = /#([\w-]+)/g;

export function parseQueryFilters(query: string): QueryFilters {
  let remaining = query;
  let number: string | null = null;

  remaining = remaining.replace(NUMBER_TOKEN_RE, (_match, id: string) => {
    number = id;
    return ' ';
  });

  const name = remaining.replace(/\s+/g, ' ').trim();
  return { name, number };
}

// -----------------------------------------------------------------------------
// Normalisation
// -----------------------------------------------------------------------------

function normalise(card: PokemonTcgCard): ExternalCard {
  const typeLabel = [card.supertype, ...(card.subtypes ?? [])].filter(Boolean).join(' — ');

  return {
    id: card.id,
    name: card.name,
    game: 'pokemon',
    type: typeLabel,
    description: '',
    imageUrl: card.images.large || card.images.small,
    setName: card.set.name,
    setCode: card.set.id,
    cardNumber: card.number,
    releasedAt: card.set.releaseDate?.replace(/\//g, '-'),
    attributes: {
      ...(card.hp !== undefined && { hp: card.hp }),
      ...(card.types !== undefined && { types: card.types }),
      ...(card.rarity !== undefined && { rarity: card.rarity }),
      ...(card.evolvesFrom !== undefined && { evolvesFrom: card.evolvesFrom }),
    },
  };
}

// -----------------------------------------------------------------------------
// Public API
// -----------------------------------------------------------------------------

/**
 * Fetch full card details from pokemontcg.io by card ID.
 * Returns the raw API response as a plain object for the card detail modal.
 */
export async function getFullCardById(cardId: string): Promise<Record<string, unknown> | null> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const apiKey = process.env.POKEMONTCG_API_KEY;
  if (apiKey) headers['X-Api-Key'] = apiKey;

  const response = await fetch(`${POKEMONTCG_API_BASE}/cards/${encodeURIComponent(cardId)}`, {
    headers,
  });

  if (response.status === 404) return null;

  if (!response.ok) {
    throw new Error(`pokemontcg.io returned ${response.status} ${response.statusText}`);
  }

  const body = (await response.json()) as { data: Record<string, unknown> };
  return body.data;
}

/**
 * Search for Pokémon cards by name (and optionally card number) using pokemontcg.io.
 *
 * Supports the same `#number` token syntax as before, e.g. "Pikachu #25".
 */
export async function searchPokemonCards(query: string, page = 1): Promise<PaginatedCardResponse> {
  const { name, number } = parseQueryFilters(query);

  // Build the Lucene-style query string for the API
  const filters: string[] = [];
  if (name.length > 0) filters.push(`name:"${name}*"`);
  if (number !== null) filters.push(`number:${number}`);

  const params = new URLSearchParams({
    q: filters.join(' '),
    page: String(page),
    pageSize: String(RESULTS_PER_PAGE),
    orderBy: '-set.releaseDate',
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const apiKey = process.env.POKEMONTCG_API_KEY;
  if (apiKey) {
    headers['X-Api-Key'] = apiKey;
  }

  const response = await fetch(`${POKEMONTCG_API_BASE}/cards?${params.toString()}`, { headers });

  if (!response.ok) {
    throw new Error(`pokemontcg.io returned ${response.status} ${response.statusText}`);
  }

  const rawJson: unknown = await response.json();

  // AI-assisted: validates the Pokémon TCG API response shape with Zod before mapping
  const parsed = pokemonTcgSearchResponseSchema.safeParse(rawJson);
  if (!parsed.success) {
    console.error('[pokemontcg] Unexpected API response shape:', parsed.error.issues);
    return { cards: [], hasMore: false };
  }
  const body = parsed.data;

  return {
    cards: body.data.map(normalise),
    hasMore: page * RESULTS_PER_PAGE < body.totalCount,
  };
}
