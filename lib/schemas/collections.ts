// AI-assisted: Zod schemas for collection and collection-card API input validation
import { z } from 'zod';

export const createCollectionGameSchema = z.enum(['all', 'mtg', 'yugioh', 'pokemon']);

export const createCollectionSchema = z.object({
  collectionName: z
    .string()
    .transform((val) => val.trim())
    .pipe(z.string().min(2, 'Collection name must be at least 2 characters')),
  game: createCollectionGameSchema,
});

export const deleteCollectionSchema = z.object({
  collectionId: z.number().int().positive('Collection ID must be a positive integer'),
});

export const addCardToCollectionSchema = z.object({
  card: z.object({
    id: z.string().min(1, 'Card ID is required'),
    name: z.string().min(1, 'Card name is required'),
    game: z.enum(['mtg', 'yugioh', 'pokemon']),
    imageUrl: z.string().optional(),
    setName: z.string().optional(),
    cardNumber: z.string().optional(),
  }),
  quantity: z.number().int().min(1, 'Quantity must be at least 1').optional(),
  notes: z.string().optional(),
});

export const deleteCardFromCollectionSchema = z.object({
  cardId: z.string().min(1, 'Card ID is required'),
});

export const updateCardQuantitySchema = z.object({
  cardId: z.string().min(1, 'Card ID is required'),
  quantity: z.number().int().min(1, 'Quantity must be at least 1'),
});

export type CreateCollectionInput = z.infer<typeof createCollectionSchema>;
export type DeleteCollectionInput = z.infer<typeof deleteCollectionSchema>;
export type AddCardToCollectionInput = z.infer<typeof addCardToCollectionSchema>;
export type DeleteCardFromCollectionInput = z.infer<typeof deleteCardFromCollectionSchema>;
export type UpdateCardQuantityInput = z.infer<typeof updateCardQuantitySchema>;
