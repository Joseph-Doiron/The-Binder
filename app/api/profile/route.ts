// =============================================================================
// ROUTE HANDLER — DELETE /api/profile
// =============================================================================
// DELETE — permanently deletes the authenticated user's account and all data.
//
// Note: profile username updates are handled by the updateProfile Server Action
//       in app/actions/profile.ts — no PATCH route handler is needed.
//
// Auth:   Supabase — user must be signed in (401 otherwise)
// =============================================================================

// AI-assisted: authenticates user then uses service-role admin client to permanently delete the auth account
import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseClient } from '@/lib/supabase/server';
import type { ApiResponse, ApiError } from '@/types';

// AI-assisted: authenticates user then uses service-role admin client to permanently delete the auth account
export async function DELETE(_request: NextRequest) {
  try {
    const supabase = await createSupabaseClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json<ApiError>(
        { error: 'Unauthorized', message: 'You must be signed in.', statusCode: 401 },
        { status: 401 }
      );
    }

    const { data: profile, error: profileError } = await supabase
      .from('User')
      .select('user_id')
      .eq('auth_user_id', user.id)
      .single();

    if (profileError || !profile) {
      return NextResponse.json<ApiError>(
        { error: 'Not Found', message: 'User profile not found.', statusCode: 404 },
        { status: 404 }
      );
    }

    const userId = profile.user_id;

    // Use the service-role admin client — never exposed client-side.
    // Required for: bypassing RLS on deletions + auth.admin.deleteUser().
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // ── Step 1: delete tables with NO ACTION FK (not covered by CASCADE) ──
    // Order matters: remove dependents before the User row itself.
    await Promise.all([
      supabaseAdmin.from('Bounty').delete().eq('user_id', userId),
      supabaseAdmin.from('UserCard').delete().eq('user_id', userId),
      supabaseAdmin.from('Subscription').delete().eq('user_id', userId),
    ]);

    // ── Step 2: delete the User row ────────────────────────────────────────
    // Cascades to: Collection → CardCollection, AiUsage
    const { error: userDeleteError } = await supabaseAdmin
      .from('User')
      .delete()
      .eq('user_id', userId);

    if (userDeleteError) {
      console.error('[DELETE /api/profile] failed to delete public.User row', userDeleteError);
      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Could not delete account. Please try again.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    // ── Step 3: delete the auth account ───────────────────────────────────
    // Removes auth.users + auth.identities (all providers, incl. GitHub OAuth).
    // Invalidates all active sessions immediately.
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(user.id);

    if (deleteError) {
      console.error('[DELETE /api/profile] auth.admin.deleteUser failed', deleteError);
      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Could not delete account. Please try again.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    return NextResponse.json<ApiResponse<{ deleted: true }>>({ data: { deleted: true } });
  } catch (error) {
    console.error('[DELETE /api/profile]', error);
    return NextResponse.json<ApiError>(
      { error: 'Internal Server Error', message: 'Something went wrong.', statusCode: 500 },
      { status: 500 }
    );
  }
}
