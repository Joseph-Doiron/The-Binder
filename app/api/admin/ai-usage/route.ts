// =============================================================================
// ROUTE HANDLER — GET /api/admin/ai-usage?days=7|30|90
// =============================================================================
// Returns daily AI identification totals for the requested number of days.
// Fills in zeros for days with no activity so the chart has a complete series.
//
// Auth: caller must be signed in AND have role = 'admin'
// Uses service-role client to bypass RLS on AiUsageDailyTotal.
// =============================================================================

import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { isCurrentUserAdmin } from '@/lib/admin';
import type { ApiError } from '@/types';
import { adminAiUsageParamsSchema } from '@/lib/schemas/admin';

export interface AiUsageDayPoint {
  date: string; // YYYY-MM-DD
  images_sent: number;
  cards_matched: number;
}

export async function GET(request: NextRequest) {
  // ── Auth ───────────────────────────────────────────────────────────────────
  const isAdmin = await isCurrentUserAdmin();
  if (!isAdmin) {
    return NextResponse.json<ApiError>(
      { error: 'Forbidden', message: 'Admin access required.', statusCode: 403 },
      { status: 403 }
    );
  }

  // ── Parse & validate ?days param ──────────────────────────────────────────
  // AI-assisted: validates and defaults days param with Zod (schema always succeeds via .catch)
  const { days } = adminAiUsageParamsSchema.parse({
    days: request.nextUrl.searchParams.get('days') ?? '7',
  });

  // ── Build full date range (oldest → today) ────────────────────────────────
  const today = new Date();
  const dateRange: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    dateRange.push(d.toISOString().slice(0, 10));
  }

  const from = dateRange[0];
  const to = dateRange[dateRange.length - 1];

  // ── Query DB ───────────────────────────────────────────────────────────────
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data, error } = await supabaseAdmin
    .from('AiUsageDailyTotal')
    .select('date, total_count, cards_matched')
    .gte('date', from)
    .lte('date', to)
    .order('date', { ascending: true });

  if (error) {
    console.error('[GET /api/admin/ai-usage]', error.message);
    return NextResponse.json<ApiError>(
      { error: 'Internal Server Error', message: 'Could not fetch usage data.', statusCode: 500 },
      { status: 500 }
    );
  }

  // ── Merge DB rows into the full date range, filling zeros for missing days ─
  const dbByDate = new Map((data ?? []).map((r) => [r.date, r]));
  const points: AiUsageDayPoint[] = dateRange.map((date) => ({
    date,
    images_sent: dbByDate.get(date)?.total_count ?? 0,
    cards_matched: dbByDate.get(date)?.cards_matched ?? 0,
  }));

  return NextResponse.json(points);
}
