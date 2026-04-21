// =============================================================================
// TOUR STORAGE KEYS
// =============================================================================
// Single source of truth for localStorage / sessionStorage keys used by the
// onboarding tour flow. Import from here instead of duplicating the raw string.
// =============================================================================

/**
 * localStorage key set by SignupForm after a successful account creation.
 * WelcomeTourModal reads this key on the first dashboard visit to decide
 * whether to show the welcome prompt.
 */
export const WELCOME_TOUR_FLAG = 'tcg_welcome_tour_pending';
