// =============================================================================
// TESTS — components/settings/MfaSettings.tsx
// =============================================================================
// Verifies:
//   - Shows loading spinner on mount
//   - Shows "Enable" button when no verified TOTP factors exist
//   - Opens MfaEnrollModal when "Enable" is clicked
//   - Shows "Enabled" badge and "Disable" button when a factor is enrolled
//   - Shows TOTP confirm form when "Disable" is clicked
//   - Calls unenroll after a successful verify on disable
//   - Shows error when verify returns an error on disable
//
// The Supabase browser client and MfaEnrollModal are mocked via vi.mock.
// =============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// ---------------------------------------------------------------------------
// Mock MfaEnrollModal — isolate MfaSettings from the modal's own Supabase calls
// ---------------------------------------------------------------------------

// MfaEnrollModal no longer receives an open prop — MfaSettings conditionally
// mounts it with {modalOpen && <MfaEnrollModal />}, so the mock renders unconditionally.
vi.mock('@/components/settings/MfaEnrollModal', () => ({
  MfaEnrollModal: ({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) => (
    <div role="dialog" aria-label="MFA enrollment modal">
      <button type="button" onClick={onClose}>
        Close
      </button>
      <button type="button" onClick={onSuccess}>
        Simulate Success
      </button>
    </div>
  ),
}));

// ---------------------------------------------------------------------------
// Mock Supabase browser client
// ---------------------------------------------------------------------------

const mockListFactors = vi.fn();
const mockChallenge = vi.fn();
const mockVerify = vi.fn();
const mockUnenroll = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: {
      mfa: {
        listFactors: mockListFactors,
        challenge: mockChallenge,
        verify: mockVerify,
        unenroll: mockUnenroll,
      },
    },
  }),
}));

import { MfaSettings } from '@/components/settings/MfaSettings';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const verifiedFactor = {
  id: 'factor-abc-123',
  friendly_name: 'Authenticator App',
  factor_type: 'totp',
  status: 'verified',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

function mockNoFactors() {
  mockListFactors.mockResolvedValue({ data: { totp: [], phone: [] }, error: null });
}

function mockEnrolledFactor() {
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
  mockUnenroll.mockReset();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('MfaSettings', () => {
  it('renders a loading spinner on initial mount', () => {
    mockListFactors.mockReturnValue(new Promise(() => {}));
    render(<MfaSettings />);

    expect(screen.getByLabelText('Loading MFA status')).toBeInTheDocument();
  });

  it('shows the Enable button when no verified factor exists', async () => {
    mockNoFactors();
    render(<MfaSettings />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /enable/i })).toBeInTheDocument();
    });
  });

  it('opens the MfaEnrollModal when Enable is clicked', async () => {
    mockNoFactors();
    const user = userEvent.setup();
    render(<MfaSettings />);

    await waitFor(() => screen.getByRole('button', { name: /enable/i }));
    await user.click(screen.getByRole('button', { name: /enable/i }));

    expect(screen.getByRole('dialog', { name: /mfa enrollment modal/i })).toBeInTheDocument();
  });

  it('closes the modal and refreshes status on successful enrollment', async () => {
    // First call returns no factors (unenrolled), second returns the factor (after enroll)
    mockListFactors
      .mockResolvedValueOnce({ data: { totp: [], phone: [] }, error: null })
      .mockResolvedValueOnce({ data: { totp: [verifiedFactor], phone: [] }, error: null });

    const user = userEvent.setup();
    render(<MfaSettings />);

    await waitFor(() => screen.getByRole('button', { name: /enable/i }));
    await user.click(screen.getByRole('button', { name: /enable/i }));

    await user.click(screen.getByRole('button', { name: /simulate success/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByText('Enabled')).toBeInTheDocument();
    });
  });

  it('shows Enabled badge and Disable button when a factor is enrolled', async () => {
    mockEnrolledFactor();
    render(<MfaSettings />);

    await waitFor(() => {
      expect(screen.getByText('Enabled')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /disable/i })).toBeInTheDocument();
    });
  });

  it('shows the TOTP confirm form when Disable is clicked', async () => {
    mockEnrolledFactor();
    const user = userEvent.setup();
    render(<MfaSettings />);

    await waitFor(() => screen.getByRole('button', { name: /disable/i }));
    await user.click(screen.getByRole('button', { name: /disable/i }));

    expect(screen.getByLabelText(/verification code/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /confirm disable/i })).toBeInTheDocument();
  });

  it('calls unenroll after a successful verify on disable', async () => {
    mockEnrolledFactor();
    mockChallenge.mockResolvedValue({ data: { id: 'challenge-1' }, error: null });
    mockVerify.mockResolvedValue({ data: {}, error: null });
    // After unenroll, listFactors returns no factors
    mockUnenroll.mockResolvedValue({ data: {}, error: null });
    mockListFactors
      .mockResolvedValueOnce({ data: { totp: [verifiedFactor], phone: [] }, error: null })
      .mockResolvedValueOnce({ data: { totp: [], phone: [] }, error: null });

    const user = userEvent.setup();
    render(<MfaSettings />);

    await waitFor(() => screen.getByRole('button', { name: /disable/i }));
    await user.click(screen.getByRole('button', { name: /disable/i }));

    await user.type(screen.getByLabelText(/verification code/i), '123456');
    await user.click(screen.getByRole('button', { name: /confirm disable/i }));

    await waitFor(() => {
      expect(mockUnenroll).toHaveBeenCalledWith({ factorId: verifiedFactor.id });
    });

    await waitFor(() => {
      expect(screen.getByText(/two-factor authentication has been disabled/i)).toBeInTheDocument();
    });
  });

  it('shows an error message when verify returns an error on disable', async () => {
    mockEnrolledFactor();
    mockChallenge.mockResolvedValue({ data: { id: 'challenge-1' }, error: null });
    mockVerify.mockResolvedValue({ data: null, error: { message: 'Invalid TOTP code' } });

    const user = userEvent.setup();
    render(<MfaSettings />);

    await waitFor(() => screen.getByRole('button', { name: /disable/i }));
    await user.click(screen.getByRole('button', { name: /disable/i }));

    await user.type(screen.getByLabelText(/verification code/i), '999999');
    await user.click(screen.getByRole('button', { name: /confirm disable/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/invalid code/i);
    });
    expect(mockUnenroll).not.toHaveBeenCalled();
  });

  it('hides the confirm form when Cancel is clicked', async () => {
    mockEnrolledFactor();
    const user = userEvent.setup();
    render(<MfaSettings />);

    await waitFor(() => screen.getByRole('button', { name: /disable/i }));
    await user.click(screen.getByRole('button', { name: /disable/i }));

    expect(screen.getByLabelText(/verification code/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /cancel/i }));

    expect(screen.queryByLabelText(/verification code/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /disable/i })).toBeInTheDocument();
  });
});
