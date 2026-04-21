// =============================================================================
// ROUTE HANDLER — GET /api/status
// =============================================================================
// Public endpoint — no auth required.
// Returns whether the GleamVision AI service is currently reachable.
// Clients can poll this (e.g. on page load) to conditionally show AI features.
//
// Usage (client-side):
//   const { data } = await fetch('/api/status').then(r => r.json());
//   if (data.aiAvailable) { /* show AI features */ }
// =============================================================================

import { NextResponse } from 'next/server';
import { isAvailable } from '@/lib/ai/gleamvision';
import type { ApiResponse, ApiError } from '@/types';

export async function GET(): Promise<
  NextResponse<ApiResponse<{ aiAvailable: boolean }> | ApiError>
> {
  try {
    const aiAvailable = await isAvailable();
    return NextResponse.json<ApiResponse<{ aiAvailable: boolean }>>({
      data: { aiAvailable },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('GET /api/status error:', message);
    return NextResponse.json<ApiError>(
      { error: 'Internal Server Error', message: 'Something went wrong.', statusCode: 500 },
      { status: 500 }
    );
  }
}
