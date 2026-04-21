import type { Metadata } from 'next';
import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';

export const metadata: Metadata = {
  title: 'Forgot Password',
  description: 'Reset your password by entering your email address.',
};

export default async function ForgotPasswordPage() {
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

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-foreground">Reset your password</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {"Enter your email address and we'll send you a link to reset your password"}
          </p>
        </div>

        <div className="mt-8">
          <ForgotPasswordForm />
        </div>
      </div>
    </div>
  );
}
