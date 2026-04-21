// =============================================================================
// TESTS — components/settings/DowngradePlanButton.tsx
// =============================================================================
// Verifies:
//   - Initial "Downgrade to Free" button renders
//   - Clicking shows the confirmation UI (no longer shows idle button)
//   - "Cancel" returns to idle state
//   - "Yes, downgrade" calls POST /api/subscription with { tier: 'free' }
//   - Calls window.location.reload() on successful response
//   - Shows API error message when response is not OK
//   - Shows generic error message on network failure
//   - Button is disabled while loading
//
// fetch is stubbed globally — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DowngradePlanButton } from '@/components/settings/DowngradePlanButton';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function okResponse(): Response {
  return new Response(JSON.stringify({ data: { tier: 'free' } }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function errorResponse(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: 'Error', message }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function networkFailure(): Promise<Response> {
  return Promise.reject(new Error('Failed to fetch'));
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

const mockFetch = vi.fn<typeof fetch>();
const mockReload = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', mockFetch);
  // window.location cannot be fully replaced in jsdom, but reload can be spied on
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...window.location, reload: mockReload },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('DowngradePlanButton', () => {
  // ── Initial state ─────────────────────────────────────────────────────────

  it('renders the "Downgrade to Free" button initially', () => {
    render(<DowngradePlanButton />);
    expect(screen.getByRole('button', { name: /downgrade to free/i })).toBeInTheDocument();
  });

  it('does not show the confirmation UI initially', () => {
    render(<DowngradePlanButton />);
    expect(screen.queryByText(/are you sure/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /yes, downgrade/i })).not.toBeInTheDocument();
  });

  // ── Confirmation flow ─────────────────────────────────────────────────────

  it('shows the confirmation UI after clicking "Downgrade to Free"', async () => {
    const user = userEvent.setup();
    render(<DowngradePlanButton />);

    await user.click(screen.getByRole('button', { name: /downgrade to free/i }));

    expect(screen.getByText(/are you sure you want to downgrade/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /yes, downgrade/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
  });

  it('hides the original button when in confirming state', async () => {
    const user = userEvent.setup();
    render(<DowngradePlanButton />);

    await user.click(screen.getByRole('button', { name: /downgrade to free/i }));

    expect(screen.queryByRole('button', { name: /downgrade to free/i })).not.toBeInTheDocument();
  });

  it('returns to the idle state when "Cancel" is clicked', async () => {
    const user = userEvent.setup();
    render(<DowngradePlanButton />);

    await user.click(screen.getByRole('button', { name: /downgrade to free/i }));
    await user.click(screen.getByRole('button', { name: /cancel/i }));

    expect(screen.getByRole('button', { name: /downgrade to free/i })).toBeInTheDocument();
    expect(screen.queryByText(/are you sure/i)).not.toBeInTheDocument();
  });

  // ── Successful downgrade ──────────────────────────────────────────────────

  it('calls POST /api/subscription with { tier: "free" } on confirm', async () => {
    mockFetch.mockResolvedValueOnce(okResponse());
    const user = userEvent.setup();
    render(<DowngradePlanButton />);

    await user.click(screen.getByRole('button', { name: /downgrade to free/i }));
    await user.click(screen.getByRole('button', { name: /yes, downgrade/i }));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier: 'free' }),
      });
    });
  });

  it('calls window.location.reload() after a successful downgrade', async () => {
    mockFetch.mockResolvedValueOnce(okResponse());
    const user = userEvent.setup();
    render(<DowngradePlanButton />);

    await user.click(screen.getByRole('button', { name: /downgrade to free/i }));
    await user.click(screen.getByRole('button', { name: /yes, downgrade/i }));

    await waitFor(() => {
      expect(mockReload).toHaveBeenCalledOnce();
    });
  });

  // ── API error ─────────────────────────────────────────────────────────────

  it('shows the API error message when the response is not OK', async () => {
    mockFetch.mockResolvedValueOnce(errorResponse(400, 'Cannot downgrade at this time.'));
    const user = userEvent.setup();
    render(<DowngradePlanButton />);

    await user.click(screen.getByRole('button', { name: /downgrade to free/i }));
    await user.click(screen.getByRole('button', { name: /yes, downgrade/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Cannot downgrade at this time.');
    });
  });

  it('does not call window.location.reload() when the API returns an error', async () => {
    mockFetch.mockResolvedValueOnce(errorResponse(500, 'Server error'));
    const user = userEvent.setup();
    render(<DowngradePlanButton />);

    await user.click(screen.getByRole('button', { name: /downgrade to free/i }));
    await user.click(screen.getByRole('button', { name: /yes, downgrade/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
    expect(mockReload).not.toHaveBeenCalled();
  });

  // ── Network failure ───────────────────────────────────────────────────────

  it('shows a generic error message on network failure', async () => {
    mockFetch.mockImplementationOnce(() => networkFailure());
    const user = userEvent.setup();
    render(<DowngradePlanButton />);

    await user.click(screen.getByRole('button', { name: /downgrade to free/i }));
    await user.click(screen.getByRole('button', { name: /yes, downgrade/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/network error/i);
    });
  });

  // ── Loading state ─────────────────────────────────────────────────────────

  it('shows "Downgrading…" and disables the button while the request is in flight', async () => {
    // Never resolve so we can inspect the loading state
    mockFetch.mockReturnValueOnce(new Promise(() => {}));
    const user = userEvent.setup();
    render(<DowngradePlanButton />);

    await user.click(screen.getByRole('button', { name: /downgrade to free/i }));
    await user.click(screen.getByRole('button', { name: /yes, downgrade/i }));

    // The button is replaced by the loading state at the idle level
    // (the confirmation UI is gone and the idle button shows "Downgrading…")
    await waitFor(() => {
      const btn = screen.queryByRole('button', { name: /downgrading/i });
      expect(btn).toBeInTheDocument();
      expect(btn).toBeDisabled();
    });
  });
});
