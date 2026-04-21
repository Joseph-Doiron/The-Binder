// =============================================================================
// TESTS — app/(auth)/login/page.tsx
// =============================================================================
// Verifies the LoginPage Server Component:
//   - Renders email and password fields
//   - Shows a fallback when Supabase env vars are missing
//   - Shows the error from searchParams (auth failure, oauth failure)
//   - Calls supabase.auth.signInWithPassword with email + password on submission
//   - Redirects to /dashboard on successful login
//   - Redirects to /login?error=... on auth failure
//   - Disables the submit button (loading state) during submission
// @supabase/ssr and next/navigation are mocked — no real network calls are made.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const { mockSignIn, mockResend, mockCreateClient, mockAssign } = vi.hoisted(() => {
  const mockSignIn = vi.fn();
  const mockResend = vi.fn();
  const mockCreateClient = vi.fn(() => ({
    auth: { signInWithPassword: mockSignIn, resend: mockResend },
  }));
  const mockAssign = vi.fn();
  return { mockSignIn, mockResend, mockCreateClient, mockAssign };
});

vi.mock('@/lib/supabase/client', () => ({
  createClient: mockCreateClient,
}));

vi.mock('@/lib/clientNavigation', () => ({
  navigateTo: mockAssign,
}));

import LoginPage from '@/app/(auth)/login/page';

async function renderLoginPage(searchParams: { error?: string } = {}) {
  return render(await LoginPage({ searchParams: Promise.resolve(searchParams) }));
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    mockSignIn.mockResolvedValue({ data: { session: { access_token: 'tok' } }, error: null });
    mockResend.mockResolvedValue({ error: null });
    mockAssign.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  // ---------------------------------------------------------------------------
  // Supabase not configured
  // ---------------------------------------------------------------------------

  it('shows a not-configured message when Supabase env vars are missing', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');
    await renderLoginPage();
    expect(screen.getByText(/authentication not configured/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/email address/i)).not.toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  it('renders an email input', async () => {
    await renderLoginPage();
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
  });

  it('renders a password input', async () => {
    await renderLoginPage();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
  });

  it('renders the log in button', async () => {
    await renderLoginPage();
    expect(screen.getByRole('button', { name: /^log in$/i })).toBeInTheDocument();
  });

  it('renders a link to the signup page', async () => {
    await renderLoginPage();
    expect(screen.getByRole('link', { name: /sign up/i })).toHaveAttribute('href', '/signup');
  });

  // ---------------------------------------------------------------------------
  // Error display from searchParams
  // ---------------------------------------------------------------------------

  it('shows the error message passed via searchParams', async () => {
    await renderLoginPage({ error: 'Invalid login credentials' });
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid login credentials');
  });

  it('shows a friendly message for the oauth_failed error', async () => {
    await renderLoginPage({ error: 'oauth_failed' });
    expect(screen.getByRole('alert')).toHaveTextContent(/github sign-in failed/i);
  });

  it('shows a friendly message for the email_confirmation_failed error', async () => {
    await renderLoginPage({ error: 'email_confirmation_failed' });
    expect(screen.getByRole('alert')).toHaveTextContent(/confirmation link has expired/i);
  });

  it('does not render an error alert when searchParams has no error', async () => {
    await renderLoginPage();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------
  // Supabase signInWithPassword call
  // ---------------------------------------------------------------------------

  it('calls supabase.auth.signInWithPassword with email and password on submission', async () => {
    const user = userEvent.setup();
    await renderLoginPage();

    await user.type(screen.getByLabelText(/email address/i), 'test@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.click(screen.getByRole('button', { name: /^log in$/i }));

    await waitFor(() => expect(mockSignIn).toHaveBeenCalledOnce());
    expect(mockSignIn).toHaveBeenCalledWith({
      email: 'test@example.com',
      password: 'password123',
    });
  });

  // ---------------------------------------------------------------------------
  // Success flow
  // ---------------------------------------------------------------------------

  it('redirects to /dashboard on successful login', async () => {
    const user = userEvent.setup();
    await renderLoginPage();

    await user.type(screen.getByLabelText(/email address/i), 'test@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.click(screen.getByRole('button', { name: /^log in$/i }));

    await waitFor(() => expect(mockAssign).toHaveBeenCalledWith('/dashboard'));
  });

  // ---------------------------------------------------------------------------
  // Error flow
  // ---------------------------------------------------------------------------

  it('shows the auth error when sign-in fails', async () => {
    mockSignIn.mockResolvedValue({ data: {}, error: { message: 'Invalid login credentials' } });

    const user = userEvent.setup();
    await renderLoginPage();

    await user.type(screen.getByLabelText(/email address/i), 'bad@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'wrongpassword');
    await user.click(screen.getByRole('button', { name: /^log in$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid login credentials');
    expect(mockAssign).not.toHaveBeenCalledWith('/dashboard');
  });

  // ---------------------------------------------------------------------------
  // Loading state
  // ---------------------------------------------------------------------------

  it('disables the submit button while the request is in flight', async () => {
    mockSignIn.mockReturnValue(new Promise(() => {}));

    const user = userEvent.setup();
    await renderLoginPage();

    await user.type(screen.getByLabelText(/email address/i), 'test@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.click(screen.getByRole('button', { name: /^log in$/i }));

    expect(screen.getByRole('button', { name: /logging in/i })).toBeDisabled();
  });

  // ---------------------------------------------------------------------------
  // Email not confirmed — resend flow
  // ---------------------------------------------------------------------------

  it('shows the unconfirmed email message when Supabase returns "Email not confirmed"', async () => {
    mockSignIn.mockResolvedValue({ data: {}, error: { message: 'Email not confirmed' } });

    const user = userEvent.setup();
    await renderLoginPage();

    await user.type(screen.getByLabelText(/email address/i), 'unconfirmed@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.click(screen.getByRole('button', { name: /^log in$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/hasn't been confirmed/i);
  });

  it('shows a resend button when email is unconfirmed', async () => {
    mockSignIn.mockResolvedValue({ data: {}, error: { message: 'Email not confirmed' } });

    const user = userEvent.setup();
    await renderLoginPage();

    await user.type(screen.getByLabelText(/email address/i), 'unconfirmed@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.click(screen.getByRole('button', { name: /^log in$/i }));

    expect(
      await screen.findByRole('button', { name: /resend confirmation email/i })
    ).toBeInTheDocument();
  });

  it('calls supabase.auth.resend with the email when resend button is clicked', async () => {
    mockSignIn.mockResolvedValue({ data: {}, error: { message: 'Email not confirmed' } });

    const user = userEvent.setup();
    await renderLoginPage();

    await user.type(screen.getByLabelText(/email address/i), 'unconfirmed@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.click(screen.getByRole('button', { name: /^log in$/i }));

    const resendBtn = await screen.findByRole('button', { name: /resend confirmation email/i });
    await user.click(resendBtn);

    await waitFor(() => expect(mockResend).toHaveBeenCalledOnce());
    expect(mockResend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'unconfirmed@example.com',
      options: { emailRedirectTo: expect.stringContaining('/auth/callback') },
    });
  });

  it('shows a success message after resend succeeds', async () => {
    mockSignIn.mockResolvedValue({ data: {}, error: { message: 'Email not confirmed' } });

    const user = userEvent.setup();
    await renderLoginPage();

    await user.type(screen.getByLabelText(/email address/i), 'unconfirmed@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.click(screen.getByRole('button', { name: /^log in$/i }));

    const resendBtn = await screen.findByRole('button', { name: /resend confirmation email/i });
    await user.click(resendBtn);

    expect(await screen.findByText(/confirmation email resent/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /resend/i })).not.toBeInTheDocument();
  });
});
