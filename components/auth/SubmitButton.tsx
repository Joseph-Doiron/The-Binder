'use client';

import { useFormStatus } from 'react-dom';

export function SubmitButton({
  label,
  pendingLabel,
  pending: pendingOverride,
}: {
  label: string;
  pendingLabel: string;
  pending?: boolean;
}) {
  const { pending } = useFormStatus();
  const isPending = pendingOverride ?? pending;

  return (
    <button
      type="submit"
      disabled={isPending}
      className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {isPending ? pendingLabel : label}
    </button>
  );
}
