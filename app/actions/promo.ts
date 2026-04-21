'use server';

// =============================================================================
// SERVER ACTION — redeemPromoCode
// =============================================================================
// Validates a promo code and upgrades the user to Premium for the remainder
// of the current calendar month. Entirely Supabase-only — no Stripe involved.
//
// Validation chain (each step fails-fast with a user-facing message):
//   1. Auth check
//   2. Input validation (Zod)
//   3. Code lookup — must exist and be active
//   4. Code expiry check
//   5. Already-redeemed-by-this-account check
//   6. Already-has-active-subscription guard
//   7. DB upsert + redemption record (DB UNIQUE constraint is the final race guard)
//   8. JWT refresh so the new tier surfaces immediately
// =============================================================================

// AI-assisted: promo code redemption action — upgrades user to premium for the rest of the current month
import { revalidatePath } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { redeemPromoCodeSchema } from '@/lib/schemas/promo';
import type { ActionState } from '@/types';

type PromoActionState = ActionState<{ currentPeriodEnd: string }>;

/** Returns the last millisecond of the current calendar month in UTC. */
function endOfCurrentMonthUtc(): Date {
  const now = new Date();
  // Day 0 of (month + 1) === last day of current month
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));
}

/** Service-role Supabase client — bypasses RLS; server-only. */
function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Missing Supabase service role environment variables');
  return createClient(url, key);
}

export async function redeemPromoCode(
  _prevState: PromoActionState,
  formData: FormData
): Promise<PromoActionState> {
  // ── Step 1: Auth ────────────────────────────────────────────────────────────
  const supabase = await createSupabaseClient();
  const userId = await getAuthenticatedUserId(supabase);

  if (userId === null) {
    return { status: 'error', message: 'You must be signed in to redeem a promo code.' };
  }

  // ── Step 2: Input validation ────────────────────────────────────────────────
  const parsed = redeemPromoCodeSchema.safeParse({ code: formData.get('code') });
  if (!parsed.success) {
    return {
      status: 'error',
      message: parsed.error.issues[0]?.message ?? 'Invalid input.',
    };
  }

  const { code } = parsed.data;

  // ── Steps 3–7: All DB work via service role client ──────────────────────────
  // promo_codes and promo_code_redemptions have no RLS policies for non-admin
  // users — the service role client is required to read and write them.
  const adminClient = createServiceClient();

  // ── Step 3: Fetch the promo code ────────────────────────────────────────────
  const { data: promoCode, error: codeError } = await adminClient
    .from('promo_codes')
    .select('id, is_active, expires_at')
    .eq('code', code)
    .maybeSingle();

  if (codeError) {
    console.error('[redeemPromoCode] promo_codes lookup failed:', codeError);
    return { status: 'error', message: 'Something went wrong. Please try again.' };
  }

  // Return the same message whether the code doesn't exist or is inactive —
  // this prevents enumeration of valid-but-deactivated codes.
  if (!promoCode || !promoCode.is_active) {
    return { status: 'error', message: 'That promo code is invalid.' };
  }

  // ── Step 4: Expiry check ────────────────────────────────────────────────────
  if (new Date(promoCode.expires_at) < new Date()) {
    return { status: 'error', message: 'That promo code has expired.' };
  }

  // ── Step 5: Already redeemed by this account? ───────────────────────────────
  const { data: existingRedemption, error: redemptionLookupError } = await adminClient
    .from('promo_code_redemptions')
    .select('id')
    .eq('promo_code_id', promoCode.id)
    .eq('user_id', userId)
    .maybeSingle();

  if (redemptionLookupError) {
    console.error('[redeemPromoCode] redemption lookup failed:', redemptionLookupError);
    return { status: 'error', message: 'Something went wrong. Please try again.' };
  }

  if (existingRedemption) {
    return { status: 'error', message: 'You have already redeemed this promo code.' };
  }

  // ── Step 6: Guard against clobbering an active paid subscription ────────────
  const { data: existingSub } = await adminClient
    .from('Subscription')
    .select('tier, status, stripe_subscription_id')
    .eq('user_id', userId)
    .maybeSingle();

  const hasPaidActiveSub =
    existingSub?.stripe_subscription_id !== null &&
    existingSub?.stripe_subscription_id !== undefined &&
    (existingSub?.tier === 'premium' || existingSub?.tier === 'premium_plus') &&
    existingSub?.status === 'active';

  if (hasPaidActiveSub) {
    return {
      status: 'error',
      message: 'Your account already has an active subscription.',
    };
  }

  // ── Step 7a: Upsert the Subscription row ────────────────────────────────────
  const currentPeriodEnd = endOfCurrentMonthUtc();
  const currentPeriodEndIso = currentPeriodEnd.toISOString();

  const { error: upsertError } = await adminClient.from('Subscription').upsert(
    {
      user_id: userId,
      stripe_customer_id: null,
      stripe_subscription_id: null,
      tier: 'premium',
      status: 'active',
      current_period_end: currentPeriodEndIso,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (upsertError) {
    console.error('[redeemPromoCode] subscription upsert failed:', upsertError);
    return { status: 'error', message: 'Could not activate your promo. Please try again.' };
  }

  // ── Step 7b: Record the redemption ──────────────────────────────────────────
  // The DB UNIQUE constraint (promo_code_id, user_id) is the final race guard —
  // if two concurrent requests slip past Step 5 simultaneously, only one insert
  // will succeed; the other returns a unique-violation (code 23505).
  const { error: redemptionError } = await adminClient.from('promo_code_redemptions').insert({
    promo_code_id: promoCode.id,
    user_id: userId,
  });

  if (redemptionError) {
    if (redemptionError.code === '23505') {
      return { status: 'error', message: 'You have already redeemed this promo code.' };
    }
    console.error('[redeemPromoCode] redemption insert failed:', redemptionError);
    return { status: 'error', message: 'Could not record your redemption. Please try again.' };
  }

  // ── Step 8: Refresh JWT so the new tier surfaces immediately ─────────────────
  // The custom_access_token_hook reads the Subscription.tier we just wrote and
  // re-issues the JWT with subscription_tier='premium'. Without this, the user's
  // UI would show 'free' until their next natural token refresh.
  await supabase.auth.refreshSession();

  revalidatePath('/profile');
  revalidatePath('/premium');

  return {
    status: 'success',
    message: 'Premium activated! Enjoy your free month.',
    data: { currentPeriodEnd: currentPeriodEndIso },
  };
}
