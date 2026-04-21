// =============================================================================
// GET /api/subscription/upgrade-preview
// =============================================================================
// Returns a proration preview for upgrading from premium → premium_plus.
// Uses Stripe's invoice preview API to calculate the amount due now without
// actually charging the customer.
//
// Response shapes:
//   { needsConfirmation: false }                          — free user, use checkout session
//   { needsConfirmation: true, amount: number, currency } — premium user, show confirm UI
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { paymentRatelimit, getClientIp, checkRateLimit } from '@/lib/ratelimit';
import { stripe } from '@/lib/stripe';
import type { ApiError, ApiResponse } from '@/types';

export async function GET(request: NextRequest) {
  try {
    // Check rate limit by IP address (10 requests per 5 minutes)
    const ip = getClientIp(request.headers);
    const rateLimitResult = await checkRateLimit(paymentRatelimit, `upgrade-preview:${ip}`);

    if (!rateLimitResult.allowed) {
      return NextResponse.json<ApiError>(
        {
          error: 'Too Many Requests',
          message: 'Too many upgrade preview requests. Please try again later.',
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

    const { data: existingSub } = await supabase
      .from('Subscription')
      .select('tier, stripe_subscription_id')
      .eq('user_id', userId)
      .maybeSingle();

    // Free users do not need a confirmation step — they go through embedded checkout
    if (!existingSub || existingSub.tier !== 'premium' || !existingSub.stripe_subscription_id) {
      return NextResponse.json<ApiResponse<{ needsConfirmation: false }>>({
        data: { needsConfirmation: false },
      });
    }

    const plusPriceId = process.env.STRIPE_PREMIUM_PLUS_PRICE_ID;
    if (!plusPriceId) {
      throw new Error('Missing STRIPE_PREMIUM_PLUS_PRICE_ID environment variable');
    }

    const stripeSubId = existingSub.stripe_subscription_id;

    // Retrieve the existing subscription to find the item ID to replace
    const currentStripeSub = await stripe.subscriptions.retrieve(stripeSubId);
    const itemId = currentStripeSub.items.data[0]?.id;
    if (!itemId) {
      throw new Error('No subscription item found on existing Stripe subscription');
    }

    // AI-assisted: manual proration calculation — avoids invoice preview line item
    // filtering which is unreliable across Stripe API versions.
    // Formula: net charge = (new_price - old_price) * (remaining_seconds / period_seconds)
    const periodStart = currentStripeSub.items.data[0]?.current_period_start ?? 0;
    const periodEnd = currentStripeSub.items.data[0]?.current_period_end ?? 0;
    const oldPriceAmount = currentStripeSub.items.data[0]?.price.unit_amount ?? 0;
    const now = Math.floor(Date.now() / 1000);

    const newPrice = await stripe.prices.retrieve(plusPriceId);
    const newPriceAmount = newPrice.unit_amount ?? 0;
    const currency = newPrice.currency ?? 'cad';

    const remainingFraction =
      periodEnd > periodStart ? Math.max(0, (periodEnd - now) / (periodEnd - periodStart)) : 0;

    // Round to nearest cent — same rounding Stripe applies
    const prorationAmount = Math.round((newPriceAmount - oldPriceAmount) * remainingFraction);
    const amountDue = Math.max(0, prorationAmount);

    return NextResponse.json<
      ApiResponse<{ needsConfirmation: true; amount: number; currency: string }>
    >({
      data: {
        needsConfirmation: true,
        amount: amountDue,
        currency,
      },
    });
  } catch (error) {
    console.error('[GET /api/subscription/upgrade-preview]', error);
    return NextResponse.json<ApiError>(
      {
        error: 'Internal Server Error',
        message: 'Could not load upgrade preview.',
        statusCode: 500,
      },
      { status: 500 }
    );
  }
}
