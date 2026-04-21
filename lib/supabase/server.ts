// =============================================================================
// SUPABASE SERVER CLIENT
// =============================================================================
// Use this in Server Components, Route Handlers, and Server Actions.
// Creates a Supabase client that reads/writes cookies for auth session management.
//
// Usage:
//   import { createSupabaseClient } from '@/lib/supabase/server'
//   const supabase = await createSupabaseClient()
// =============================================================================

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

function getEnvironmentVariable() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error('Missing Supabase environment variables');
  }

  return { url, key };
}

// AI-assisted: creates a server-side Supabase client with full cookie read/write
// access required for session refresh per the @supabase/ssr documentation

export async function createSupabaseClient() {
  const cookieStore = await cookies();

  const { url, key } = getEnvironmentVariable();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // setAll can be called from a Server Component where cookies cannot
          // be set. This is safe to ignore if the middleware is refreshing
          // the session — the session will still be valid for this request.
        }
      },
    },
  });
}
