// AI-assisted: Zod schemas for parsing and validating raw Scryfall (MTG) API responses
// External API objects are loose (no .strict()) — Scryfall may add fields in future.
import { z } from 'zod';

export const scryfallImageUrisSchema = z.object({
  normal: z.string().optional(),
  small: z.string().optional(),
  png: z.string().optional(),
  art_crop: z.string().optional(),
  border_crop: z.string().optional(),
});

export const scryfallCardFaceSchema = z.object({
  type_line: z.string().optional(),
  image_uris: scryfallImageUrisSchema.optional(),
});

export const scryfallCardSchema = z.object({
  id: z.string(),
  name: z.string(),
  // AI-assisted: type_line is absent on reversible/double-faced cards — it lives on card_faces instead
  type_line: z.string().optional(),
  oracle_text: z.string().optional(),
  mana_cost: z.string().optional(),
  colors: z.array(z.string()).optional(),
  power: z.string().optional(),
  toughness: z.string().optional(),
  loyalty: z.string().optional(),
  cmc: z.number().optional(),
  collector_number: z.string(),
  set: z.string(),
  set_name: z.string(),
  released_at: z.string().optional(),
  image_uris: scryfallImageUrisSchema.optional(),
  card_faces: z.array(scryfallCardFaceSchema).optional(),
});

export const scryfallSearchResponseSchema = z.object({
  object: z.string(),
  total_cards: z.number(),
  has_more: z.boolean(),
  next_page: z.string().optional(),
  data: z.array(scryfallCardSchema),
});

export type ScryfallCard = z.infer<typeof scryfallCardSchema>;
export type ScryfallSearchResponse = z.infer<typeof scryfallSearchResponseSchema>;
