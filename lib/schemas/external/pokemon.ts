// AI-assisted: Zod schemas for parsing and validating raw Pokémon TCG API responses
// External API objects are loose (no .strict()) — the API may add fields in future.
import { z } from 'zod';

export const pokemonTcgCardSetSchema = z.object({
  id: z.string(),
  name: z.string(),
  releaseDate: z.string().optional(),
});

export const pokemonTcgCardImagesSchema = z.object({
  small: z.string(),
  large: z.string(),
});

export const pokemonTcgCardSchema = z.object({
  id: z.string(),
  name: z.string(),
  supertype: z.string().optional(),
  subtypes: z.array(z.string()).optional(),
  hp: z.string().optional(),
  types: z.array(z.string()).optional(),
  evolvesFrom: z.string().optional(),
  number: z.string(),
  rarity: z.string().optional(),
  set: pokemonTcgCardSetSchema,
  images: pokemonTcgCardImagesSchema,
});

export const pokemonTcgSearchResponseSchema = z.object({
  data: z.array(pokemonTcgCardSchema),
  page: z.number(),
  pageSize: z.number(),
  count: z.number(),
  totalCount: z.number(),
});

export type PokemonTcgCard = z.infer<typeof pokemonTcgCardSchema>;
export type PokemonTcgSearchResponse = z.infer<typeof pokemonTcgSearchResponseSchema>;
