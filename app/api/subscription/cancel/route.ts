// =============================================================================
// POST /api/subscription/cancel
// =============================================================================
// Immediately cancels the user's Stripe subscription (no grace period) and
// downgrades the DB row to free.
//
// Intended for testing only — in production users cancel via the billing portal
// which cancels at period end so they keep access for the remainder of the
// billing cycle they already paid for.
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { paymentRatelimit, getClientIp, checkRateLimit } from '@/lib/ratelimit';
import { stripe } from '@/lib/stripe';
import type { ApiError, ApiResponse } from '@/types';

export async function POST(request: NextRequest) {
  try {
    // Check rate limit by IP address (10 requests per 5 minutes)
    const ip = getClientIp(request.headers);
    const rateLimitResult = await checkRateLimit(paymentRatelimit, `cancel:${ip}`);

    if (!rateLimitResult.allowed) {
      return NextResponse.json<ApiError>(
        {
          error: 'Too Many Requests',
          message: 'Too many cancel requests. Please try again later.',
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

    const { data: subscription, error: subError } = await supabase
      .from('Subscription')
      .select('subscription_id, stripe_subscription_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (subError) throw subError;

    // Cancel on Stripe if there is an active subscription
    if (subscription?.stripe_subscription_id) {
      await stripe.subscriptions.cancel(subscription.stripe_subscription_id);
    }

    // Downgrade the DB row immediately — the webhook will also fire
    // customer.subscription.deleted and hit this same state, which is fine.
    if (subscription) {
      const { error: updateError } = await supabase
        .from('Subscription')
        .update({
          tier: 'free',
          status: 'cancelled',
          stripe_subscription_id: null,
          current_period_end: null,
          updated_at: new Date().toISOString(),
        })
        .eq('subscription_id', subscription.subscription_id);

      if (updateError) throw updateError;
    }

    // AI-assisted: clear promo redemptions so admins can re-redeem a promo code during testing.
    // Gated behind a server-side admin role check so regular users cannot wipe their
    // redemption record and re-use a promo code repeatedly.
    const { data: userRow } = await supabase
      .from('User')
      .select('role')
      .eq('user_id', userId)
      .single();

    if (userRow?.role === 'admin') {
      const serviceClient = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      );
      await serviceClient.from('promo_code_redemptions').delete().eq('user_id', userId);
    }

    // Refresh the session so the JWT reflects the downgraded tier immediately.
    await supabase.auth.refreshSession();

    return NextResponse.json<ApiResponse<{ success: true }>>({ data: { success: true } });
  } catch (error) {
    console.error('[POST /api/subscription/cancel]', error);
    return NextResponse.json<ApiError>(
      { error: 'Internal Server Error', message: 'Something went wrong.', statusCode: 500 },
      { status: 500 }
    );
  }
}
