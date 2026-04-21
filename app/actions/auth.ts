'use server';

import { createSupabaseClient } from '@/lib/supabase/server';
import type { ActionState } from '@/types';

// AI-assisted: resends the Supabase signup verification email for the given address.
// Rate limiting is handled by Supabase's own send limits; no additional limiter needed here.
export async function resendVerificationEmail(
  _prevState: ActionState<null>,
  formData: FormData
): Promise<ActionState<null>> {
  const email = formData.get('email');

  if (typeof email !== 'string' || !email.trim()) {
    return { status: 'error', message: 'Email address is required.' };
  }

  try {
    const supabase = await createSupabaseClient();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: {
        emailRedirectTo: `${appUrl}/auth/callback`,
      },
    });

    if (error) {
      return { status: 'error', message: 'Could not resend the email. Please try again.' };
    }

    return { status: 'success', message: 'Verification email sent! Check your inbox.' };
  } catch {
    return { status: 'error', message: 'Something went wrong. Please try again.' };
  }
}
