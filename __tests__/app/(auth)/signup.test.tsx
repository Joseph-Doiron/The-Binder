// =============================================================================
// TESTS — app/(auth)/signup/page.tsx
// =============================================================================
// Verifies the SignupPage Server Component:
//   - Renders email, password, and confirm-password fields (no name field)
//   - Redirects with an error param when passwords do not match (no signUp call)
//   - Calls supabase.auth.signUp with email + password on valid submission
//   - Redirects to /dashboard when Supabase returns a session
//   - Redirects to /verify-email when Supabase returns no session
//   - Redirects to /signup with encoded error param on auth failure
//   - Disables the submit button (loading state) during submission
// @supabase/ssr and next/navigation are mocked — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const { mockSignUp, mockCreateClient, mockAssign } = vi.hoisted(() => {
  const mockSignUp = vi.fn();
  const mockCreateClient = vi.fn(() => ({ auth: { signUp: mockSignUp } }));
  const mockAssign = vi.fn();
  return { mockSignUp, mockCreateClient, mockAssign };
});

vi.mock('@/lib/supabase/client', () => ({
  createClient: mockCreateClient,
}));

vi.mock('@/lib/clientNavigation', () => ({
  navigateTo: mockAssign,
}));

import SignupPage from '@/app/(auth)/signup/page';

async function renderSignupPage(searchParams: { error?: string } = {}) {
  return render(await SignupPage({ searchParams: Promise.resolve(searchParams) }));
}

describe('SignupPage', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    // Default: email confirmation disabled — session returned immediately
    mockSignUp.mockResolvedValue({ data: { session: { access_token: 'tok' } }, error: null });
    mockAssign.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it('shows a not-configured message when Supabase env vars are missing', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');
    await renderSignupPage();
    expect(screen.getByText(/authentication not configured/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/email address/i)).not.toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  it('renders an email input', async () => {
    await renderSignupPage();
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
  });

  it('renders a password input', async () => {
    await renderSignupPage();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
  });

  it('renders a confirm password input', async () => {
    await renderSignupPage();
    expect(screen.getByLabelText(/confirm password/i)).toBeInTheDocument();
  });

  it('does not render a name field', async () => {
    await renderSignupPage();
    expect(screen.queryByLabelText(/name/i)).not.toBeInTheDocument();
  });

  it('renders the create account button', async () => {
    await renderSignupPage();
    expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // Error display from searchParams
  // ---------------------------------------------------------------------------

  it('shows the error message passed via searchParams', async () => {
    await renderSignupPage({ error: 'Passwords do not match' });
    expect(screen.getByRole('alert')).toHaveTextContent('Passwords do not match');
  });

  it('does not render an error alert when searchParams has no error', async () => {
    await renderSignupPage();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // Client-side validation
  // ---------------------------------------------------------------------------

  it('shows an error and does not call signUp when passwords do not match', async () => {
    const user = userEvent.setup();
    await renderSignupPage();

    await user.type(screen.getByLabelText(/email address/i), 'test@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.type(screen.getByLabelText(/confirm password/i), 'different123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Passwords do not match');
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  // ---------------------------------------------------------------------------
  // Supabase signUp call
  // ---------------------------------------------------------------------------

  it('calls supabase.auth.signUp with email, password, and emailRedirectTo on valid submission', async () => {
    const user = userEvent.setup();
    await renderSignupPage();

    await user.type(screen.getByLabelText(/email address/i), 'test@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.type(screen.getByLabelText(/confirm password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => expect(mockSignUp).toHaveBeenCalledOnce());
    expect(mockSignUp).toHaveBeenCalledWith({
      email: 'test@example.com',
      password: 'password123',
      options: { emailRedirectTo: expect.stringContaining('/auth/callback') },
    });
  });

  it('does not include name or confirmPassword in the signUp call', async () => {
    const user = userEvent.setup();
    await renderSignupPage();

    await user.type(screen.getByLabelText(/email address/i), 'test@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'pass1234');
    await user.type(screen.getByLabelText(/confirm password/i), 'pass1234');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => expect(mockSignUp).toHaveBeenCalledOnce());
    const callArg = mockSignUp.mock.calls[0][0] as Record<string, unknown>;
    expect(callArg).not.toHaveProperty('name');
    expect(callArg).not.toHaveProperty('confirmPassword');
    // options.emailRedirectTo should be present, not confirmPassword
    expect(callArg).toHaveProperty('options.emailRedirectTo');
  });

  // ---------------------------------------------------------------------------
  // Success flow
  // ---------------------------------------------------------------------------

  it('redirects to /dashboard when Supabase returns a session (email confirmation disabled)', async () => {
    const user = userEvent.setup();
    await renderSignupPage();

    await user.type(screen.getByLabelText(/email address/i), 'test@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.type(screen.getByLabelText(/confirm password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => expect(mockAssign).toHaveBeenCalledWith('/dashboard'));
  });

  it('redirects to /verify-email when Supabase returns no session (email confirmation enabled)', async () => {
    mockSignUp.mockResolvedValue({ data: { session: null }, error: null });

    const user = userEvent.setup();
    await renderSignupPage();

    await user.type(screen.getByLabelText(/email address/i), 'test@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.type(screen.getByLabelText(/confirm password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => expect(mockAssign).toHaveBeenCalledWith('/verify-email'));
  });

  // ---------------------------------------------------------------------------
  // Error handling
  // ---------------------------------------------------------------------------

  it('shows the auth error when signUp fails', async () => {
    mockSignUp.mockResolvedValue({
      data: { session: null },
      error: { message: 'User already registered' },
    });

    const user = userEvent.setup();
    await renderSignupPage();

    await user.type(screen.getByLabelText(/email address/i), 'existing@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.type(screen.getByLabelText(/confirm password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('User already registered');
    expect(mockAssign).not.toHaveBeenCalledWith('/dashboard');
    expect(mockAssign).not.toHaveBeenCalledWith('/verify-email');
  });

  // ---------------------------------------------------------------------------
  // Loading state
  // ---------------------------------------------------------------------------

  it('disables the submit button while the request is in flight', async () => {
    mockSignUp.mockReturnValue(new Promise(() => {}));

    const user = userEvent.setup();
    await renderSignupPage();

    await user.type(screen.getByLabelText(/email address/i), 'test@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.type(screen.getByLabelText(/confirm password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(screen.getByRole('button', { name: /creating/i })).toBeDisabled();
  });
});
