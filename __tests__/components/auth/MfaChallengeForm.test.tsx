// =============================================================================
// TESTS — components/auth/MfaChallengeForm.tsx
// =============================================================================
// Verifies:
//   - Renders the TOTP input form on mount
//   - Shows an error message when verify returns an error
//   - Navigates to /dashboard on a successful verify
//   - Signs out and navigates to /login when "Back to login" is clicked
//   - Shows an init error when listFactors returns an error
//
// The Supabase browser client and navigateTo are mocked via vi.mock.
// =============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// ---------------------------------------------------------------------------
// Mock navigateTo
// ---------------------------------------------------------------------------

const mockNavigateTo = vi.fn();

vi.mock('@/lib/clientNavigation', () => ({
  navigateTo: (path: string) => mockNavigateTo(path),
}));

// ---------------------------------------------------------------------------
// Mock Supabase browser client
// ---------------------------------------------------------------------------

const mockListFactors = vi.fn();
const mockChallenge = vi.fn();
const mockVerify = vi.fn();
const mockSignOut = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: {
      mfa: {
        listFactors: mockListFactors,
        challenge: mockChallenge,
        verify: mockVerify,
      },
      signOut: mockSignOut,
    },
  }),
}));

import MfaChallengeForm from '@/components/auth/MfaChallengeForm';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const verifiedFactor = {
  id: 'factor-xyz-456',
  friendly_name: 'Authenticator App',
  factor_type: 'totp',
  status: 'verified',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

function mockWithFactor() {
  mockListFactors.mockResolvedValue({
    data: { totp: [verifiedFactor], phone: [] },
    error: null,
  });
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  vi.restoreAllMocks();
  mockListFactors.mockReset();
  mockChallenge.mockReset();
  mockVerify.mockReset();
  mockSignOut.mockReset();
  mockNavigateTo.mockReset();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('MfaChallengeForm', () => {
  it('renders the TOTP input and Verify Code button', async () => {
    mockWithFactor();
    render(<MfaChallengeForm />);

    await waitFor(() => {
      expect(screen.getByLabelText(/authenticator code/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /verify code/i })).toBeInTheDocument();
  });

  it('keeps the Verify button disabled until 6 digits are entered', async () => {
    mockWithFactor();
    const user = userEvent.setup();
    render(<MfaChallengeForm />);

    await waitFor(() => screen.getByLabelText(/authenticator code/i));

    expect(screen.getByRole('button', { name: /verify code/i })).toBeDisabled();

    await user.type(screen.getByLabelText(/authenticator code/i), '12345');
    expect(screen.getByRole('button', { name: /verify code/i })).toBeDisabled();

    await user.type(screen.getByLabelText(/authenticator code/i), '6');
    expect(screen.getByRole('button', { name: /verify code/i })).toBeEnabled();
  });

  it('navigates to /dashboard after a successful verify', async () => {
    mockWithFactor();
    mockChallenge.mockResolvedValue({ data: { id: 'ch-1' }, error: null });
    mockVerify.mockResolvedValue({ data: {}, error: null });

    const user = userEvent.setup();
    render(<MfaChallengeForm />);

    await waitFor(() => screen.getByLabelText(/authenticator code/i));

    await user.type(screen.getByLabelText(/authenticator code/i), '123456');
    await user.click(screen.getByRole('button', { name: /verify code/i }));

    await waitFor(() => {
      expect(mockNavigateTo).toHaveBeenCalledWith('/dashboard');
    });
  });

  it('shows an error alert when verify returns an error', async () => {
    mockWithFactor();
    mockChallenge.mockResolvedValue({ data: { id: 'ch-1' }, error: null });
    mockVerify.mockResolvedValue({ data: null, error: { message: 'Invalid TOTP token' } });

    const user = userEvent.setup();
    render(<MfaChallengeForm />);

    await waitFor(() => screen.getByLabelText(/authenticator code/i));

    await user.type(screen.getByLabelText(/authenticator code/i), '999999');
    await user.click(screen.getByRole('button', { name: /verify code/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/invalid code/i);
    });
    expect(mockNavigateTo).not.toHaveBeenCalledWith('/dashboard');
  });

  it('signs out and navigates to /login when "Back to login" is clicked', async () => {
    mockWithFactor();
    mockSignOut.mockResolvedValue({ error: null });

    const user = userEvent.setup();
    render(<MfaChallengeForm />);

    await waitFor(() => screen.getByRole('button', { name: /back to login/i }));

    await user.click(screen.getByRole('button', { name: /back to login/i }));

    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalled();
      expect(mockNavigateTo).toHaveBeenCalledWith('/login');
    });
  });

  it('shows an init error when listFactors returns an error', async () => {
    mockListFactors.mockResolvedValue({
      data: null,
      error: { message: 'Network failure' },
    });

    render(<MfaChallengeForm />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/could not load mfa configuration/i);
    });
  });

  it('navigates to /dashboard when no factor is found (edge case)', async () => {
    mockListFactors.mockResolvedValue({ data: { totp: [], phone: [] }, error: null });

    render(<MfaChallengeForm />);

    await waitFor(() => {
      expect(mockNavigateTo).toHaveBeenCalledWith('/dashboard');
    });
  });
});
