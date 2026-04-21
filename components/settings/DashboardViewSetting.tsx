'use client';

// =============================================================================
// DashboardViewSetting — radio-button toggle for the dashboard collection view
// =============================================================================
// Allows users to choose between "All Collections" grid and "Focus Mode"
// (single-collection preview) on their dashboard. Saves immediately on change
// via an upsert to user_settings, with no save button required.
//
// The success/error indicator uses an aria-live region to notify screen readers,
// matching the accessible pattern used elsewhere in the settings page.
// =============================================================================

// AI-assisted: immediate-persist radio toggle for dashboard_collection_view user setting

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type SaveStatus = 'idle' | 'saved' | 'error';

interface DashboardViewSettingProps {
  /** The user's current dashboard_collection_view value from user_settings. */
  initialValue: boolean;
}

export function DashboardViewSetting({ initialValue }: DashboardViewSettingProps) {
  const [value, setValue] = useState(initialValue);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');

  const handleChange = async (newValue: boolean) => {
    setValue(newValue);
    setSaveStatus('idle');

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setSaveStatus('error');
        return;
      }

      // Upsert so this also handles the edge case where the row does not exist yet
      const { error } = await supabase
        .from('user_settings')
        .upsert({ id: user.id, dashboard_collection_view: newValue }, { onConflict: 'id' });

      if (error) {
        setSaveStatus('error');
        return;
      }

      setSaveStatus('saved');
      // Auto-clear the success indicator after 2.5 s
      setTimeout(() => setSaveStatus('idle'), 2500);
    } catch {
      setSaveStatus('error');
    }
  };

  return (
    <div>
      <fieldset>
        <legend className="text-sm font-medium text-foreground">Dashboard Collection View</legend>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose how your collections are displayed on your dashboard.
        </p>

        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:gap-6">
          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="radio"
              name="dashboard_collection_view"
              value="all"
              checked={value === true}
              onChange={() => void handleChange(true)}
              className="h-4 w-4 border-border text-primary focus:ring-primary"
            />
            <span className="text-sm text-foreground">All Collections</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="radio"
              name="dashboard_collection_view"
              value="focus"
              checked={value === false}
              onChange={() => void handleChange(false)}
              className="h-4 w-4 border-border text-primary focus:ring-primary"
            />
            <span className="text-sm text-foreground">Focus Mode</span>
          </label>
        </div>

        {/* Inline save status — accessible via aria-live */}
        <div aria-live="polite" aria-atomic="true" className="mt-2 min-h-[1.25rem]">
          {saveStatus === 'saved' && (
            <p className="text-xs text-green-600 dark:text-green-400">Setting saved.</p>
          )}
          {saveStatus === 'error' && (
            <p className="text-xs text-red-600 dark:text-red-400">
              Could not save setting. Please try again.
            </p>
          )}
        </div>
      </fieldset>
    </div>
  );
}
