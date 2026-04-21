import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

// Verify Redis credentials are configured
const validateRedisConfig = () => {
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    throw new Error(
      'Rate limiting is enabled but Redis credentials are missing. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in your environment.'
    );
  }
};

// Initialize Redis client using environment variables
// AI-assisted: Creates serverless Redis client for rate limiting
const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL || '',
  token: process.env.UPSTASH_REDIS_REST_TOKEN || '',
});

// ============================================================================
// Rate Limiters for Different Route Types
// ============================================================================

/**
 * Strict rate limiter for authentication routes (forgot password, reset password, change password)
 * Prevents brute force attacks on sensitive endpoints
 * Limit: 5 requests per 15 minutes per IP
 */
// AI-assisted: analytics disabled to eliminate extra HTTP call to Upstash per request
export const authRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.fixedWindow(5, '15 m'),
  analytics: false,
  prefix: 'ratelimit:auth',
});

/**
 * Very strict rate limiter for payment/subscription routes
 * Prevents abuse of payment endpoints
 * Limit: 10 requests per 5 minutes per IP
 */
export const paymentRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.fixedWindow(10, '5 m'),
  analytics: false,
  prefix: 'ratelimit:payment',
});

/**
 * Moderate rate limiter for AI/gleamvision routes
 * Protects expensive AI operations from abuse
 * Limit: 20 requests per 1 minute per IP (can be adjusted based on usage)
 */
export const aiRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.fixedWindow(20, '1 m'),
  analytics: false,
  prefix: 'ratelimit:ai',
});

/**
 * General rate limiter for public API routes
 * Limit: 30 requests per 1 minute per IP
 */
export const generalRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.fixedWindow(30, '1 m'),
  analytics: false,
  prefix: 'ratelimit:general',
});

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Extract IP address from request headers
 * Works with proxies and CDNs
 */
export function getClientIp(headers: Headers): string {
  const forwardedFor = headers.get('x-forwarded-for');
  if (forwardedFor) {
    return forwardedFor.split(',')[0].trim();
  }

  const realIp = headers.get('x-real-ip');
  if (realIp) {
    return realIp;
  }

  // Fallback for development or direct connections
  return headers.get('cf-connecting-ip') || 'unknown';
}

/**
 * Check if a request is allowed based on rate limit
 * Returns true if request should be allowed, false if rate limited
 */
export async function checkRateLimit(
  limiter: Ratelimit,
  identifier: string
): Promise<{ allowed: boolean; remaining: number; resetAt: Date }> {
  try {
    validateRedisConfig();

    const result = await limiter.limit(identifier);

    // Await analytics operations
    await result.pending;

    return {
      allowed: result.success,
      remaining: Math.max(0, result.remaining),
      resetAt: new Date(result.reset),
    };
  } catch (error) {
    // Log the error but allow the request in case of Redis failure
    // This prevents rate limiting from breaking the application
    console.error('Rate limit check failed:', error);
    return {
      allowed: true,
      remaining: -1,
      resetAt: new Date(),
    };
  }
}
