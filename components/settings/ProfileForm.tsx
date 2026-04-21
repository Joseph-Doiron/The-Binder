'use client';

// =============================================================================
// ProfileForm — editable username field + profile picture upload
// =============================================================================
// Client component: submits via Server Action and shows inline
// success / error feedback without a full page reload. Also handles profile
// picture upload with cropping via ProfilePictureUpload component.
//
// AI-assisted: controlled form with optimistic UI and error handling
// =============================================================================

import { useActionState, useEffect, useReducer, useState } from 'react';
import { cn } from '@/lib/utils';
import { ProfilePictureUpload } from './ProfilePictureUpload';
import { updateProfile } from '@/app/actions/profile';
import type { ActionState } from '@/types';

interface ProfileFormProps {
  initialUsername: string;
  email: string;
  initialProfilePictureUrl: string | null;
}

// AI-assisted: reducer consolidates savedUsername, bannerVisible, and the previous
// action-state snapshot into a single atom. One dispatch during render (instead of
// three separate setState calls) satisfies react-hooks/set-state-in-effect because
// dispatch is not setState, and the render-body guard pattern only fires once per
// new action result. See: react.dev/learn/extracting-state-logic-into-a-reducer
interface ProfileFormState {
  savedUsername: string;
  bannerVisible: boolean;
  prevActionState: ActionState<{ username: string }> | null;
}

type ProfileFormAction =
  | { type: 'success'; username: string; snapshot: ActionState<{ username: string }> }
  | { type: 'hideBanner' };

function profileFormReducer(state: ProfileFormState, action: ProfileFormAction): ProfileFormState {
  switch (action.type) {
    case 'success':
      return {
        savedUsername: action.username,
        bannerVisible: true,
        prevActionState: action.snapshot,
      };
    case 'hideBanner':
      return { ...state, bannerVisible: false };
  }
}

export function ProfileForm({
  initialUsername,
  email,
  initialProfilePictureUrl,
}: ProfileFormProps) {
  const [username, setUsername] = useState(initialUsername);
  const [profilePictureUrl, setProfilePictureUrl] = useState(initialProfilePictureUrl);
  const initialActionState: ActionState<{ username: string }> = { status: 'idle' };
  const [state, action, isPending] = useActionState(updateProfile, initialActionState);

  const [formState, dispatch] = useReducer(profileFormReducer, {
    savedUsername: initialUsername,
    bannerVisible: false,
    prevActionState: null,
  });

  // Detect each new successful action by comparing state object identity. Dispatching
  // a single action during render (not useEffect) satisfies react-hooks/set-state-in-effect
  // because useReducer dispatch is not setState.
  if (formState.prevActionState !== state && state.status === 'success' && state.data?.username) {
    dispatch({ type: 'success', username: state.data.username, snapshot: state });
  }

  // Hide the success banner after 3 seconds. setBannerVisible fires inside the async
  // setTimeout callback — not synchronously in the effect body — so
  // react-hooks/set-state-in-effect is satisfied.
  useEffect(() => {
    if (!formState.bannerVisible) return;
    const timer = setTimeout(() => dispatch({ type: 'hideBanner' }), 3000);
    return () => clearTimeout(timer);
  }, [formState.bannerVisible]);

  const isDirty = username.trim() !== formState.savedUsername;

  return (
    <form action={action} noValidate>
      <div className="space-y-5">
        {/* Profile Picture Upload */}
        <div>
          <h3 className="block text-sm font-medium text-foreground mb-3">Profile Picture</h3>
          <ProfilePictureUpload
            currentPictureUrl={profilePictureUrl}
            onUploadSuccess={(newUrl) => {
              setProfilePictureUrl(newUrl);
            }}
          />
        </div>

        {/* Username */}
        <div>
          <label htmlFor="settings-username" className="block text-sm font-medium text-foreground">
            Username
          </label>
          <input
            id="settings-username"
            name="username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            maxLength={50}
            autoComplete="username"
            aria-describedby={state.status === 'error' ? 'username-error' : undefined}
            aria-invalid={state.status === 'error'}
            className={cn(
              'mt-2 block w-full rounded-lg border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1',
              state.status === 'error'
                ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                : 'border-border focus:border-primary focus:ring-primary'
            )}
          />
          {state.status === 'error' && state.message && (
            <p id="username-error" role="alert" className="mt-1.5 text-sm text-red-600">
              {state.message}
            </p>
          )}
          <p className="mt-1.5 text-xs text-muted-foreground">
            Letters, numbers, dots, hyphens and underscores only. Max 50 characters.
          </p>
        </div>

        {/* Email — read-only */}
        <div>
          <label htmlFor="settings-email" className="block text-sm font-medium text-foreground">
            Email address
          </label>
          <input
            id="settings-email"
            type="email"
            value={email}
            readOnly
            disabled
            aria-describedby="email-hint"
            className="mt-2 block w-full cursor-not-allowed rounded-lg border border-border bg-muted px-4 py-3 text-sm text-muted-foreground"
          />
          <p id="email-hint" className="mt-1.5 text-xs text-muted-foreground">
            Email is managed by your authentication provider and cannot be changed here.
          </p>
        </div>

        {/* Submit */}
        <div className="flex items-center gap-4">
          <button
            type="submit"
            disabled={!isDirty || isPending}
            className="rounded-lg bg-primary px-6 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? 'Saving…' : 'Save changes'}
          </button>

          {formState.bannerVisible && (
            <p role="status" aria-live="polite" className="text-sm text-green-600">
              Changes saved.
            </p>
          )}
        </div>
      </div>
    </form>
  );
}
