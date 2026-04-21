'use client';

// =============================================================================
// CLIENT PROVIDERS
// =============================================================================
// Wraps the application in all required client-side context providers.
// Currently provides TanStack Query for server-state management.
//
// This is a separate 'use client' leaf component so that the root layout
// can remain a Server Component.
// AI-assisted: QueryClient instantiation pattern for Next.js App Router
// =============================================================================

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import TourOverlay from '@/components/tour/TourOverlay';

export default function Providers({ children }: { children: React.ReactNode }) {
  // One QueryClient per browser tab — recreated on module reload in dev,
  // but stable across re-renders within a session.
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Match the server-side cache TTL so client doesn't re-fetch
            // results that are already fresh on the server.
            staleTime: 5 * 60 * 1000, // 5 minutes
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {/* Renders the guided-tour tooltip overlay globally on every page when a tour step is active */}
      <TourOverlay />
    </QueryClientProvider>
  );
}
