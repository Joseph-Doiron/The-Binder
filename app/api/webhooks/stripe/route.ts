// =============================================================================
// POST /api/webhooks/stripe
// =============================================================================
// Receives and verifies Stripe webhook events, then syncs subscription state
// to the database. This is the ONLY place that updates subscription tier/status —
// never trust client-side signals for billing state.
//
// CRITICAL: Body must be read as raw text (req.text()) before any parsing.
// Stripe signature verification requires the exact raw bytes.
//
// Local dev: stripe listen --forward-to localhost:3000/api/webhooks/stripe
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';
import { stripe } from '@/lib/stripe';

export const dynamic = 'force-dynamic';

// Service role client — webhook has no user session, needs to bypass RLS
function createServiceClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('[Stripe Webhook] Missing Supabase environment variables for service client');
  }
  return createClient(supabaseUrl, serviceRoleKey);
}

// Maps a Stripe subscription status to our internal status values
function mapStripeStatus(
  stripeStatus: Stripe.Subscription['status']
): 'active' | 'cancelled' | 'past_due' | 'trialing' | 'incomplete' {
  switch (stripeStatus) {
    case 'active':
      return 'active';
    case 'canceled':
      return 'cancelled';
    case 'past_due':
      return 'past_due';
    case 'trialing':
      return 'trialing';
    default:
      return 'incomplete';
  }
}

export async function POST(request: NextRequest) {
  // Read the raw body — must happen before any JSON parsing for signature verification
  const body = await request.text();
  const sig = request.headers.get('stripe-signature');

  if (!sig) {
    return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 });
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error('[Stripe Webhook] Missing STRIPE_WEBHOOK_SECRET');
    return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 });
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[Stripe Webhook] Signature verification failed:', message);
    return NextResponse.json({ error: `Webhook Error: ${message}` }, { status: 400 });
  }

  const supabase = createServiceClient();

  try {
    switch (event.type) {
      // ── New subscription created via embedded checkout ────────────────────
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;

        if (session.mode !== 'subscription' || !session.subscription) break;

        const userId = session.metadata?.userId ? parseInt(session.metadata.userId, 10) : null;
        if (!userId) {
          console.error('[Stripe Webhook] checkout.session.completed missing userId in metadata');
          break;
        }

        const subscription = await stripe.subscriptions.retrieve(session.subscription as string);
        // current_period_end moved to SubscriptionItem in the 2026 API
        const periodEnd = subscription.items.data[0]?.current_period_end
          ? new Date(subscription.items.data[0].current_period_end * 1000).toISOString()
          : null;
        const stripeCustomerId = session.customer as string;

        // Update User.stripe_customer_id
        const { error: customerIdError } = await supabase
          .from('User')
          .update({ stripe_customer_id: stripeCustomerId })
          .eq('user_id', userId);

        if (customerIdError) {
          // Log but do not break — the Subscription upsert below is the more
          // critical write. A missing stripe_customer_id will be repaired on
          // the next checkout attempt.
          console.error(
            '[Stripe Webhook] Failed to update User.stripe_customer_id:',
            customerIdError.message
          );
        }

        // AI-assisted: tier is stored in session metadata at checkout creation time.
        // Reading it here avoids price ID comparisons which break when prices are updated.
        const purchasedTier: 'premium' | 'premium_plus' =
          session.metadata?.tier === 'premium_plus' ? 'premium_plus' : 'premium';

        // Upsert the Subscription row
        const { error } = await supabase.from('Subscription').upsert(
          {
            user_id: userId,
            stripe_customer_id: stripeCustomerId,
            stripe_subscription_id: subscription.id,
            tier: purchasedTier,
            status: 'active',
            current_period_end: periodEnd,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );

        if (error)
          console.error(
            '[Stripe Webhook] checkout.session.completed upsert failed:',
            error.message
          );
        break;
      }

      // ── Subscription plan changed or renewed ──────────────────────────────
      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        const stripeCustomerId = subscription.customer as string;
        const periodEnd = subscription.items.data[0]?.current_period_end
          ? new Date(subscription.items.data[0].current_period_end * 1000).toISOString()
          : null;
        const status = mapStripeStatus(subscription.status);

        // AI-assisted: map the active price ID to our internal tier so that plan
        // changes via the Stripe Billing Portal or admin adjustments are reflected
        // in the DB. Without this, only checkout.session.completed sets the tier.
        const activePriceId = subscription.items.data[0]?.price.id ?? null;
        const premiumPriceId = process.env.STRIPE_PREMIUM_PRICE_ID;
        const premiumPlusPriceId = process.env.STRIPE_PREMIUM_PLUS_PRICE_ID;

        let updatedTier: 'premium' | 'premium_plus' | undefined;
        if (activePriceId && premiumPlusPriceId && activePriceId === premiumPlusPriceId) {
          updatedTier = 'premium_plus';
        } else if (activePriceId && premiumPriceId && activePriceId === premiumPriceId) {
          updatedTier = 'premium';
        }
        // If neither price matches (e.g. unknown product), leave tier unchanged

        const { error } = await supabase
          .from('Subscription')
          .update({
            ...(updatedTier !== undefined && { tier: updatedTier }),
            status,
            current_period_end: periodEnd,
            updated_at: new Date().toISOString(),
          })
          .eq('stripe_customer_id', stripeCustomerId);

        if (error) console.error('[Stripe Webhook] subscription.updated failed:', error.message);
        break;
      }

      // ── Subscription cancelled ─────────────────────────────────────────────
      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        const stripeCustomerId = subscription.customer as string;

        const { error } = await supabase
          .from('Subscription')
          .update({
            tier: 'free',
            status: 'cancelled',
            stripe_subscription_id: null,
            current_period_end: null,
            updated_at: new Date().toISOString(),
          })
          .eq('stripe_customer_id', stripeCustomerId);

        if (error) console.error('[Stripe Webhook] subscription.deleted failed:', error.message);
        break;
      }

      // ── Invoice paid (renewal) ─────────────────────────────────────────────
      case 'invoice.paid': {
        const invoice = event.data.object as Stripe.Invoice;
        // In the 2026 API, subscription reference moved to invoice.parent.subscription_details
        const subscriptionId =
          invoice.parent?.type === 'subscription_details'
            ? (invoice.parent.subscription_details?.subscription as string | undefined)
            : undefined;

        if (!subscriptionId) break;

        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        const periodEnd = subscription.items.data[0]?.current_period_end
          ? new Date(subscription.items.data[0].current_period_end * 1000).toISOString()
          : null;

        const { error } = await supabase
          .from('Subscription')
          .update({
            status: 'active',
            current_period_end: periodEnd,
            updated_at: new Date().toISOString(),
          })
          .eq('stripe_subscription_id', subscriptionId);

        if (error) console.error('[Stripe Webhook] invoice.paid failed:', error.message);
        break;
      }

      // ── Invoice payment failed ─────────────────────────────────────────────
      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        const subscriptionId =
          invoice.parent?.type === 'subscription_details'
            ? (invoice.parent.subscription_details?.subscription as string | undefined)
            : undefined;

        if (!subscriptionId) break;

        const { error } = await supabase
          .from('Subscription')
          .update({
            status: 'past_due',
            updated_at: new Date().toISOString(),
          })
          .eq('stripe_subscription_id', subscriptionId);

        if (error) console.error('[Stripe Webhook] invoice.payment_failed failed:', error.message);
        break;
      }

      default:
        // Unhandled event — not an error, just ignore
        break;
    }
  } catch (error) {
    console.error('[Stripe Webhook] Handler error:', error);
    // Return 200 so Stripe doesn't retry — log and investigate separately
    return NextResponse.json({ received: true, warning: 'Handler error logged' });
  }

  return NextResponse.json({ received: true });
}
