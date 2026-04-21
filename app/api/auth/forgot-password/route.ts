// =============================================================================
// POST /api/auth/forgot-password
// =============================================================================
// Initiates a password reset flow by sending a recovery email to the user.
// The email contains a link with a token that directs to /reset-password page.
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseClient } from '@/lib/supabase/server';
import { forgotPasswordSchema } from '@/lib/schemas/auth';
import { authRatelimit, getClientIp, checkRateLimit } from '@/lib/ratelimit';
import type { ApiError } from '@/types';

export async function POST(request: NextRequest) {
  try {
    // Check rate limit by IP address (5 requests per 15 minutes)
    const ip = getClientIp(request.headers);
    const rateLimitResult = await checkRateLimit(authRatelimit, `forgot-password:${ip}`);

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

    // AI-assisted: validates email field with Zod
    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message: parsed.error.issues[0]?.message ?? 'Invalid email address.',
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    const supabase = await createSupabaseClient();

    // Get the app URL for the reset link
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

    // Send password reset email via Supabase
    // The email will contain a link with a recovery token that routes to /reset-password
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: `${appUrl}/auth/callback?next=/reset-password`,
    });

    if (error) {
      console.error('[POST /api/auth/forgot-password]:', error.message);
      // Return generic message to prevent email enumeration
      return NextResponse.json(
        {
          error: 'Internal Server Error',
          message: 'Could not send reset email. Please try again.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    // Return success (no indication of whether email exists — prevents enumeration)
    return NextResponse.json({ data: { message: 'Reset email sent' } });
  } catch (err) {
    console.error('[POST /api/auth/forgot-password] Catch:', err);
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
