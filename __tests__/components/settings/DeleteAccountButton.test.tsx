// =============================================================================
// TESTS — components/settings/DeleteAccountButton.tsx
// =============================================================================
// NEW — added in consolidation sweep
//
// Verifies the two-step deletion flow:
//   - Initial state shows "Delete account" button
//   - First click transitions to confirmation state with confirm/cancel
//   - Cancel returns to idle state
//   - Confirm calls DELETE /api/profile then redirects to /login
//   - API error displays the error message and returns to idle
//   - Network error displays a generic message
//
// fetch and window.location are stubbed — no real calls.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DeleteAccountButton } from '@/components/settings/DeleteAccountButton';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function okResponse(): Response {
  return new Response(JSON.stringify({ message: 'Account deleted.' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function errorResponse(status: number, message: string): Response {
  return new Response(JSON.stringify({ message }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

let originalLocation: Location;

beforeEach(() => {
  vi.restoreAllMocks();

  // Stub window.location.href (jsdom does not support navigation)
  originalLocation = window.location;
  Object.defineProperty(window, 'location', {
    configurable: true,
    writable: true,
    value: { ...originalLocation, href: '' },
  });
});

afterEach(() => {
  Object.defineProperty(window, 'location', {
    configurable: true,
    writable: true,
    value: originalLocation,
  });
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

// NEW — added in consolidation sweep
describe('DeleteAccountButton', () => {
  describe('initial state', () => {
    it('renders a "Delete account" button that is enabled', () => {
      render(<DeleteAccountButton />);

      const button = screen.getByRole('button', { name: /delete account/i });
      expect(button).toBeEnabled();
    });
  });

  describe('confirmation flow', () => {
    it('shows confirmation text when "Delete account" is clicked', async () => {
      const user = userEvent.setup();
      render(<DeleteAccountButton />);

      await user.click(screen.getByRole('button', { name: /delete account/i }));

      expect(screen.getByText(/are you sure you want to permanently delete/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /yes, permanently delete/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
    });

    it('returns to idle when Cancel is clicked', async () => {
      const user = userEvent.setup();
      render(<DeleteAccountButton />);

      await user.click(screen.getByRole('button', { name: /delete account/i }));
      await user.click(screen.getByRole('button', { name: /cancel/i }));

      expect(screen.getByRole('button', { name: /delete account/i })).toBeInTheDocument();
      expect(screen.queryByText(/are you sure/i)).not.toBeInTheDocument();
    });
  });

  describe('successful deletion', () => {
    it('calls DELETE /api/profile and redirects to /login on success', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(okResponse());
      const user = userEvent.setup();

      render(<DeleteAccountButton />);

      await user.click(screen.getByRole('button', { name: /delete account/i }));
      await user.click(screen.getByRole('button', { name: /yes, permanently delete/i }));

      await waitFor(() => {
        expect(fetchSpy).toHaveBeenCalledWith('/api/profile', { method: 'DELETE' });
      });

      await waitFor(() => {
        expect(window.location.href).toBe('/login');
      });
    });
  });

  describe('error handling', () => {
    it('shows the API error message on a non-OK response', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        errorResponse(403, 'Forbidden: cannot delete admin account.')
      );
      const user = userEvent.setup();

      render(<DeleteAccountButton />);

      await user.click(screen.getByRole('button', { name: /delete account/i }));
      await user.click(screen.getByRole('button', { name: /yes, permanently delete/i }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(
          'Forbidden: cannot delete admin account.'
        );
      });
    });

    it('shows a network error message when fetch rejects', async () => {
      vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
      const user = userEvent.setup();

      render(<DeleteAccountButton />);

      await user.click(screen.getByRole('button', { name: /delete account/i }));
      await user.click(screen.getByRole('button', { name: /yes, permanently delete/i }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(/network error/i);
      });
    });
  });
});
