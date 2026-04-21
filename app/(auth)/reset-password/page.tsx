import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import ResetPasswordForm from '@/components/auth/ResetPasswordForm';
import { createSupabaseClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Reset Password',
  description: 'Enter your new password to reset your account.',
};

export default async function ResetPasswordPage(
  // The callback route handles token exchange and passes `?error=` if something fails
  // The reset-password page is only reached after successful token verification.
  { searchParams }: { searchParams: Promise<{ error?: string }> }
) {
  const { error } = await searchParams;

  const supabaseConfigured =
    !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseConfigured) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
        <div className="rounded-lg border border-border bg-muted/30 px-6 py-8 text-center">
          <h1 className="text-xl font-semibold text-foreground">Authentication not configured</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Supabase environment variables are missing. See{' '}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">SETUP.md</code> for configuration
            instructions.
          </p>
        </div>
      </div>
    );
  }

  // AI-assisted: verify user has an active session (established by the callback route).
  // If not, redirect to forgot-password to request a new reset link.
  const supabase = await createSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    // No active session — the reset link was invalid or expired
    redirect('/forgot-password?error=expired_link');
  }

  // If there's an error from the callback route (expired token, invalid token, etc.)
  const resetError =
    error === 'email_confirmation_failed'
      ? 'The reset link is invalid or has expired. Please request a new one.'
      : error
        ? `Error: ${error}`
        : null;

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-foreground">Create a new password</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {
              "Enter your new password below. Make sure it's secure and different from your previous password."
            }
          </p>
        </div>

        <div className="mt-8">
          <ResetPasswordForm initialError={resetError} />
        </div>
      </div>
    </div>
  );
}
