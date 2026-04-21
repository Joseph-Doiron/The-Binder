// AI-assisted: Zod schema for promo code redemption — normalises to uppercase before validation
import { z } from 'zod';

export const redeemPromoCodeSchema = z.object({
  code: z
    .string()
    .transform((val) => val.trim().toUpperCase())
    .pipe(z.string().min(1, 'Promo code is required.').max(50, 'That code is too long.')),
});

export type RedeemPromoCodeInput = z.infer<typeof redeemPromoCodeSchema>;
