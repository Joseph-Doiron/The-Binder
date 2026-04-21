// =============================================================================
// ROUTE HANDLER — PATCH /api/admin/users/[userId]
// =============================================================================
// Updates the role of a user. Admin only.
// Prevents an admin from removing their own admin role.
//
// Auth: caller must be signed in AND have role = 'admin'
// Uses service-role client to bypass RLS for cross-user updates.
// =============================================================================

import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserDatabaseId, isCurrentUserAdmin } from '@/lib/admin';
import type { ApiResponse, ApiError, UserRole } from '@/types';
import { adminUpdateUserRoleSchema } from '@/lib/schemas/admin';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    // ── Step 1: verify the caller is an authenticated admin ─────────────────
    const isAdmin = await isCurrentUserAdmin();
    if (!isAdmin) {
      return NextResponse.json<ApiError>(
        { error: 'Forbidden', message: 'Admin access required.', statusCode: 403 },
        { status: 403 }
      );
    }

    const callerUserId = await getCurrentUserDatabaseId();

    if (callerUserId === null) {
      return NextResponse.json<ApiError>(
        { error: 'Not Found', message: 'User profile not found.', statusCode: 404 },
        { status: 404 }
      );
    }

    // ── Step 2: parse and validate the request body ─────────────────────────
    const body: unknown = await request.json();

    // AI-assisted: validates role update body with Zod
    const parsed = adminUpdateUserRoleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json<ApiError>(
        {
          error: 'Bad Request',
          message: parsed.error.issues[0]?.message ?? '`role` is required.',
          statusCode: 400,
        },
        { status: 400 }
      );
    }

    const { role } = parsed.data;

    // ── Step 3: prevent self-demotion ────────────────────────────────────────
    const { userId } = await params;
    const targetId = parseInt(userId, 10);

    if (isNaN(targetId)) {
      return NextResponse.json<ApiError>(
        { error: 'Bad Request', message: 'Invalid user ID.', statusCode: 400 },
        { status: 400 }
      );
    }

    if (targetId === callerUserId && role !== 'admin') {
      return NextResponse.json<ApiError>(
        {
          error: 'Forbidden',
          message: 'You cannot remove your own admin role.',
          statusCode: 403,
        },
        { status: 403 }
      );
    }

    // ── Step 4: update the role using service-role client (bypasses RLS) ────
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const { error: updateError } = await supabaseAdmin
      .from('User')
      .update({ role })
      .eq('user_id', targetId);

    if (updateError) throw updateError;

    const { data: targetProfile } = await supabaseAdmin
      .from('User')
      .select('auth_user_id')
      .eq('user_id', targetId)
      .single();

    if (targetProfile?.auth_user_id) {
      if (role === 'admin') {
        // Promotion: update app_metadata so the middleware's getUser() returns the
        // new role immediately. The affected user stays logged in and gets access
        // on their next request — no logout required.
        const { error: metaError } = await supabaseAdmin.auth.admin.updateUserById(
          targetProfile.auth_user_id,
          { app_metadata: { user_role: 'admin' } }
        );
        if (metaError) {
          console.error(
            '[PATCH /api/admin/users/[userId]] updateUserById failed:',
            metaError.message
          );
        }
      } else {
        // Demotion: must force sign-out. The middleware is JWT-only and uses AND
        // logic — a stale JWT claim of 'admin' keeps passing the check even after
        // app_metadata is updated. Invalidating the session is the only way to
        // ensure the demoted role takes effect immediately at the edge.
        const { error: signOutError } = await supabaseAdmin.auth.admin.signOut(
          targetProfile.auth_user_id
        );
        if (signOutError) {
          console.error('[PATCH /api/admin/users/[userId]] sign-out failed:', signOutError.message);
        }
      }
    }

    return NextResponse.json<ApiResponse<{ userId: number; role: UserRole }>>({
      data: { userId: targetId, role: role as UserRole },
    });
  } catch (error) {
    console.error('[PATCH /api/admin/users/[userId]]', error);
    return NextResponse.json<ApiError>(
      { error: 'Internal Server Error', message: 'Something went wrong.', statusCode: 500 },
      { status: 500 }
    );
  }
}
