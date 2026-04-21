'use server';

// =============================================================================
// SERVER ACTION — updateProfile
// =============================================================================
// Replaces the PATCH /api/profile route handler for form-based mutations.
// Called directly from ProfileForm via useActionState — no fetch() needed.
// =============================================================================

// AI-assisted: validates and updates the authenticated user's username; revalidates the profile page cache
import { revalidatePath } from 'next/cache';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { updateProfileSchema } from '@/lib/schemas/profile';
import type { ActionState } from '@/types';

type ProfileActionState = ActionState<{ username: string }>;

export async function updateProfile(
  _prevState: ProfileActionState,
  formData: FormData
): Promise<ProfileActionState> {
  const supabase = await createSupabaseClient();
  const userId = await getAuthenticatedUserId(supabase);

  if (userId === null) {
    return { status: 'error', message: 'You must be signed in.' };
  }

  const rawUsername = formData.get('username');

  const parsed = updateProfileSchema.safeParse({ username: rawUsername });
  if (!parsed.success) {
    return {
      status: 'error',
      message: parsed.error.issues[0]?.message ?? 'Invalid input.',
    };
  }

  const { username } = parsed.data;

  const { error: updateError } = await supabase
    .from('User')
    .update({ username })
    .eq('user_id', userId);

  if (updateError) {
    // 23505 = unique_violation — username already taken
    if (updateError.code === '23505') {
      return { status: 'error', message: 'That username is already taken.' };
    }
    console.error('[updateProfile]', updateError);
    return { status: 'error', message: 'Could not save changes. Please try again.' };
  }

  revalidatePath('/profile');
  return { status: 'success', data: { username }, message: 'Profile updated.' };
}
