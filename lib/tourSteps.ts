// =============================================================================
// TOUR STEP DEFINITIONS
// =============================================================================
// Central configuration for every step in the onboarding guided tour.
// To add a new step: append an entry here and add a matching data-tour
// attribute to the target element in the relevant component.
//
// AI-assisted: centralized tour step config with dialogue copy
// =============================================================================

// 'next' advances the tour with a button click; 'do-it' waits for the user to perform an action.
export type TourActionType = 'next' | 'do-it';

export interface TourStepDefinition {
  /** 0-indexed sequential ID — must match the array index. */
  id: number;
  /** Route path where this step renders. */
  page: string;
  /** Value of the data-tour attribute on the anchor element. */
  anchorId: string;
  /** Friendly dialogue shown in the tooltip. */
  dialogue: string;
  /** "next" = user clicks Next to proceed; "do-it" = waits for a real action. */
  actionType: TourActionType;
  /** Custom event name (on window) that signals a "do-it" step is complete. */
  completionEvent?: string;
  /** If true, the Next/Do It button navigates to a different page. */
  navigateTo?: string;
  /** Human-readable name of the destination page, used in the button label (e.g. "Dashboard"). */
  navigateLabel?: string;
  /** Extra pixels to expand the highlight ring beyond the anchor's bounding rect on all sides. */
  highlightPadding?: number;
  /** If true, the primary action button is hidden (useful for do-it steps that auto-advance via anchor click). */
  hideButton?: boolean;
}

// AI-assisted: dialogue copy for the onboarding guided tour
export const TOUR_STEPS: TourStepDefinition[] = [
  // ── Profile page ──────────────────────────────────────────────────────────
  {
    id: 0,
    page: '/profile',
    anchorId: 'profile-section',
    dialogue:
      'This is your profile page. You can update your username and upload a profile picture here.',
    actionType: 'next',
  },
  {
    id: 1,
    page: '/profile',
    anchorId: 'subscription-section',
    dialogue:
      "Here's your subscription info. Free users can upgrade at any time to unlock extra features like AI card identification!",
    actionType: 'next',
  },
  {
    id: 2,
    page: '/profile',
    anchorId: 'tour-start-section',
    dialogue:
      "You can restart this tour anytime from this button. Now let's check out your dashboard!",
    actionType: 'do-it',
    navigateTo: '/dashboard',
    navigateLabel: 'Dashboard',
  },

  // ── Dashboard ─────────────────────────────────────────────────────────────
  {
    id: 3,
    page: '/dashboard',
    anchorId: 'stats-row',
    dialogue:
      "These are your stats at a glance. You'll see your total collections, cards, and AI checks here.",
    actionType: 'next',
  },
  {
    id: 4,
    page: '/dashboard',
    anchorId: 'collections-section',
    dialogue:
      'This is your collections area. Collections help you organize your cards by game or theme.',
    actionType: 'next',
  },
  {
    id: 5,
    page: '/dashboard',
    anchorId: 'create-collection-btn',
    dialogue: 'Click this button to create your first collection. Give it a name and pick a game!',
    actionType: 'do-it',
    hideButton: true,
  },
  {
    id: 6,
    page: '/dashboard',
    anchorId: 'collection-modal',
    dialogue:
      "Fill in the form and hit create. Once your collection is ready, we'll head straight to card search!",
    actionType: 'do-it',
    completionEvent: 'tour:collection-created',
    navigateTo: '/cards/search',
    navigateLabel: 'Search Cards',
  },

  // ── Card search ───────────────────────────────────────────────────────────
  {
    id: 7,
    page: '/cards/search',
    anchorId: 'game-collection-selectors',
    dialogue:
      'Before searching, set up your filters here. First, pick the card game you want to search — if your collection is scoped to a specific game (like Pokémon or Yu-Gi-Oh!), make sure you select that same game so your collection appears in the dropdown. Then choose the collection you want to add cards to.',
    actionType: 'next',
    highlightPadding: 20,
  },
  {
    id: 8,
    page: '/cards/search',
    anchorId: 'search-input',
    dialogue:
      'Now type a card name in the search box. Results will appear automatically as you type.',
    actionType: 'do-it',
    completionEvent: 'tour:search-performed',
  },
  {
    id: 9,
    page: '/cards/search',
    anchorId: 'card-results',
    dialogue:
      'Here are your search results! Find a card and click Add to put it in your collection.',
    actionType: 'do-it',
    completionEvent: 'tour:card-added',
  },
  {
    id: 10,
    page: '/cards/search',
    anchorId: 'card-results',
    dialogue:
      "You did it! You've added your first card. You're all set to start building your collection. Happy collecting!",
    actionType: 'next',
  },
];

// Convenience constant used throughout the tour system to bounds-check step indices.
export const TOTAL_TOUR_STEPS = TOUR_STEPS.length;
