import Link from 'next/link';
import { GitHubOAuthButton } from '@/components/auth/GitHubOAuthButton';
import LoginForm from '@/components/auth/LoginForm';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  const supabaseConfigured =
    !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const oauthError =
    error === 'oauth_failed'
      ? 'GitHub sign-in failed. Please try again.'
      : error === 'email_confirmation_failed'
        ? 'The confirmation link has expired or is invalid. Please request a new one.'
        : null;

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
          <h1 className="text-3xl font-bold text-foreground">Welcome back</h1>
          <p className="mt-2 text-sm text-muted-foreground">Log in to your Binder account</p>
        </div>

        <LoginForm initialError={oauthError ?? error ?? null} />

        {/* Divider */}
        <div className="mt-6 flex items-center gap-4">
          <div className="h-px flex-1 bg-border" />
          <span className="text-xs text-muted-foreground">or continue with</span>
          <div className="h-px flex-1 bg-border" />
        </div>

        <GitHubOAuthButton />

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Don&apos;t have an account?{' '}
          <Link href="/signup" className="font-medium text-primary hover:text-primary/90">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}
