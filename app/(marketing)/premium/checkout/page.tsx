'use client';

// =============================================================================
// PREMIUM CHECKOUT PAGE — /premium/checkout
// =============================================================================
// Fetches a Stripe Checkout Session client secret on mount, then renders the
// embedded checkout form. Redirects to /login if not authenticated.
// =============================================================================

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { loadStripe } from '@stripe/stripe-js';
import { EmbeddedCheckoutProvider, EmbeddedCheckout } from '@stripe/react-stripe-js';
import Link from 'next/link';

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!);

type Status = 'loading' | 'confirming' | 'upgrading' | 'ready' | 'error';

// AI-assisted: formats a Stripe amount (smallest currency unit) into a display string
function formatAmount(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: currency.toUpperCase(),
  }).format(amount / 100);
}

export default function PremiumCheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <p className="text-sm text-muted-foreground">Loading checkout…</p>
        </div>
      }
    >
      <PremiumCheckoutContent />
    </Suspense>
  );
}

function PremiumCheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // AI-assisted: store tier in state so it's stable across re-renders;
  // searchParams can return null before hydration, causing isPremiumPlus to flicker to false
  const [tier] = useState<'premium' | 'premium_plus'>(() =>
    searchParams.get('tier') === 'premium_plus' ? 'premium_plus' : 'premium'
  );
  const isPremiumPlus = tier === 'premium_plus';
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // AI-assisted: stores the proration preview amount/currency for the confirmation screen
  const [upgradePreview, setUpgradePreview] = useState<{ amount: number; currency: string } | null>(
    null
  );

  useEffect(() => {
    if (isPremiumPlus) {
      // AI-assisted: for premium → premium_plus upgrades, fetch a proration preview first
      // so the user can confirm how much will be charged before committing
      fetch('/api/subscription/upgrade-preview')
        .then(async (res) => {
          if (res.status === 401) {
            router.push('/login');
            return;
          }
          if (!res.ok) {
            const body = (await res.json()) as { message?: string };
            setErrorMessage(body.message ?? 'Could not load upgrade preview. Please try again.');
            setStatus('error');
            return;
          }
          const data = (await res.json()) as {
            needsConfirmation: boolean;
            amount?: number;
            currency?: string;
          };
          if (data.needsConfirmation && data.amount !== undefined && data.currency) {
            setUpgradePreview({ amount: data.amount, currency: data.currency });
            setStatus('confirming');
          } else {
            // Free user upgrading directly to premium_plus — go straight to checkout
            startCheckoutSession();
          }
        })
        .catch(() => {
          setErrorMessage('Connection error. Please try again.');
          setStatus('error');
        });
    } else {
      startCheckoutSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, tier]);

  function startCheckoutSession() {
    fetch('/api/subscription/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tier }),
    })
      .then(async (res) => {
        if (res.status === 401) {
          router.push('/login');
          return;
        }
        if (!res.ok) {
          const body = (await res.json()) as { message?: string };
          setErrorMessage(body.message ?? 'Something went wrong. Please try again.');
          setStatus('error');
          return;
        }
        const body = (await res.json()) as { data?: { clientSecret?: string; upgraded?: boolean } };
        const data = body.data ?? {};
        if (data.upgraded) {
          router.push('/premium/success');
          return;
        }
        setClientSecret(data.clientSecret ?? null);
        setStatus('ready');
      })
      .catch(() => {
        setErrorMessage('Connection error. Please try again.');
        setStatus('error');
      });
  }

  function confirmUpgrade() {
    setStatus('upgrading');
    fetch('/api/subscription/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tier }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = (await res.json()) as { message?: string };
          setErrorMessage(body.message ?? 'Upgrade failed. Please try again.');
          setStatus('error');
          return;
        }
        const body = (await res.json()) as { data?: { upgraded?: boolean } };
        const data = body.data ?? {};
        if (data.upgraded) {
          router.push('/premium/success');
        }
      })
      .catch(() => {
        setErrorMessage('Connection error. Please try again.');
        setStatus('error');
      });
  }

  if (status === 'error') {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
        <p className="text-sm text-destructive">{errorMessage}</p>
        <Link
          href="/premium"
          className="mt-4 text-sm text-primary underline-offset-2 hover:underline"
        >
          Back to pricing
        </Link>
      </div>
    );
  }

  // AI-assisted: confirmation screen shown to premium users before the upgrade charge
  if (status === 'confirming' && upgradePreview) {
    const formattedAmount = formatAmount(upgradePreview.amount, upgradePreview.currency);
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-4">
        <div className="w-full max-w-md rounded-xl border border-border bg-background p-8 shadow-sm">
          <h1 className="text-2xl font-bold text-foreground">Confirm Upgrade</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            You&apos;re upgrading from <strong className="text-foreground">Premium</strong> to{' '}
            <strong className="text-foreground">Premium Plus</strong>.
          </p>
          <div className="mt-6 rounded-lg border border-amber-300 bg-amber-50 px-4 py-4 dark:border-amber-700 dark:bg-amber-900/20">
            <p className="text-sm text-amber-800 dark:text-amber-300">
              Your card on file will be charged <strong>{formattedAmount}</strong> now for the
              remainder of your current billing period. Future billing cycles will be charged at the
              Premium Plus rate.
            </p>
          </div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              onClick={confirmUpgrade}
              className="flex-1 rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Confirm &amp; Upgrade
            </button>
            <Link
              href="/premium"
              className="flex-1 rounded-lg border border-border px-4 py-3 text-center text-sm font-medium text-foreground transition-colors hover:bg-muted"
            >
              Cancel
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (status === 'upgrading') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-muted-foreground">Upgrading your plan…</p>
      </div>
    );
  }

  if (status === 'loading' || !clientSecret) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading checkout…</p>
      </div>
    );
  }

  return (
    <div className="px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl">
        {/* Header */}
        <div className="mb-10 text-center">
          <h1 className="text-4xl font-bold tracking-tight text-foreground">
            {isPremiumPlus ? 'Upgrade to Premium Plus' : 'Upgrade to Premium'}
          </h1>
          <p className="mt-3 text-muted-foreground">
            {isPremiumPlus
              ? 'Unlock 300 AI identifications per month plus MTG and Yu-Gi-Oh! support.'
              : 'Unlock AI card detection and 100 identifications per month.'}
          </p>
          <Link
            href="/premium"
            className="mt-4 inline-block text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
          >
            ← Back to pricing
          </Link>
        </div>

        <EmbeddedCheckoutProvider stripe={stripePromise} options={{ clientSecret }}>
          <EmbeddedCheckout />
        </EmbeddedCheckoutProvider>
      </div>
    </div>
  );
}
