// =============================================================================
// Canonical game ID ↔ slug mappings
// =============================================================================
// Single source of truth for the numeric game_id values stored in the DB and
// the TcgGame slugs used throughout the application.
//
// AI-assisted: extracted from duplicated GAME_SLUG_BY_ID and gameToGameId definitions
// =============================================================================

import type { TcgGame } from '@/types';

/** Maps the numeric `game_id` column in the `Card` table to its TcgGame slug. */
export const GAME_SLUG_BY_ID: Record<number, TcgGame> = {
  1: 'mtg',
  2: 'yugioh',
  3: 'pokemon',
};

/** Maps a TcgGame slug to its numeric `game_id` stored in the database. */
export function gameToGameId(game: TcgGame): number {
  if (game === 'mtg') return 1;
  if (game === 'yugioh') return 2;
  return 3;
}

/**
 * Returns the canonical DB card ID for a given game and external card ID.
 * Stored IDs are prefixed with the game slug (e.g. `pokemon:xy1-1`).
 * Safe to call on IDs that are already normalized.
 */
export function normalizeCardId(game: TcgGame, id: string): string {
  const trimmed = id.trim();
  return trimmed.startsWith(`${game}:`) ? trimmed : `${game}:${trimmed}`;
}
