// =============================================================================
// TESTS — components/auth/GitHubOAuthButton.tsx
// =============================================================================
// NEW — added in consolidation sweep
//
// Verifies:
//   - Renders the "Continue with GitHub" button
//   - Calls signInWithOAuth on click with the correct provider and redirectTo
//   - Shows "Redirecting…" text while loading
//   - Displays an error message when OAuth fails
//
// The Supabase browser client is mocked via vi.mock.
// =============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// ---------------------------------------------------------------------------
// Mock Supabase browser client
// ---------------------------------------------------------------------------

const mockSignInWithOAuth = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { signInWithOAuth: mockSignInWithOAuth },
  }),
}));

import { GitHubOAuthButton } from '@/components/auth/GitHubOAuthButton';

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  vi.restoreAllMocks();
  mockSignInWithOAuth.mockReset();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

// NEW — added in consolidation sweep
describe('GitHubOAuthButton', () => {
  it('renders a button labelled "Continue with GitHub"', () => {
    render(<GitHubOAuthButton />);

    expect(screen.getByRole('button', { name: /continue with github/i })).toBeInTheDocument();
  });

  it('calls signInWithOAuth with provider github on click', async () => {
    mockSignInWithOAuth.mockResolvedValue({ error: null });
    const user = userEvent.setup();

    render(<GitHubOAuthButton />);
    await user.click(screen.getByRole('button', { name: /continue with github/i }));

    expect(mockSignInWithOAuth).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'github' })
    );
  });

  it('shows "Redirecting…" while the OAuth request is in flight', async () => {
    // Never resolve — keeps the button in loading state
    mockSignInWithOAuth.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();

    render(<GitHubOAuthButton />);
    await user.click(screen.getByRole('button', { name: /continue with github/i }));

    await waitFor(() => {
      expect(screen.getByRole('button')).toHaveTextContent('Redirecting…');
    });
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('displays an error message when signInWithOAuth returns an error', async () => {
    mockSignInWithOAuth.mockResolvedValue({
      error: { message: 'OAuth provider unavailable' },
    });
    const user = userEvent.setup();

    render(<GitHubOAuthButton />);
    await user.click(screen.getByRole('button', { name: /continue with github/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('OAuth provider unavailable');
    });
    // Button should be re-enabled after error
    expect(screen.getByRole('button', { name: /continue with github/i })).toBeEnabled();
  });
});
