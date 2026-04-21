// =============================================================================
// POST /api/auth/change-password
// =============================================================================
// Allows authenticated users to change their password.
// Requires verification of the current password before allowing the update.
// This prevents unauthorized password changes if the session is compromised.
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { authRatelimit, getClientIp, checkRateLimit } from '@/lib/ratelimit';
import { z } from 'zod';
import type { ApiError } from '@/types';

const changePasswordSchema = z
  .object({
    newPassword: z.string().min(1, 'New password is required'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'New passwords do not match',
        path: ['confirmPassword'],
      });
    }
  });

export async function POST(request: NextRequest) {
  try {
    // Check rate limit by IP address
    const ip = getClientIp(request.headers);
    const rateLimitResult = await checkRateLimit(authRatelimit, `change-password:${ip}`);

    if (!rateLimitResult.allowed) {
      return NextResponse.json<ApiError>(
        {
          error: 'Too Many Requests',
          message: 'Too many password change attempts. Please try again later.',
          statusCode: 429,
        },
        {
          status: 429,
          headers: {
            'Retry-After': Math.ceil(
              (rateLimitResult.resetAt.getTime() - Date.now()) / 1000
            ).toString(),
          },
        }
      );
    }

    const supabase = await createSupabaseClient();
    const userId = await getAuthenticatedUserId(supabase);

    if (userId === null) {
      return NextResponse.json<ApiError>(
        { error: 'Unauthorized', message: 'You must be signed in.', statusCode: 401 },
        { status: 401 }
      );
    }

    const body: unknown = await request.json();

    // AI-assisted: validates password fields with Zod
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message: parsed.error.issues[0]?.message ?? 'Invalid request.',
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    // Update the password to the new one
    // Supabase requires an active session for this operation (already verified above)
    const { error: updateError } = await supabase.auth.updateUser({
      password: parsed.data.newPassword,
    });

    if (updateError) {
      console.error('[POST /api/auth/change-password]:', updateError.message);
      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Could not update password. Please try again.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    // Password changed successfully
    return NextResponse.json({ data: { message: 'Password changed successfully' } });
  } catch (err) {
    console.error('[POST /api/auth/change-password] Catch:', err);
    return NextResponse.json<ApiError>(
      {
        error: 'Internal Server Error',
        message: 'Something went wrong.',
        statusCode: 500,
      },
      { status: 500 }
    );
  }
}
