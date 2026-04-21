// =============================================================================
// AiCardSearch — AI card identification panel (premium-gated)
// =============================================================================
// Shown on the card search page below the standard search form.
// Premium users see the interactive AiCardSearchPanel (camera / file upload).
// Free-tier users see an upgrade prompt.
// =============================================================================

import Link from 'next/link';
import { AiCardSearchPanel } from '@/components/cards/AiCardSearchPanel';
import type { SubscriptionTier } from '@/types';

interface AiCardSearchProps {
  /** Whether the current user has an active premium or premium_plus subscription. */
  isPremium: boolean;
  /** How many AI identifications the user has used this month. */
  usageUsed: number;
  /** The monthly limit for the user's subscription tier. */
  usageLimit: number;
  /** Whether the GleamVision service is currently reachable. */
  isServiceOnline: boolean;
  /** The user's subscription tier — used to show contextual upgrade prompts. */
  subscriptionTier?: SubscriptionTier;
  /**
   * When true (default), renders the section heading and description.
   * Pass false when embedding as tab content where the tab label provides context.
   */
  showHeader?: boolean;
}

// AI-assisted: premium-gated AI card identification panel with usage metering
export function AiCardSearch({
  isPremium,
  usageUsed,
  usageLimit,
  isServiceOnline,
  subscriptionTier,
  showHeader = true,
}: AiCardSearchProps) {
  return (
    <section aria-labelledby="ai-search-heading">
      {showHeader && (
        <>
          {/* --- Section Header --- */}
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="ai-search-heading" className="text-xl font-semibold text-foreground">
              AI Card Identification
            </h2>
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary ring-1 ring-primary/20">
              Premium
            </span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Upload a photo of a card and GleamVision AI will identify it instantly — no typing
            required. The AI service can take up to 30 seconds to become available after inactivity.
          </p>
        </>
      )}

      <div className={showHeader ? 'mt-6' : undefined}>
        {!isPremium ? (
          <UpgradePrompt />
        ) : (
          <AiCardSearchPanel
            initialUsed={usageUsed}
            limit={usageLimit}
            subscriptionTier={subscriptionTier ?? 'premium'}
            isServiceOnline={isServiceOnline}
          />
        )}
      </div>
    </section>
  );
}

// -----------------------------------------------------------------------------
// Upgrade prompt — shown to free-tier users
// -----------------------------------------------------------------------------
function UpgradePrompt() {
  return (
    <div className="flex flex-col items-center rounded-xl border border-border bg-muted/30 px-8 py-12 text-center">
      {/* Lock icon */}
      <svg
        aria-hidden="true"
        className="h-10 w-10 text-muted-foreground/50"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
        />
      </svg>

      <h3 className="mt-4 text-base font-semibold text-foreground">
        AI card identification is a Premium feature
      </h3>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        Upgrade to Premium or Premium+ to use GleamVision AI — snap a photo of any card and let the
        AI identify it for you across Pokémon, Magic: The Gathering, and Yu-Gi-Oh!.
      </p>

      <Link
        href="/premium"
        className="mt-6 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/20"
      >
        View Premium Plans
      </Link>
    </div>
  );
}
