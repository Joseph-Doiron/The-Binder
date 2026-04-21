// AI-assisted: Zod schemas for parsing and validating GleamVision AI service responses
// Mirrors the GleamVision* types in types/index.ts.
// External objects are loose (no .strict()) — the service may add fields in future.
import { z } from 'zod';

export const gleamVisionMatchSchema = z.object({
  card_id: z.string(),
  score: z.number(),
  name: z.string(),
  set_id: z.string(),
  number: z.string(),
  supertype: z.string(),
  subtypes: z.array(z.string()),
  rarity: z.string(),
  types: z.array(z.string()),
  images: z.object({
    small: z.string(),
    large: z.string(),
  }),
});

export const gleamVisionIdentifyResultSchema = z.object({
  success: z.boolean(),
  card_detected: z.boolean(),
  confident: z.boolean(),
  top_matches: z.array(gleamVisionMatchSchema),
  message: z.string(),
});

export const gleamVisionMultiCardSchema = z.object({
  // AI-assisted: z.custom used here because z.tuple inference in Zod v4 infers optional elements;
  // z.custom preserves the exact [number, number, number, number] type required by GleamVisionMultiCard.
  bbox: z.custom<[number, number, number, number]>(
    (val) =>
      Array.isArray(val) &&
      val.length === 4 &&
      (val as unknown[]).every((n) => typeof n === 'number')
  ),
  confident: z.boolean(),
  top_matches: z.array(gleamVisionMatchSchema),
  crop_b64: z.string(),
});

export const gleamVisionMultiResultSchema = z.object({
  success: z.boolean(),
  cards_found: z.number(),
  cards: z.array(gleamVisionMultiCardSchema),
});

export const gleamVisionCardResultSchema = z.object({
  card_id: z.string(),
  name: z.string(),
  set_id: z.string(),
  number: z.string(),
  supertype: z.string(),
  subtypes: z.array(z.string()),
  rarity: z.string(),
  types: z.array(z.string()),
  images: z.object({
    small: z.string(),
    large: z.string(),
  }),
});

export type GleamVisionMatch = z.infer<typeof gleamVisionMatchSchema>;
export type GleamVisionIdentifyResult = z.infer<typeof gleamVisionIdentifyResultSchema>;
export type GleamVisionMultiResult = z.infer<typeof gleamVisionMultiResultSchema>;
export type GleamVisionCardResult = z.infer<typeof gleamVisionCardResultSchema>;
