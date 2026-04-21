// =============================================================================
// ROOT LAYOUT
// =============================================================================
// This is the root layout that wraps every page in your application.
// It includes the global font, navbar, and footer.
//
// STUDENT: Update the metadata below with your actual app name and description.
// To change fonts, replace Inter with any Google Font from:
//   https://fonts.google.com/
//
// How to change fonts:
//   1. Import a different font from 'next/font/google'
//   2. Replace `Inter` with your chosen font
//   3. Update the CSS variable name if needed
//   4. Update globals.css to reference the new CSS variable
//
// See /docs/styling.md for detailed font configuration guidance.
// =============================================================================

import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { cookies } from 'next/headers';
import './globals.css';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import ConditionalShell from '@/components/layout/ConditionalShell';
import Providers from '@/components/providers';

// --- Font Configuration ---
// next/font automatically optimizes fonts — no external requests at runtime.
// The font is loaded at build time and served as a local asset.
const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  display: 'swap',
});

// --- Metadata ---
// STUDENT: Replace these placeholder values with your actual app information.
// See /docs/performance.md for more on metadata and SEO.
export const metadata: Metadata = {
  title: {
    default: 'The Binder',
    template: '%s | The Binder',
  },
  description:
    "Your digital archive for physical trading cards. Organise collections, track what you're missing, and export to TCGPlayer.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // AI-assisted: cookie check for footer auth state — zero network cost
  const cookieStore = await cookies();
  const isLoggedIn = cookieStore.getAll().some((c) => c.name.includes('auth-token'));

  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      {/* AI-assisted: anti-FOUC script — runs synchronously before paint to apply the
          saved theme class before React hydrates, preventing a flash to the wrong theme.
          Validates the stored value (only 'dark'|'light' are accepted), clears any invalid
          entry so the system preference fallback works correctly, and wraps everything in
          try/catch so a localStorage SecurityError never breaks page rendering. */}
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var s=localStorage.getItem('theme'),v=s==='dark'||s==='light'?s:null,d=window.matchMedia('(prefers-color-scheme: dark)').matches;if(v===null&&s!==null)localStorage.removeItem('theme');if(v==='dark'||(!v&&d))document.documentElement.classList.add('dark')}catch(e){}})();`,
          }}
        />
      </head>
      <body className="font-sans antialiased">
        <Providers>
          <ConditionalShell navbar={<Navbar />} footer={<Footer isLoggedIn={isLoggedIn} />}>
            {children}
          </ConditionalShell>
        </Providers>
      </body>
    </html>
  );
}
