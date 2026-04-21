// =============================================================================
// TESTS — components/settings/ProfileForm.tsx
// =============================================================================
// Verifies:
//   - Renders the username input pre-filled with initialUsername
//   - Renders the email input as disabled with the correct value
//   - Save button is disabled when the username has not changed (not dirty)
//   - Save button becomes enabled after the username is changed
//   - Calls PATCH /api/profile with the correct (trimmed) body on submit
//   - Shows "Changes saved." message on success
//   - Shows the API error message on a failed response
//   - Shows a generic error message on network failure
//   - Save button shows "Saving…" and is disabled while the request is in-flight
//   - Success message auto-clears (status resets to idle after 3 s)
//
// fetch is stubbed globally — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProfileForm } from '@/components/settings/ProfileForm';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function okResponse(username: string): Response {
  return new Response(JSON.stringify({ data: { username } }), {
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

const DEFAULT_PROPS = {
  initialUsername: 'testuser',
  email: 'test@example.com',
  initialProfilePictureUrl: null,
};

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

const mockFetch = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', mockFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('ProfileForm', () => {
  // ── Rendering ─────────────────────────────────────────────────────────────

  it('renders the username input pre-filled with initialUsername', () => {
    render(<ProfileForm {...DEFAULT_PROPS} />);
    expect(screen.getByLabelText(/username/i)).toHaveValue('testuser');
  });

  it('renders the email input with the correct value', () => {
    render(<ProfileForm {...DEFAULT_PROPS} />);
    expect(screen.getByLabelText(/email address/i)).toHaveValue('test@example.com');
  });

  it('renders the email input as disabled', () => {
    render(<ProfileForm {...DEFAULT_PROPS} />);
    expect(screen.getByLabelText(/email address/i)).toBeDisabled();
  });

  // ── Dirty state ───────────────────────────────────────────────────────────

  it('renders the Save button disabled when the form is not dirty', () => {
    render(<ProfileForm {...DEFAULT_PROPS} />);
    expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled();
  });

  it('enables the Save button after the username is changed', async () => {
    const user = userEvent.setup();
    render(<ProfileForm {...DEFAULT_PROPS} />);

    await user.clear(screen.getByLabelText(/username/i));
    await user.type(screen.getByLabelText(/username/i), 'newusername');

    expect(screen.getByRole('button', { name: /save changes/i })).not.toBeDisabled();
  });

  it('disables the Save button again if the input is reverted to the original', async () => {
    const user = userEvent.setup();
    render(<ProfileForm {...DEFAULT_PROPS} />);

    const input = screen.getByLabelText(/username/i);
    await user.clear(input);
    await user.type(input, 'testuser'); // back to original

    expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled();
  });

  // ── Successful save ───────────────────────────────────────────────────────

  it('calls PATCH /api/profile with the trimmed username on submit', async () => {
    mockFetch.mockResolvedValueOnce(okResponse('newusername'));
    const user = userEvent.setup();
    render(<ProfileForm {...DEFAULT_PROPS} />);

    await user.clear(screen.getByLabelText(/username/i));
    await user.type(screen.getByLabelText(/username/i), '  newusername  ');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'newusername' }),
      });
    });
  });

  it('shows "Changes saved." on a successful response', async () => {
    mockFetch.mockResolvedValueOnce(okResponse('newusername'));
    const user = userEvent.setup();
    render(<ProfileForm {...DEFAULT_PROPS} />);

    await user.clear(screen.getByLabelText(/username/i));
    await user.type(screen.getByLabelText(/username/i), 'newusername');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Changes saved.');
    });
  });

  it('auto-clears the success message after 3 seconds', async () => {
    // AI-assisted: enable fake timers only for this test to avoid waitFor conflicts
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockFetch.mockResolvedValueOnce(okResponse('newusername'));
    // advanceTimers wires userEvent delays through the fake clock
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    render(<ProfileForm {...DEFAULT_PROPS} />);

    await user.clear(screen.getByLabelText(/username/i));
    await user.type(screen.getByLabelText(/username/i), 'newusername');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    // Wait for fetch to resolve and React to paint the success message
    await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument());

    // Jump past the 3-second auto-reset
    await act(async () => {
      vi.advanceTimersByTime(3100);
    });

    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    vi.useRealTimers();
  });

  // ── API error ─────────────────────────────────────────────────────────────

  it('shows the API error message on a failed response', async () => {
    mockFetch.mockResolvedValueOnce(errorResponse(409, 'That username is already taken.'));
    const user = userEvent.setup();
    render(<ProfileForm {...DEFAULT_PROPS} />);

    await user.clear(screen.getByLabelText(/username/i));
    await user.type(screen.getByLabelText(/username/i), 'takenname');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('That username is already taken.');
    });
  });

  it('sets aria-invalid on the input when there is an error', async () => {
    mockFetch.mockResolvedValueOnce(errorResponse(400, 'Invalid username.'));
    const user = userEvent.setup();
    render(<ProfileForm {...DEFAULT_PROPS} />);

    await user.clear(screen.getByLabelText(/username/i));
    await user.type(screen.getByLabelText(/username/i), 'bad name');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/username/i)).toHaveAttribute('aria-invalid', 'true');
    });
  });

  // ── Network failure ───────────────────────────────────────────────────────

  it('shows a generic error message on network failure', async () => {
    mockFetch.mockRejectedValueOnce(new Error('Failed to fetch'));
    const user = userEvent.setup();
    render(<ProfileForm {...DEFAULT_PROPS} />);

    await user.clear(screen.getByLabelText(/username/i));
    await user.type(screen.getByLabelText(/username/i), 'newusername');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/network error/i);
    });
  });

  // ── Loading state ─────────────────────────────────────────────────────────

  it('shows "Saving…" and disables the Save button while the request is in-flight', async () => {
    // Never resolve so we stay in loading state
    mockFetch.mockReturnValueOnce(new Promise(() => {}));
    const user = userEvent.setup();
    render(<ProfileForm {...DEFAULT_PROPS} />);

    await user.clear(screen.getByLabelText(/username/i));
    await user.type(screen.getByLabelText(/username/i), 'newusername');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      const btn = screen.getByRole('button', { name: /saving/i });
      expect(btn).toBeDisabled();
    });
  });
});
