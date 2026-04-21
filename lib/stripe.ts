// =============================================================================
// STRIPE SERVER CLIENT
// =============================================================================
// Server-side only — never import this in client components.
// All Stripe API calls (checkout sessions, billing portal, etc.) use this singleton.
// =============================================================================

import Stripe from 'stripe';

if (!process.env.STRIPE_SECRET_KEY) {
  throw new Error('Missing STRIPE_SECRET_KEY environment variable');
}

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2026-03-25.dahlia',
});
