// =============================================================================
// AI USAGE — monthly metering helpers
// =============================================================================
// Server-side only. Import only in Route Handlers or Server Components.
//
// AI-assisted: monthly usage check and increment against the AiUsage table
// =============================================================================

import type { SupabaseClient } from '@supabase/supabase-js';
import type { SubscriptionTier } from '@/types';

// -----------------------------------------------------------------------------
// Tier limits — how many AI identifications each tier gets per month.
// Update these values here to change limits across the entire app.
// -----------------------------------------------------------------------------
export const AI_TIER_LIMITS: Record<SubscriptionTier, number> = {
  free: 0,
  premium: 100,
  premium_plus: 300,
};

/** Returns the first day of the current UTC month as a YYYY-MM-01 date string. */
function currentMonthKey(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

/** Returns the ISO timestamp of the first day of next month (usage reset date). */
export function nextResetDate(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
}

/** Returns how many AI identifications the user has used this month. */
export async function getAiUsageThisMonth(
  supabase: SupabaseClient,
  userId: number
): Promise<number> {
  const { data, error } = await supabase
    .from('AiUsage')
    .select('count')
    .eq('user_id', userId)
    .eq('month', currentMonthKey())
    .maybeSingle();

  if (error) throw new Error(`Failed to read AI usage: ${error.message}`);
  return data?.count ?? 0;
}

/**
 * Checks whether the user is allowed to make another AI identification.
 * Returns the usage details alongside the allowed flag.
 */
export async function checkAiUsageAllowed(
  supabase: SupabaseClient,
  userId: number,
  tier: SubscriptionTier
): Promise<{ allowed: boolean; used: number; limit: number }> {
  const limit = AI_TIER_LIMITS[tier];
  const used = await getAiUsageThisMonth(supabase, userId);
  return { allowed: used < limit, used, limit };
}

/**
 * Atomically increments the user's AI usage count for the current month.
 * Uses a database-level upsert (INSERT … ON CONFLICT DO UPDATE) so concurrent
 * requests for the same user/month cannot race past the monthly limit.
 */
export async function incrementAiUsage(supabase: SupabaseClient, userId: number): Promise<void> {
  const { error } = await supabase.rpc('increment_ai_usage', {
    p_user_id: userId,
    p_month: currentMonthKey(),
  });

  if (error) throw new Error(`Failed to increment AI usage: ${error.message}`);
}
