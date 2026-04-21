// AI-assisted: Zod schemas for admin route input validation
import { z } from 'zod';

const ALLOWED_DAYS = [7, 30, 90] as const;
type AllowedDays = (typeof ALLOWED_DAYS)[number];

export const adminAiUsageParamsSchema = z.object({
  days: z.coerce
    .number()
    .catch(7)
    .transform(
      (n): AllowedDays => (ALLOWED_DAYS.includes(n as AllowedDays) ? (n as AllowedDays) : 7)
    ),
});

export const adminUpdateUserRoleSchema = z.object({
  role: z.enum(['user', 'admin'], {
    error: '`role` must be "user" or "admin"',
  }),
});

export type AdminAiUsageParams = z.infer<typeof adminAiUsageParamsSchema>;
export type AdminUpdateUserRoleInput = z.infer<typeof adminUpdateUserRoleSchema>;
