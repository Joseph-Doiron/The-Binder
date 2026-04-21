// =============================================================================
// POST /api/subscription/checkout
// =============================================================================
// Creates an embedded Stripe Checkout Session for the Premium subscription.
// Returns { clientSecret } to be used by <EmbeddedCheckoutProvider> on the client.
//
// Tier update strategy:
//   free → premium/premium_plus:  ONLY via checkout.session.completed webhook.
//   premium → premium_plus:       Immediate dual-write — DB updated here AND by the
//                                  customer.subscription.updated webhook (idempotent).
//                                  The dual-write is intentional: it provides a fast
//                                  UI response while the webhook remains the canonical
//                                  source of truth for all other plan-change paths.
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { paymentRatelimit, getClientIp, checkRateLimit } from '@/lib/ratelimit';
import { stripe } from '@/lib/stripe';
import type { ApiError, ApiResponse } from '@/types';

export async function POST(request: NextRequest) {
  try {
    // Check rate limit by IP address (10 requests per 5 minutes)
    const ip = getClientIp(request.headers);
    const rateLimitResult = await checkRateLimit(paymentRatelimit, `checkout:${ip}`);

    if (!rateLimitResult.allowed) {
      return NextResponse.json<ApiError>(
        {
          error: 'Too Many Requests',
          message: 'Too many checkout requests. Please try again later.',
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
        { error: 'Unauthorized', message: 'You must be logged in to upgrade.', statusCode: 401 },
        { status: 401 }
      );
    }

    // AI-assisted: reads tier from request body early so the subscription guard can allow upgrades.
    let requestedTier: 'premium' | 'premium_plus' = 'premium';
    try {
      const body = (await request.json()) as { tier?: unknown };
      if (body.tier === 'premium_plus') requestedTier = 'premium_plus';
    } catch {
      // No body or invalid JSON — default to premium
    }

    // Block if the user is already on the requested tier or has reached the highest tier.
    // A premium user requesting premium_plus is handled via an in-place subscription swap below.
    const { data: existingSub } = await supabase
      .from('Subscription')
      .select('tier, stripe_subscription_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (existingSub?.tier === 'premium_plus' || existingSub?.tier === requestedTier) {
      return NextResponse.json<ApiError>(
        { error: 'Conflict', message: 'You already have an active subscription.', statusCode: 409 },
        { status: 409 }
      );
    }

    // AI-assisted: upgrade from premium → premium_plus by swapping the Stripe price in place.
    // This avoids creating a second subscription — Stripe prorates the price difference
    // and charges the card on file immediately. No new checkout session is needed.
    if (existingSub?.tier === 'premium' && requestedTier === 'premium_plus') {
      const stripeSubId = existingSub.stripe_subscription_id;
      if (!stripeSubId) {
        return NextResponse.json<ApiError>(
          { error: 'Not Found', message: 'No active Stripe subscription found.', statusCode: 404 },
          { status: 404 }
        );
      }

      const plusPriceId = process.env.STRIPE_PREMIUM_PLUS_PRICE_ID;
      if (!plusPriceId) {
        throw new Error('Missing STRIPE_PREMIUM_PLUS_PRICE_ID environment variable');
      }

      // Retrieve the existing subscription to get the item ID to replace
      const currentStripeSub = await stripe.subscriptions.retrieve(stripeSubId);
      const itemId = currentStripeSub.items.data[0]?.id;
      if (!itemId) {
        throw new Error('No subscription item found on existing Stripe subscription');
      }

      // Swap the price — Stripe creates a prorated invoice for the difference automatically
      await stripe.subscriptions.update(stripeSubId, {
        items: [{ id: itemId, price: plusPriceId }],
        proration_behavior: 'create_prorations',
      });

      // Update the DB tier now that Stripe has confirmed the change
      const { error: upgradeError } = await supabase
        .from('Subscription')
        .update({ tier: 'premium_plus', updated_at: new Date().toISOString() })
        .eq('user_id', userId);

      if (upgradeError) throw upgradeError;

      return NextResponse.json<ApiResponse<{ upgraded: true }>>({ data: { upgraded: true } });
    }

    // Fetch the user's email and existing Stripe customer ID
    const { data: userProfile, error: profileError } = await supabase
      .from('User')
      .select('email, stripe_customer_id')
      .eq('user_id', userId)
      .single();

    if (profileError || !userProfile) {
      return NextResponse.json<ApiError>(
        { error: 'Not Found', message: 'User profile not found.', statusCode: 404 },
        { status: 404 }
      );
    }

    // Look up or create the Stripe customer — prevents duplicate customers on repeat visits
    let stripeCustomerId = userProfile.stripe_customer_id;

    if (!stripeCustomerId) {
      const customer = await stripe.customers.create({
        email: userProfile.email,
        metadata: { userId: String(userId) },
      });

      stripeCustomerId = customer.id;

      // Persist the customer ID immediately so future checkouts reuse it
      const { error: updateError } = await supabase
        .from('User')
        .update({ stripe_customer_id: stripeCustomerId })
        .eq('user_id', userId);

      if (updateError) {
        // Throw so we don't proceed with a customer ID that isn't persisted —
        // silently continuing would create a duplicate Stripe customer on the
        // next checkout attempt.
        throw updateError;
      }
    }

    let selectedPriceId: string;
    if (requestedTier === 'premium_plus') {
      const plusPriceId = process.env.STRIPE_PREMIUM_PLUS_PRICE_ID;
      if (!plusPriceId) {
        throw new Error('Missing STRIPE_PREMIUM_PLUS_PRICE_ID environment variable');
      }
      selectedPriceId = plusPriceId;
    } else {
      const priceId = process.env.STRIPE_PREMIUM_PRICE_ID;
      if (!priceId) {
        throw new Error('Missing STRIPE_PREMIUM_PRICE_ID environment variable');
      }
      selectedPriceId = priceId;
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

    // Create an embedded Checkout Session — ui_mode: 'embedded_page' renders the checkout
    // inline on our page via <EmbeddedCheckoutProvider>/<EmbeddedCheckout>.
    // The session returns a client_secret instead of a redirect URL.
    const session = await stripe.checkout.sessions.create({
      ui_mode: 'embedded_page',
      mode: 'subscription',
      customer: stripeCustomerId,
      line_items: [{ price: selectedPriceId, quantity: 1 }],
      return_url: `${appUrl}/premium/success?session_id={CHECKOUT_SESSION_ID}`,
      // AI-assisted: tier stored in metadata so the webhook can determine which DB tier to set
      // without relying on price ID comparisons (which break when prices are updated).
      metadata: { userId: String(userId), tier: requestedTier },
    });

    return NextResponse.json<ApiResponse<{ clientSecret: string | null }>>({
      data: { clientSecret: session.client_secret },
    });
  } catch (error) {
    console.error('[POST /api/subscription/checkout]', error);
    return NextResponse.json<ApiError>(
      { error: 'Internal Server Error', message: 'Something went wrong.', statusCode: 500 },
      { status: 500 }
    );
  }
}
