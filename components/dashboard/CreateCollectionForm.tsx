'use client';

import { useActionState, useEffect, useReducer, useRef } from 'react';
import { createCollection } from '@/app/actions/collections';
import type { ActionState, CreateCollectionGame, CreateCollectionResponse } from '@/types';

// AI-assisted: reducer owns all form field state alongside the previous action-state
// snapshot. A single dispatch during render (instead of three separate setState calls)
// satisfies react-hooks/set-state-in-effect because dispatch is not setState.
// See: react.dev/learn/extracting-state-logic-into-a-reducer
interface CollectionFormState {
  collectionName: string;
  game: CreateCollectionGame;
  prevActionState: ActionState<CreateCollectionResponse> | null;
}

type CollectionFormAction =
  | { type: 'setName'; value: string }
  | { type: 'setGame'; value: CreateCollectionGame }
  | { type: 'resetOnSuccess'; snapshot: ActionState<CreateCollectionResponse> };

function collectionFormReducer(
  state: CollectionFormState,
  action: CollectionFormAction
): CollectionFormState {
  switch (action.type) {
    case 'setName':
      return { ...state, collectionName: action.value };
    case 'setGame':
      return { ...state, game: action.value };
    case 'resetOnSuccess':
      return { collectionName: '', game: 'all', prevActionState: action.snapshot };
  }
}

// AI-assisted: dashboard form for creating user collections with game scoping.
export default function CreateCollectionForm() {
  const initialActionState: ActionState<CreateCollectionResponse> = { status: 'idle' };
  const [state, action, isPending] = useActionState(createCollection, initialActionState);

  const [formState, dispatch] = useReducer(collectionFormReducer, {
    collectionName: '',
    game: 'all',
    prevActionState: null,
  });

  // Detect each new successful action by comparing state object identity. A single
  // dispatch during render satisfies react-hooks/set-state-in-effect because
  // useReducer dispatch is not setState.
  if (formState.prevActionState !== state && state.status === 'success') {
    dispatch({ type: 'resetOnSuccess', snapshot: state });
  }

  // AI-assisted: track the last state object that fired the tour event so the
  // effect only dispatches once per successful submission, not on every render.
  const lastFiredStateRef = useRef<typeof state | null>(null);
  useEffect(() => {
    if (state.status === 'success' && lastFiredStateRef.current !== state) {
      lastFiredStateRef.current = state;
      window.dispatchEvent(new CustomEvent('tour:collection-created'));
    }
  }, [state]);

  return (
    <section className="rounded-xl border border-border bg-background p-6">
      <h2 className="text-xl font-semibold text-foreground">Create Collection</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Choose a collection name and scope it to one game, or set it to All games.
      </p>

      <form action={action} className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="md:col-span-2">
          <label htmlFor="collection-name" className="block text-sm font-medium text-foreground">
            Collection name
          </label>
          <input
            id="collection-name"
            name="collectionName"
            type="text"
            required
            value={formState.collectionName}
            onChange={(event) => dispatch({ type: 'setName', value: event.target.value })}
            className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            placeholder="My Trade Binder"
          />
        </div>

        <div>
          <label htmlFor="collection-game" className="block text-sm font-medium text-foreground">
            Game
          </label>
          <select
            id="collection-game"
            name="game"
            value={formState.game}
            onChange={(event) =>
              dispatch({ type: 'setGame', value: event.target.value as CreateCollectionGame })
            }
            className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="all">All games</option>
            <option value="mtg">Magic: The Gathering</option>
            <option value="yugioh">Yu-Gi-Oh!</option>
            <option value="pokemon">Pokemon</option>
          </select>
        </div>

        <div className="md:col-span-3">
          <button
            type="submit"
            disabled={isPending}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? 'Creating...' : 'Create Collection'}
          </button>
        </div>
      </form>

      {state.status === 'success' && state.message && (
        <p role="status" aria-live="polite" className="mt-4 text-sm text-foreground">
          {state.message}
        </p>
      )}

      {state.status === 'error' && state.message && (
        <p role="alert" aria-live="polite" className="mt-4 text-sm text-red-600">
          {state.message}
        </p>
      )}
    </section>
  );
}
