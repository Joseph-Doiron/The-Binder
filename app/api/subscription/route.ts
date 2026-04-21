// Route Handler for reading a user's subscription tier.
// NOTE: Tier upgrades are handled exclusively via the Stripe webhook
// (/api/webhooks/stripe) after payment is confirmed. Direct writes have been
// intentionally removed to prevent unpaid tier escalation.
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { readTierFromAccessToken } from '@/lib/supabase/jwtClaims';
import type { ApiResponse, ApiError, SubscriptionTier } from '@/types';

// ---------------------------------------------------------------------------
// GET /api/subscription — returns the authenticated user's current tier
// ---------------------------------------------------------------------------
export async function GET(_request: NextRequest) {
  try {
    const supabase = await createSupabaseClient();

    // AI-assisted: refreshSession() returns both user and session in one call.
    // Read the tier synchronously from the JWT first; only fall back to the DB
    // for stale sessions where the claim may not yet reflect a recent change.
    const { data: refreshData } = await supabase.auth.refreshSession();
    const authUser = refreshData?.user ?? null;

    if (!authUser) {
      return NextResponse.json<ApiError>(
        {
          error: 'Unauthorized',
          message: 'You must be logged in with a valid profile',
          statusCode: 401,
        },
        { status: 401 }
      );
    }

    const jwtTier = readTierFromAccessToken(refreshData?.session ?? null);

    // JWT claim is set by the custom access token hook — trust it for known values.
    if (jwtTier === 'premium' || jwtTier === 'premium_plus') {
      return NextResponse.json<ApiResponse<{ tier: SubscriptionTier }>>({
        data: { tier: jwtTier },
      });
    }

    // Fallback: DB lookup for sessions where the claim is stale or absent.
    const userId = await getAuthenticatedUserId(supabase);
    if (userId === null) {
      return NextResponse.json<ApiResponse<{ tier: SubscriptionTier }>>({ data: { tier: 'free' } });
    }

    const { data: subscription, error: subError } = await supabase
      .from('Subscription')
      .select('tier')
      .eq('user_id', userId)
      .single();

    // PGRST116 = no rows — the user simply has no subscription record yet (free tier)
    if (subError && subError.code !== 'PGRST116') {
      throw subError;
    }

    const tier: SubscriptionTier = (subscription?.tier as SubscriptionTier) ?? 'free';
    return NextResponse.json<ApiResponse<{ tier: SubscriptionTier }>>({ data: { tier } });
  } catch (error) {
    console.error('[GET /api/subscription]', error);
    return NextResponse.json<ApiError>(
      { error: 'Internal Server Error', message: 'Something went wrong', statusCode: 500 },
      { status: 500 }
    );
  }
}
