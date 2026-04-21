'use client';

// =============================================================================
// ThemeToggleSetting — light/dark mode radio toggle for the Preferences section
// =============================================================================
// Reads and updates the theme via useTheme (localStorage-persisted).
// No database interaction needed — theme is stored in the browser only.
// Matches the radio-button pattern used by DashboardViewSetting.
// =============================================================================

// AI-assisted: client-side appearance preference toggle for the account settings Preferences section

import { useTheme } from '@/hooks/useTheme';

export function ThemeToggleSetting() {
  const { theme, toggleTheme } = useTheme();

  const handleChange = (selected: 'light' | 'dark') => {
    if (selected !== theme) toggleTheme();
  };

  return (
    <div>
      <fieldset>
        <legend className="text-sm font-medium text-foreground">Appearance</legend>
        <p className="mt-1 text-sm text-muted-foreground">Choose your preferred colour scheme.</p>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:gap-6">
          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="radio"
              name="theme"
              value="light"
              checked={theme === 'light'}
              onChange={() => handleChange('light')}
              className="h-4 w-4 border-border text-primary focus:ring-primary"
            />
            <span className="text-sm text-foreground">Light</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="radio"
              name="theme"
              value="dark"
              checked={theme === 'dark'}
              onChange={() => handleChange('dark')}
              className="h-4 w-4 border-border text-primary focus:ring-primary"
            />
            <span className="text-sm text-foreground">Dark</span>
          </label>
        </div>
      </fieldset>
    </div>
  );
}
