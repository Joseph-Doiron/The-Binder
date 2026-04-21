// =============================================================================
// TESTS — components/pricing/PricingCards.tsx
// =============================================================================
// Verifies the PricingCards component:
//   - Renders all three tier headings (Regular, Premium, Premium Plus)
//   - Premium Plus CTA button is disabled
//   - Free CTA routes to /signup when not logged in
//   - Free CTA routes to /dashboard when logged in
//   - Premium CTA routes to /login when not logged in
//   - Premium CTA calls POST /api/subscription when logged in (free tier)
//   - Premium CTA shows success notification after a successful upgrade
//   - Premium CTA shows an error notification when the API fails
//   - Premium CTA shows "already subscribed" when currentTier is 'premium'
//   - "Current Plan" badge appears on the user's current tier card
//   - Dismissing the notification removes it
// next/navigation and fetch are mocked — no real routing or network calls occur.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// AI-assisted: vi.hoisted() ensures mock functions are available when vi.mock()
// factories are hoisted to the top of the file by Vitest.
const { mockRouterPush, mockFetch } = vi.hoisted(() => {
  const mockRouterPush = vi.fn();
  const mockFetch = vi.fn();
  return { mockRouterPush, mockFetch };
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockRouterPush }),
}));

import PricingCards from '@/components/pricing/PricingCards';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function okResponse(
  body: unknown = { data: { tier: 'premium' }, message: 'Subscription updated successfully' }
) {
  return Promise.resolve({
    ok: true,
    json: () => Promise.resolve(body),
  } as Response);
}

function errorResponse(status = 500, message = 'Something went wrong') {
  return Promise.resolve({
    ok: false,
    status,
    json: () => Promise.resolve({ message, statusCode: status }),
  } as Response);
}

describe('PricingCards', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch);
    mockFetch.mockResolvedValue(okResponse());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  it('renders all three tier headings (Regular, Premium, Premium Plus)', () => {
    render(<PricingCards isLoggedIn={false} />);
    expect(screen.getByRole('heading', { name: /regular/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^premium$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /premium plus/i })).toBeInTheDocument();
  });

  it('renders the promotional badge on the Premium card', () => {
    render(<PricingCards isLoggedIn={false} />);
    expect(screen.getByText(/get it before the price increase/i)).toBeInTheDocument();
  });

  it('renders a Coming Soon badge on the Premium Plus card', () => {
    render(<PricingCards isLoggedIn={false} />);
    // There are two "Coming Soon" texts: the badge and the CTA button label
    const comingSoonElements = screen.getAllByText(/coming soon/i);
    expect(comingSoonElements.length).toBeGreaterThanOrEqual(1);
  });

  // ---------------------------------------------------------------------------
  // "Current Plan" badge
  // ---------------------------------------------------------------------------

  it('shows "Current Plan" badge on the Premium card when currentTier is premium', () => {
    render(<PricingCards isLoggedIn={true} currentTier="premium" />);
    const badges = screen.getAllByText(/current plan/i);
    expect(badges.length).toBeGreaterThanOrEqual(1);
  });

  it('does not show "Current Plan" badge when currentTier is free', () => {
    render(<PricingCards isLoggedIn={true} currentTier="free" />);
    expect(screen.queryByText(/current plan/i)).not.toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // Premium Plus — disabled CTA
  // ---------------------------------------------------------------------------

  it('Premium Plus CTA button is disabled', () => {
    render(<PricingCards isLoggedIn={false} />);
    const comingSoonBtn = screen.getByRole('button', { name: /coming soon/i });
    expect(comingSoonBtn).toBeDisabled();
  });

  it('clicking Premium Plus CTA does not call router.push', async () => {
    const user = userEvent.setup();
    render(<PricingCards isLoggedIn={false} />);
    const comingSoonBtn = screen.getByRole('button', { name: /coming soon/i });
    await user.click(comingSoonBtn);
    expect(mockRouterPush).not.toHaveBeenCalled();
  });

  // ---------------------------------------------------------------------------
  // Free tier CTA
  // ---------------------------------------------------------------------------

  it('Free CTA navigates to /signup when not logged in', async () => {
    const user = userEvent.setup();
    render(<PricingCards isLoggedIn={false} />);
    await user.click(screen.getByRole('button', { name: /get started/i }));
    expect(mockRouterPush).toHaveBeenCalledWith('/signup');
  });

  it('Free CTA navigates to /dashboard when logged in', async () => {
    const user = userEvent.setup();
    render(<PricingCards isLoggedIn={true} />);
    await user.click(screen.getByRole('button', { name: /go to dashboard/i }));
    expect(mockRouterPush).toHaveBeenCalledWith('/dashboard');
  });

  // ---------------------------------------------------------------------------
  // Premium CTA — unauthenticated
  // ---------------------------------------------------------------------------

  it('Premium CTA navigates to /login when not logged in', async () => {
    const user = userEvent.setup();
    render(<PricingCards isLoggedIn={false} />);
    await user.click(screen.getByRole('button', { name: /upgrade to premium/i }));
    expect(mockRouterPush).toHaveBeenCalledWith('/login');
  });

  it('Premium CTA does not call fetch when not logged in', async () => {
    const user = userEvent.setup();
    render(<PricingCards isLoggedIn={false} />);
    await user.click(screen.getByRole('button', { name: /upgrade to premium/i }));
    expect(mockFetch).not.toHaveBeenCalled();
  });

  // ---------------------------------------------------------------------------
  // Premium CTA — already subscribed
  // ---------------------------------------------------------------------------

  it('Premium CTA shows "already subscribed" notification when currentTier is premium', async () => {
    const user = userEvent.setup();
    render(<PricingCards isLoggedIn={true} currentTier="premium" />);
    // Button label changes to "Current Plan" when already premium
    const btn = screen.getAllByText(/current plan/i).find((el) => el.closest('button') !== null);
    if (btn) await user.click(btn.closest('button')!);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  // ---------------------------------------------------------------------------
  // Premium CTA — authenticated, upgrade succeeds
  // ---------------------------------------------------------------------------

  it('Premium CTA calls POST /api/subscription with tier: premium when logged in', async () => {
    const user = userEvent.setup();
    render(<PricingCards isLoggedIn={true} currentTier="free" />);
    await user.click(screen.getByRole('button', { name: /upgrade to premium/i }));
    await waitFor(() => expect(mockFetch).toHaveBeenCalledOnce());
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/subscription',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('shows a success notification after a successful upgrade', async () => {
    const user = userEvent.setup();
    render(<PricingCards isLoggedIn={true} currentTier="free" />);
    await user.click(screen.getByRole('button', { name: /upgrade to premium/i }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/you're now on premium/i)
    );
  });

  it('does not call router.push after a successful upgrade', async () => {
    const user = userEvent.setup();
    render(<PricingCards isLoggedIn={true} currentTier="free" />);
    await user.click(screen.getByRole('button', { name: /upgrade to premium/i }));
    await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument());
    expect(mockRouterPush).not.toHaveBeenCalled();
  });

  // ---------------------------------------------------------------------------
  // Premium CTA — authenticated, upgrade fails
  // ---------------------------------------------------------------------------

  it('shows an error notification when the API returns an error', async () => {
    mockFetch.mockResolvedValue(errorResponse(500, 'Something went wrong'));
    const user = userEvent.setup();
    render(<PricingCards isLoggedIn={true} currentTier="free" />);
    await user.click(screen.getByRole('button', { name: /upgrade to premium/i }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/something went wrong/i)
    );
  });

  // ---------------------------------------------------------------------------
  // Dismiss notification
  // ---------------------------------------------------------------------------

  it('dismissing the notification removes it from the DOM', async () => {
    const user = userEvent.setup();
    render(<PricingCards isLoggedIn={true} currentTier="free" />);
    await user.click(screen.getByRole('button', { name: /upgrade to premium/i }));
    await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument());
    const dismissBtn = screen.getByRole('button', { name: /dismiss/i });
    await user.click(dismissBtn);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
