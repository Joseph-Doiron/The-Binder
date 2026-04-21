// =============================================================================
// SUPABASE BROWSER CLIENT
// =============================================================================
// Use this in Client Components ('use client') only.
// Creates a Supabase client that works in the browser using cookies for auth.
//
// Usage:
//   import { createClient } from '@/lib/supabase/client'
//   const supabase = createClient()
// =============================================================================

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

function getEnvironmentVariable() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error('Missing Supabase environment variables');
  }

  return { url, key };
}

// AI-assisted: creates a singleton-like browser Supabase client using @supabase/ssr
export function createClient(): SupabaseClient {
  const { url, key } = getEnvironmentVariable();
  return createBrowserClient(url, key);
}
