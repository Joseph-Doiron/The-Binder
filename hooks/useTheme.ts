'use client';

// AI-assisted: manages dark/light theme toggle with localStorage persistence
// and system preference (prefers-color-scheme) detection as a fallback.

import { useState, useEffect } from 'react';
import type { Theme } from '@/types';

export function useTheme(): { theme: Theme; toggleTheme: () => void } {
  // SSR-safe initial state — the anti-FOUC script in layout.tsx handles the
  // visual state before React hydration completes, so no flash occurs.
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    let resolved: Theme = 'light';
    try {
      const stored = localStorage.getItem('theme');
      const validStored: Theme | null = stored === 'dark' || stored === 'light' ? stored : null;
      // Nested try so a matchMedia failure still lets us use the stored value.
      let systemDark = false;
      try {
        systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      } catch {
        // matchMedia unavailable — keep systemDark as false.
      }
      resolved = validStored ?? (systemDark ? 'dark' : 'light');
    } catch {
      // localStorage blocked (SecurityError in sandboxed iframes / strict privacy
      // modes). Fall back to system preference without touching storage.
      try {
        resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      } catch {
        // matchMedia also unavailable — stay with SSR default 'light'.
      }
    }

    // Rationale for disable: localStorage is a browser API unavailable during SSR.
    // Starting state as 'light' matches the server render (no hydration mismatch);
    // the anti-FOUC <script> in layout.tsx prevents any visual flash.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme(resolved);
    document.documentElement.classList.toggle('dark', resolved === 'dark');
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      try {
        localStorage.setItem('theme', next);
      } catch {
        // Storage quota / SecurityError — state and DOM class are already updated
        // so the toggle works for this session; the preference just won't persist.
      }
      return next;
    });
  };

  return { theme, toggleTheme };
}
