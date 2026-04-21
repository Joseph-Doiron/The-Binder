// AI-assisted: Zod schemas for profile update and avatar picture upload validation
import { z } from 'zod';

export const updateProfileSchema = z.object({
  username: z
    .string()
    .transform((val) => val.trim())
    .pipe(
      z
        .string()
        .min(1, 'Username is required')
        .max(50, 'Username must be 50 characters or fewer')
        .regex(
          /^[a-zA-Z0-9._-]+$/,
          'Username may only contain letters, numbers, dots, hyphens, and underscores'
        )
    ),
});

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB in bytes

/**
 * Validates a profile picture upload body: { image: base64 string, mimeType }.
 * The superRefine checks the decoded byte length so the route handler can
 * return 413 for oversized payloads vs 400 for all other validation errors.
 * Distinguishing message: 'FILE_TOO_LARGE' → HTTP 413; other ZodErrors → HTTP 400.
 */
export const uploadPictureSchema = z
  .object({
    image: z.string().min(1, 'Image data is required'),
    mimeType: z.enum(ALLOWED_MIME_TYPES, {
      error: `Image type must be one of: ${ALLOWED_MIME_TYPES.join(', ')}`,
    }),
  })
  .superRefine((data, ctx) => {
    // Strip data-URI prefix if present before measuring decoded byte length
    const base64 = data.image.replace(/^data:[^;]+;base64,/, '');
    const byteLength = Buffer.from(base64, 'base64').length;
    if (byteLength > MAX_FILE_SIZE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'FILE_TOO_LARGE',
        path: ['image'],
      });
    }
  });

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UploadPictureInput = z.infer<typeof uploadPictureSchema>;
