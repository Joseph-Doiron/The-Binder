// =============================================================================
// TESTS — app/(auth)/verify-email/page.tsx
// =============================================================================
// Verifies the VerifyEmailPage component:
//   - Renders a "check your email" heading
//   - Renders a note about checking spam / junk folder
//   - Renders a link back to /signup
// =============================================================================

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';

import VerifyEmailPage from '@/app/(auth)/verify-email/page';

describe('VerifyEmailPage', () => {
  const defaultProps = {
    searchParams: Promise.resolve({}),
  };

  it('renders a "check your email" heading', async () => {
    render(await VerifyEmailPage(defaultProps));
    expect(screen.getByRole('heading', { name: /check your email/i })).toBeInTheDocument();
  });

  it('mentions checking spam or junk folder', async () => {
    render(await VerifyEmailPage(defaultProps));
    expect(screen.getByText(/spam|junk/i)).toBeInTheDocument();
  });

  it('renders a link back to the signup page', async () => {
    render(await VerifyEmailPage(defaultProps));
    const link = screen.getByRole('link', { name: /sign up again/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '/signup');
  });
});
