'use client';

// AI-assisted: reads the current pathname to suppress Navbar and Footer on
// auth pages (login, signup, mfa-challenge, verify-email). Navbar and Footer
// are async Server Components passed in as React nodes so they are not
// re-rendered client-side — they are simply conditionally included in the tree.

import { usePathname } from 'next/navigation';
import PageTransition from '@/components/layout/PageTransition';

const AUTH_PATHS = ['/login', '/signup', '/mfa-challenge', '/verify-email'];

type ConditionalShellProps = {
  navbar: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
};

export default function ConditionalShell({ navbar, footer, children }: ConditionalShellProps) {
  const pathname = usePathname();
  const isAuthPage = AUTH_PATHS.some((p) => pathname.startsWith(p));

  return (
    <>
      {!isAuthPage && navbar}
      <main className="min-h-screen">
        <PageTransition>{children}</PageTransition>
      </main>
      {!isAuthPage && footer}
    </>
  );
}
