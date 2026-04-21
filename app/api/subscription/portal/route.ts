// =============================================================================
// POST /api/subscription/portal
// =============================================================================
// Creates a Stripe Customer Portal session and returns the URL.
// The portal lets users cancel, update payment methods, and view invoices.
// Returns { url } — the client redirects to this URL.
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { paymentRatelimit, getClientIp, checkRateLimit } from '@/lib/ratelimit';
import { stripe } from '@/lib/stripe';
import type { ApiError, ApiResponse } from '@/types';

export async function POST(request: NextRequest) {
  try {
    // AI-assisted: rate limit portal session creation to prevent abuse
    const ip = getClientIp(request.headers);
    const rateLimitResult = await checkRateLimit(paymentRatelimit, `portal:${ip}`);

    if (!rateLimitResult.allowed) {
      return NextResponse.json<ApiError>(
        {
          error: 'Too Many Requests',
          message: 'Too many portal requests. Please try again later.',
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
        { error: 'Unauthorized', message: 'You must be logged in.', statusCode: 401 },
        { status: 401 }
      );
    }

    const { data: userProfile, error: profileError } = await supabase
      .from('User')
      .select('stripe_customer_id')
      .eq('user_id', userId)
      .single();

    if (profileError || !userProfile) {
      return NextResponse.json<ApiError>(
        { error: 'Not Found', message: 'User profile not found.', statusCode: 404 },
        { status: 404 }
      );
    }

    if (!userProfile.stripe_customer_id) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message: 'No billing account found. Please subscribe first.',
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: userProfile.stripe_customer_id,
      // AI-assisted: from=billing_portal lets the profile page detect the return
      // and show a syncing indicator while the webhook updates the DB.
      return_url: `${appUrl}/profile?from=billing_portal`,
    });

    return NextResponse.json<ApiResponse<{ url: string }>>({ data: { url: portalSession.url } });
  } catch (error) {
    console.error('[POST /api/subscription/portal]', error);
    return NextResponse.json<ApiError>(
      { error: 'Internal Server Error', message: 'Something went wrong.', statusCode: 500 },
      { status: 500 }
    );
  }
}
