// =============================================================================
// HEALTH CHECK API ROUTE
// =============================================================================
// A health check endpoint that verifies the application and its dependencies
// are running correctly, including the Supabase connection.
//
// Usage: GET /api/health
// Returns: { status: 'ok'|'degraded', timestamp, environment, supabase }
//
// This is a Next.js App Router Route Handler. Learn more:
// https://nextjs.org/docs/app/building-your-application/routing/route-handlers
//
// See /docs/api-routes.md for detailed guidance on creating API routes.
// =============================================================================

import { NextResponse } from 'next/server';
import type { ApiResponse, ApiError } from '@/types';

interface HealthData {
  status: 'ok' | 'degraded';
  timestamp: string;
  environment: string;
  supabase: 'connected' | 'unreachable' | 'not_configured' | 'invalid_key';
}

/**
 * GET /api/health
 * Returns the health status of the application including Supabase connectivity.
 */
export async function GET() {
  try {
    // AI-assisted: checks Supabase connectivity by pinging the PostgREST root endpoint.
    // A 200 response means the project URL and anon key are valid and the service is live.
    let supabaseStatus: HealthData['supabase'] = 'not_configured';

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (supabaseUrl && supabaseAnonKey) {
      try {
        const baseUrl = supabaseUrl.replace(/\/+$/, '');
        const res = await fetch(`${baseUrl}/rest/v1/`, {
          headers: {
            apikey: supabaseAnonKey,
            Authorization: `Bearer ${supabaseAnonKey}`,
          },
          // Prevent the health check from hanging indefinitely
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          supabaseStatus = 'connected';
        } else if (res.status === 401) {
          // Reached Supabase but the key was rejected — wrong key type or value
          supabaseStatus = 'invalid_key';
        } else {
          supabaseStatus = 'unreachable';
        }
      } catch {
        supabaseStatus = 'unreachable';
      }
    }

    const overallStatus = supabaseStatus === 'connected' ? 'ok' : 'degraded';

    return NextResponse.json<ApiResponse<HealthData>>(
      {
        data: {
          status: overallStatus,
          timestamp: new Date().toISOString(),
          environment: process.env.NODE_ENV || 'development',
          supabase: supabaseStatus,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Health check failed unexpectedly:', error);
    return NextResponse.json<ApiError>(
      { error: 'Internal Server Error', message: 'Health check failed', statusCode: 500 },
      { status: 500 }
    );
  }
}
