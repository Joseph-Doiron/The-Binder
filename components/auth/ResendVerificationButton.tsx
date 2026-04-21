'use client';

import { useActionState, useState, useEffect, useRef } from 'react';
import { resendVerificationEmail } from '@/app/actions/auth';
import type { ActionState } from '@/types';

const COOLDOWN_SECONDS = 60;

const initialState: ActionState<null> = { status: 'idle' };

export function ResendVerificationButton({ email }: { email: string }) {
  const [state, action, isPending] = useActionState(resendVerificationEmail, initialState);
  const [secondsLeft, setSecondsLeft] = useState(0);
  // AI-assisted: store end time in a ref so the effect body never calls setState directly,
  // satisfying the react-hooks/set-state-in-effect lint rule.
  const cooldownEndRef = useRef<number | null>(null);

  useEffect(() => {
    if (state.status !== 'success') return;
    cooldownEndRef.current = Date.now() + COOLDOWN_SECONDS * 1000;
    const id = setInterval(() => {
      const remaining = Math.max(0, Math.ceil(((cooldownEndRef.current ?? 0) - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) clearInterval(id);
    }, 200); // 200ms tick keeps display accurate
    return () => clearInterval(id);
  }, [state.status]);

  // secondsLeft is updated by the interval callback — no Date.now() call in render
  const inCooldown = secondsLeft > 0;

  return (
    <div className="mt-6 space-y-2 text-center">
      {state.status === 'success' && (
        <p role="status" className="text-sm text-green-600 dark:text-green-400">
          {state.message}
        </p>
      )}
      {state.status === 'error' && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.message}
        </p>
      )}
      <form action={action}>
        <input type="hidden" name="email" value={email} />
        <button
          type="submit"
          disabled={isPending || inCooldown}
          className="text-sm font-medium text-primary hover:text-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending
            ? 'Sending…'
            : inCooldown
              ? `Resend in ${secondsLeft}s`
              : "Didn't receive it? Resend email"}
        </button>
      </form>
    </div>
  );
}
