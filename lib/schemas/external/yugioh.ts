// AI-assisted: Zod schemas for parsing and validating raw YGOPRODeck API responses
// External API objects are loose (no .strict()) — the API may add fields in future.
import { z } from 'zod';

export const yugiohCardImageSchema = z.object({
  image_url: z.string(),
  image_url_small: z.string(),
});

export const yugiohCardSetSchema = z.object({
  set_name: z.string(),
  set_code: z.string(),
  set_rarity: z.string(),
});

export const yugiohCardRawSchema = z.object({
  id: z.number(),
  name: z.string(),
  type: z.string(),
  desc: z.string(),
  race: z.string().optional(),
  attribute: z.string().optional(),
  atk: z.number().nullish(),
  def: z.number().nullish(),
  level: z.number().nullish(),
  frameType: z.string().optional(),
  card_images: z.array(yugiohCardImageSchema).optional(),
  card_sets: z.array(yugiohCardSetSchema).optional(),
});

export const yugiohApiSuccessSchema = z.object({
  data: z.array(yugiohCardRawSchema),
});

export const yugiohApiErrorSchema = z.object({
  error: z.string(),
});

export type YugiohCardRaw = z.infer<typeof yugiohCardRawSchema>;
export type YugiohApiSuccess = z.infer<typeof yugiohApiSuccessSchema>;
export type YugiohApiError = z.infer<typeof yugiohApiErrorSchema>;
