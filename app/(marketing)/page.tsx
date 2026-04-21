import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { redirect } from 'next/navigation';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { createSupabaseClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Home',
  description:
    'Track, search, and manage your trading card collection across Magic: The Gathering, Pokémon, and Yu-Gi-Oh.',
};

// AI-assisted: fetches aggregate site stats using the service-role client to bypass
// RLS. Runs server-side only in a Server Component — never exposed to the client.
async function getSiteStats(): Promise<{
  cardsTracked: number | null;
  collectionsCreated: number | null;
  collectors: number | null;
}> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return { cardsTracked: null, collectionsCreated: null, collectors: null };
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

  const [cardsResult, collectionsResult, usersResult] = await Promise.all([
    supabaseAdmin.from('CardCollection').select('card_id', { count: 'exact', head: true }),
    supabaseAdmin.from('Collection').select('collection_id', { count: 'exact', head: true }),
    supabaseAdmin.from('User').select('user_id', { count: 'exact', head: true }),
  ]);

  return {
    cardsTracked: cardsResult.error ? null : (cardsResult.count ?? null),
    collectionsCreated: collectionsResult.error ? null : (collectionsResult.count ?? null),
    collectors: usersResult.error ? null : (usersResult.count ?? null),
  };
}

// AI-assisted: cache site stats for 1 hour — these change infrequently and the
// page receives unauthenticated traffic, so re-querying on every request is wasteful.
const getCachedSiteStats = unstable_cache(getSiteStats, ['home-site-stats'], {
  revalidate: 3600,
});

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ home?: string }>;
}) {
  // AI-assisted: redirect authenticated users to /dashboard on fresh visits.
  // If ?home is present (e.g. from logo click), skip the redirect so logged-in
  // users can still view the marketing homepage intentionally.
  // Uses getUser() directly instead of getAuthenticatedUserId() to avoid
  // unnecessary AAL check + User table lookup — we only need to know if
  // someone is signed in, not their app user_id.
  const supabase = await createSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { home } = await searchParams;

  if (user !== null && home === undefined) {
    redirect('/dashboard');
  }

  const stats = await getCachedSiteStats();

  return (
    <main>
      {/* --- Hero Section --- */}
      <section className="relative min-h-130 overflow-hidden sm:min-h-140">
        {/* Background image */}
        <Image
          src="/TableOfCards.png"
          alt=""
          fill
          priority
          className="object-cover"
          sizes="100vw"
        />
        {/* Blue-tinted dark overlay */}
        <div
          className="absolute inset-0"
          style={{ background: 'rgba(30, 60, 120, 0.55)' }}
          aria-hidden="true"
        />
        {/* Left-darker gradient overlay */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to right, rgba(0, 0, 0, 0.35) 0%, rgba(0, 0, 0, 0.08) 60%, transparent 100%)',
          }}
          aria-hidden="true"
        />

        {/* Hero content */}
        <div className="relative z-10 mx-auto flex max-w-7xl flex-col justify-center px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
          <div className="flex flex-col items-start gap-8 sm:flex-row sm:items-center">
            <div className="flex-1">
              <h1
                className="max-w-2xl text-3xl font-bold text-white sm:text-4xl lg:text-6xl"
                style={{ textShadow: '0 2px 8px rgba(0,0,0,0.5)' }}
              >
                Your Cards, All in One Place
              </h1>
              <p
                className="mt-4 max-w-xl text-base text-white/90 sm:text-lg lg:text-xl"
                style={{ textShadow: '0 2px 8px rgba(0,0,0,0.5)' }}
              >
                The Binder helps you track, search, and manage your trading card collection across
                Magic: The Gathering, Pokémon, and Yu-Gi-Oh.
              </p>
            </div>
            <div className="hidden sm:block shrink-0 rounded-xl border border-white/20 bg-white/10 p-3 backdrop-blur-md">
              <Image
                src="/qr-code.jpg"
                alt="QR code to quickly access The Binder"
                width={200}
                height={200}
                className="rounded-lg"
              />
            </div>
          </div>
          <div className="mt-8 flex justify-center">
            {/* AI-assisted: show dashboard link for signed-in users, signup for guests */}
            <Link
              href={user !== null ? '/dashboard' : '/signup'}
              className="rounded-lg bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 sm:px-8 sm:py-3 sm:text-base"
            >
              {user !== null ? 'Go to Dashboard' : 'Sign Up for Free'}
            </Link>
          </div>

          {/* Floating frosted-glass promo card */}
          <div className="pointer-events-none mt-10 flex justify-center sm:justify-end sm:absolute sm:bottom-10 sm:right-6 lg:right-8">
            <div className="pointer-events-auto rounded-xl border border-white/20 bg-white/10 px-5 py-4 backdrop-blur-md">
              <p className="text-sm font-semibold text-white">
                ✨ AI Card Search — Available with Premium
              </p>
              <Link
                href="/premium"
                className="mt-1 inline-block text-xs font-medium text-white/80 underline underline-offset-2 hover:text-white"
              >
                Learn More
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* --- How It Works Section --- */}
      <section className="bg-background py-16 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center text-2xl font-bold text-foreground sm:text-3xl">
            How It Works
          </h2>
          <div className="mt-12 grid grid-cols-1 gap-10 sm:grid-cols-3">
            {/* Step 1 */}
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground">
                1
              </div>
              <h3 className="mt-4 text-lg font-semibold text-foreground">Sign Up</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Create your free account in seconds — no credit card required.
              </p>
            </div>
            {/* Step 2 */}
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground">
                2
              </div>
              <h3 className="mt-4 text-lg font-semibold text-foreground">Add Your Cards</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Search by name or set, then add cards to your custom collections.
              </p>
            </div>
            {/* Step 3 */}
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground">
                3
              </div>
              <h3 className="mt-4 text-lg font-semibold text-foreground">Track Your Collection</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Browse your cards, track what you own, and see your progress at a glance.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* --- Onboarding Promo Strip --- */}
      <section className="bg-primary/10 py-10">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
          {/* CTA copy for the guided tour entry point */}
          <p className="text-lg font-bold text-foreground">New here? Let us show you around.</p>
          <div className="mt-4 flex justify-center">
            <Link
              href="/onboarding"
              className="rounded-lg bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 sm:px-8 sm:py-3 sm:text-base"
            >
              Start Guided Tour
            </Link>
          </div>
        </div>
      </section>

      {/* --- Live Site Stats Row --- */}
      <section className="bg-background py-12 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="flex justify-center gap-2 sm:grid sm:grid-cols-3 sm:gap-8">
            <div className="flex h-24 w-24 flex-col items-center justify-center rounded-xl border border-border bg-background p-2 sm:h-auto sm:w-auto sm:p-8 text-center">
              <p className="text-lg sm:text-4xl font-bold text-foreground">
                {stats.cardsTracked !== null ? stats.cardsTracked.toLocaleString() : '—'}
              </p>
              <p className="mt-1 sm:mt-2 text-xs sm:text-sm font-medium text-muted-foreground">
                Cards Tracked
              </p>
            </div>
            <div className="flex h-24 w-24 flex-col items-center justify-center rounded-xl border border-border bg-background p-2 sm:h-auto sm:w-auto sm:p-8 text-center">
              <p className="text-lg sm:text-4xl font-bold text-foreground">
                {stats.collectionsCreated !== null
                  ? stats.collectionsCreated.toLocaleString()
                  : '—'}
              </p>
              <p className="mt-1 sm:mt-2 text-xs sm:text-sm font-medium text-muted-foreground">
                Collections Created
              </p>
            </div>
            <div className="flex h-24 w-24 flex-col items-center justify-center rounded-xl border border-border bg-background p-2 sm:h-auto sm:w-auto sm:p-8 text-center">
              <p className="text-lg sm:text-4xl font-bold text-foreground">
                {stats.collectors !== null ? stats.collectors.toLocaleString() : '—'}
              </p>
              <p className="mt-1 sm:mt-2 text-xs sm:text-sm font-medium text-muted-foreground">
                Collectors
              </p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
