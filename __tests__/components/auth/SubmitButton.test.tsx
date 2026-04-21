// =============================================================================
// TESTS — components/auth/SubmitButton.tsx
// =============================================================================
// NEW — added in consolidation sweep
//
// Verifies:
//   - Renders with the idle label when not pending
//   - Renders with the pending label and is disabled when pending
//   - Responds to the pendingOverride prop
//
// useFormStatus is mocked because it requires a <form> action boundary.
// =============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// ---------------------------------------------------------------------------
// Mock useFormStatus from react-dom
// ---------------------------------------------------------------------------

const mockFormStatus = { pending: false, data: null, method: null, action: null };

vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom')>();
  return { ...actual, useFormStatus: () => mockFormStatus };
});

import { SubmitButton } from '@/components/auth/SubmitButton';

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  mockFormStatus.pending = false;
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

// NEW — added in consolidation sweep
describe('SubmitButton', () => {
  it('renders the idle label and is enabled when not pending', () => {
    render(<SubmitButton label="Sign in" pendingLabel="Signing in…" />);

    const button = screen.getByRole('button', { name: 'Sign in' });
    expect(button).toBeEnabled();
    expect(button).toHaveTextContent('Sign in');
  });

  it('renders the pending label and is disabled when useFormStatus reports pending', () => {
    mockFormStatus.pending = true;

    render(<SubmitButton label="Sign in" pendingLabel="Signing in…" />);

    const button = screen.getByRole('button', { name: 'Signing in…' });
    expect(button).toBeDisabled();
  });

  it('uses the pendingOverride prop over useFormStatus when provided', () => {
    mockFormStatus.pending = false;

    render(<SubmitButton label="Submit" pendingLabel="Submitting…" pending={true} />);

    const button = screen.getByRole('button', { name: 'Submitting…' });
    expect(button).toBeDisabled();
  });

  it('renders as a submit-type button', () => {
    render(<SubmitButton label="Go" pendingLabel="Going…" />);

    const button = screen.getByRole('button', { name: 'Go' });
    expect(button).toHaveAttribute('type', 'submit');
  });
});
