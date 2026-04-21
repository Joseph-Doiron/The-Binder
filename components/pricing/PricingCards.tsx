'use client';

// AI-assisted: interactive pricing tier card grid with auth-aware CTA buttons.
// Upgrade flow: navigates to /premium/checkout where the Stripe embedded form renders.

import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import type { SubscriptionTier } from '@/types';

interface PricingCardsProps {
  isLoggedIn: boolean;
  /** The user's current subscription tier, resolved server-side. Defaults to 'free'. */
  currentTier?: SubscriptionTier;
}

// Checkmark icon for feature lists
function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      className="mt-0.5 h-5 w-5 flex-shrink-0 text-primary"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={2}
      stroke="currentColor"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
    </svg>
  );
}

// Dash icon for features not included in a tier
function DashIcon() {
  return (
    <svg
      aria-hidden="true"
      className="mt-0.5 h-5 w-5 flex-shrink-0 text-muted-foreground/40"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={2}
      stroke="currentColor"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14" />
    </svg>
  );
}

interface Feature {
  label: string;
  included: boolean;
}

interface Tier {
  id: 'free' | 'premium' | 'premium_plus';
  name: string;
  price: string;
  priceNote: string;
  description: string;
  features: Feature[];
  ctaLabel: string;
  highlighted: boolean;
  comingSoon: boolean;
  badge?: string;
}

const tiers: Tier[] = [
  {
    id: 'free',
    name: 'Regular',
    price: '$0',
    priceNote: '/month, forever free',
    description: 'Everything you need to start building and managing your card collection.',
    features: [
      { label: 'Search cards across all supported games', included: true },
      { label: 'Create and manage collections', included: true },
      { label: 'Track missing cards', included: true },
      { label: 'CSV export for TCGPlayer bulk listing', included: true },
      { label: 'AI image detection — Pokémon', included: false },
      { label: 'AI image detection — Magic: The Gathering (Beta)', included: false },
      { label: 'AI image detection — Yu-Gi-Oh! (Beta)', included: false },
    ],
    ctaLabel: 'Get Started',
    highlighted: false,
    comingSoon: false,
  },
  {
    id: 'premium',
    name: 'Premium',
    price: '$19.65',
    priceNote: 'during beta',
    description:
      'For serious collectors. Scan your Pokémon cards with your camera and let AI identify them instantly.',
    features: [
      { label: 'Everything in Regular', included: true },
      { label: 'Send 100 images to our custom AI for card identification', included: true },
      { label: 'AI image detection — Pokémon', included: true },
      { label: 'AI image detection — Magic: The Gathering (Beta)', included: false },
      { label: 'AI image detection — Yu-Gi-Oh! (Beta)', included: false },
    ],
    ctaLabel: 'Upgrade to Premium',
    highlighted: true,
    comingSoon: false,
    badge: 'Get it before the price increase!',
  },
  {
    id: 'premium_plus',
    name: 'Premium Plus',
    price: '$26.84',
    priceNote: '',
    description: 'Get even more AI card searches.',
    features: [
      { label: 'Everything in Premium', included: true },
      { label: 'Send 300 images to our custom AI for card identification', included: true },
    ],
    ctaLabel: 'Upgrade to Premium Plus',
    highlighted: false,
    comingSoon: false,
  },
];

export default function PricingCards({ isLoggedIn, currentTier = 'free' }: PricingCardsProps) {
  const router = useRouter();

  // AI-assisted: navigates to /premium/checkout where the Stripe embedded form renders;
  // tier update happens only after the Stripe webhook confirms payment
  function handlePremiumClick() {
    if (!isLoggedIn) {
      router.push('/login');
      return;
    }
    router.push('/premium/checkout');
  }

  // AI-assisted: premium_plus checkout — unauthenticated users go to login, all others go to checkout
  function handlePremiumPlusClick() {
    if (!isLoggedIn) {
      router.push('/login');
      return;
    }
    router.push('/premium/checkout?tier=premium_plus');
  }

  function handleFreeClick() {
    if (isLoggedIn) {
      router.push('/dashboard');
    } else {
      router.push('/signup');
    }
  }

  return (
    <div>
      {/* Tier cards */}
      <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
        {tiers.map((tier) => {
          const isCurrentPlan = currentTier === tier.id;

          return (
            <div
              key={tier.id}
              className={cn(
                'flex flex-col rounded-xl border p-8 transition-shadow',
                tier.comingSoon
                  ? 'border-border bg-muted/30 opacity-75'
                  : tier.highlighted
                    ? 'border-primary bg-primary/5 shadow-lg'
                    : 'border-border bg-background'
              )}
            >
              {/* Badge — "Current Plan" shown only for non-free tiers the user is subscribed to */}
              {isCurrentPlan && tier.id !== 'free' ? (
                <span className="mb-4 inline-block self-start rounded-full bg-green-600 px-3 py-1 text-xs font-medium text-white">
                  Current Plan
                </span>
              ) : (
                tier.badge && (
                  <span
                    className={cn(
                      'mb-4 inline-block self-start rounded-full px-3 py-1 text-xs font-medium',
                      tier.comingSoon
                        ? 'bg-muted text-muted-foreground'
                        : 'bg-primary text-primary-foreground'
                    )}
                  >
                    {tier.badge}
                  </span>
                )
              )}

              {/* Name + description */}
              <h3 className="text-xl font-semibold text-foreground">{tier.name}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{tier.description}</p>

              {/* Price */}
              <div className="mt-6">
                <span className="text-4xl font-bold text-foreground">{tier.price}</span>
                <span className="ml-1 text-sm text-muted-foreground">{tier.priceNote}</span>
              </div>

              {/* Features */}
              <ul className="mt-8 flex-1 space-y-3">
                {tier.features.map((feature) => (
                  <li
                    key={feature.label}
                    className="flex items-start gap-3 text-sm text-muted-foreground"
                  >
                    {feature.included ? <CheckIcon /> : <DashIcon />}
                    <span className={feature.included ? 'text-foreground' : undefined}>
                      {feature.label}
                    </span>
                  </li>
                ))}
              </ul>

              {/* CTA */}
              <div className="mt-8">
                {tier.id === 'free' && (
                  <button
                    onClick={handleFreeClick}
                    className="block w-full rounded-lg border border-border px-4 py-3 text-center text-sm font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    {isLoggedIn ? 'Go to Dashboard' : tier.ctaLabel}
                  </button>
                )}

                {tier.id === 'premium' && (
                  <button
                    onClick={handlePremiumClick}
                    disabled={isCurrentPlan}
                    aria-disabled={isCurrentPlan}
                    className={cn(
                      'block w-full rounded-lg px-4 py-3 text-center text-sm font-medium transition-colors',
                      isCurrentPlan
                        ? 'cursor-default border border-green-600 text-green-600'
                        : 'bg-primary text-primary-foreground hover:bg-primary/90'
                    )}
                  >
                    {isCurrentPlan ? 'Current Plan' : tier.ctaLabel}
                  </button>
                )}

                {tier.id === 'premium_plus' && (
                  <button
                    onClick={handlePremiumPlusClick}
                    disabled={isCurrentPlan}
                    aria-disabled={isCurrentPlan}
                    className={cn(
                      'block w-full rounded-lg px-4 py-3 text-center text-sm font-medium transition-colors',
                      isCurrentPlan
                        ? 'cursor-default border border-green-600 text-green-600'
                        : 'bg-primary text-primary-foreground hover:bg-primary/90'
                    )}
                  >
                    {isCurrentPlan ? 'Current Plan' : tier.ctaLabel}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
