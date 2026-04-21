import type { Metadata } from 'next';
import Link from 'next/link';
import { ResendVerificationButton } from '@/components/auth/ResendVerificationButton';

export const metadata: Metadata = {
  title: 'Check Your Email',
  description: 'A verification email has been sent to your inbox.',
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const { email } = await searchParams;
  const decodedEmail = email ? decodeURIComponent(email) : null;

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md text-center">
        <h1 className="text-3xl font-bold text-foreground">Check your email</h1>

        <p className="mt-4 text-sm text-muted-foreground">
          We&apos;ve sent a verification link to{' '}
          {decodedEmail ? (
            <strong className="text-foreground">{decodedEmail}</strong>
          ) : (
            'your inbox'
          )}
          . Click the link in the email to activate your account.
        </p>

        <p className="mt-2 text-sm text-muted-foreground">
          Can&apos;t find it? Check your <strong>spam or junk folder</strong>.
        </p>

        {decodedEmail && <ResendVerificationButton email={decodedEmail} />}

        <p className="mt-6 text-sm text-muted-foreground">
          Wrong email?{' '}
          <Link href="/signup" className="font-medium text-primary hover:text-primary/90">
            Sign up again
          </Link>
        </p>
      </div>
    </div>
  );
}
