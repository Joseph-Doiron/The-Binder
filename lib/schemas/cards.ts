// AI-assisted: Zod schemas for card search and detail API query parameter validation
import { z } from 'zod';

export const cardSearchParamsSchema = z.object({
  q: z.string().min(1, 'Missing required query param: q'),
  page: z.coerce.number().int().min(1, 'Query param page must be a positive integer').default(1),
});

export const tcgGameSchema = z.enum(['mtg', 'pokemon', 'yugioh']);

export const cardDetailParamsSchema = z.object({
  game: tcgGameSchema,
  // Pokémon uses `id`, MTG and Yu-Gi-Oh! use `name`
  id: z.string().min(1).optional(),
  name: z.string().min(1).optional(),
});

export const cardPrintingsParamsSchema = z.object({
  q: z.string().min(1, 'Missing required query param: q'),
});

export const cardQuantitiesParamsSchema = z.object({
  ids: z.string().min(1),
});

export type CardSearchParams = z.infer<typeof cardSearchParamsSchema>;
export type CardDetailParams = z.infer<typeof cardDetailParamsSchema>;

// AI-assisted: validates a FormData `file` field for GleamVision upload routes
const MAX_GLEAM_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

export const gleamVisionFileSchema = z
  .unknown()
  .refine((val): val is File => val instanceof File, {
    message: 'A `file` field is required.',
  })
  .refine((val) => (val as File).type.startsWith('image/'), {
    message: 'The uploaded file must be an image (jpeg, png, webp, etc.).',
  })
  .refine((val) => (val as File).size <= MAX_GLEAM_FILE_SIZE, {
    message: 'Image must be smaller than 10MB.',
  });
