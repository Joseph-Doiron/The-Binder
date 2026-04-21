// =============================================================================
// POST /api/auth/reset-password
// =============================================================================
// Updates the authenticated user's password after they've clicked the reset link.
// The reset link authenticates the user (sets a valid session), so this endpoint
// requires an authenticated session to work.
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseClient } from '@/lib/supabase/server';
import { resetPasswordSchema } from '@/lib/schemas/auth';
import { authRatelimit, getClientIp, checkRateLimit } from '@/lib/ratelimit';
import type { ApiError } from '@/types';

export async function POST(request: NextRequest) {
  try {
    // Check rate limit by IP address (5 requests per 15 minutes)
    const ip = getClientIp(request.headers);
    const rateLimitResult = await checkRateLimit(authRatelimit, `reset-password:${ip}`);

    if (!rateLimitResult.allowed) {
      return NextResponse.json<ApiError>(
        {
          error: 'Too Many Requests',
          message: 'Too many password reset attempts. Please try again later.',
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

    const body: unknown = await request.json();

    // AI-assisted: validates password fields with Zod
    const parsed = resetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message: parsed.error.issues[0]?.message ?? 'Invalid password.',
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    const supabase = await createSupabaseClient();

    // Update the user's password
    // This requires an authenticated session (established by the reset token)
    const { error } = await supabase.auth.updateUser({
      password: parsed.data.password,
    });

    if (error) {
      console.error('[POST /api/auth/reset-password]:', error.message);

      // Handle specific error cases
      if (error.message.includes('session')) {
        return NextResponse.json<ApiError>(
          {
            error: 'Unauthorized',
            message: 'Your reset link has expired. Please request a new one.',
            statusCode: 401,
          },
          { status: 401 }
        );
      }

      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Could not reset password. Please try again.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    // Password reset successful
    return NextResponse.json({ data: { message: 'Password reset successfully' } });
  } catch (err) {
    console.error('[POST /api/auth/reset-password] Catch:', err);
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
