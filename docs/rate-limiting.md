# Rate Limiting Setup Guide

This project uses **Upstash Redis** for serverless rate limiting. Rate limiting has been applied to sensitive API routes to prevent brute force attacks and abuse.

## What's Rate Limited

| Endpoint Group | Limiter | Rate | Purpose |
|---|---|---|---|
| **Auth Routes** | `authRatelimit` | 5 req/15 min | Prevent brute force on password reset, change, forgot |
| **AI Routes** | `aiRatelimit` | 20 req/1 min | Protect expensive AI operations (card identification) |
| **Payment Routes** | `paymentRatelimit` | 10 req/5 min | Prevent payment abuse and fraud attempts |

## Setup Steps

### 1. Create an Upstash Account & Redis Database

1. Go to [upstash.com](https://upstash.com) and sign up for a free account
2. Create a new **Redis** database (not Kafka)
3. Choose **Global** for best latency across regions or your nearest region
4. Wait for the database to be created (takes ~30 seconds)

### 2. Get Your Credentials

In the Upstash Dashboard:
1. Click on your Redis database
2. Scroll to **REST API** section
3. Copy these two values:
   - `UPSTASH_REDIS_REST_URL` — your Redis REST endpoint
   - `UPSTASH_REDIS_REST_TOKEN` — your authentication token

**⚠️ Keep these secret!** Never commit them to git.

### 3. Add to Environment Variables

Add to your `.env.local` file:

```bash
UPSTASH_REDIS_REST_URL=https://your-database-name.upstash.io
UPSTASH_REDIS_REST_TOKEN=YOUR_TOKEN_HERE
```

### 4. Test the Setup

1. Start your dev server: `pnpm dev`
2. Try a password reset: visit `/forgot-password` multiple times rapidly
3. After 5 attempts in 15 minutes, you should see: `"Too many password reset attempts. Please try again later."`
4. Check that the `Retry-After` header is set (wait time until next request allowed)

## How Rate Limiting Works

**Location**: [lib/ratelimit.ts](./lib/ratelimit.ts)

- **Fixed Window Algorithm**: Resets after a fixed time period (e.g., 15 minutes)
- **Per-IP Tracking**: Each IP address has independent limits
- **Graceful Degradation**: If Redis is unreachable, requests are allowed (safety fail-open)
- **Analytics**: Rate limit usage is tracked in Upstash Dashboard

## Endpoints Protected

**Authentication** (`/api/auth/*`):
- `POST /api/auth/forgot-password` — Email reset requests
- `POST /api/auth/reset-password` — Password resets
- `POST /api/auth/change-password` — Password changes in profile

**AI/GleamVision** (`/api/gleamvision/*`):
- `POST /api/gleamvision/identify` — Single card identification
- `POST /api/gleamvision/identify_multi` — Multi-card identification
- `GET /api/gleamvision/cards` — Card search

**Payments** (`/api/subscription/*`):
- `POST /api/subscription/checkout` — Create checkout session
- `POST /api/subscription/cancel` — Cancel subscription
- `GET /api/subscription/upgrade-preview` — Preview upgrade cost

## Error Responses

When rate limited, you'll get a **429 Too Many Requests** response:

```json
{
  "error": "Too Many Requests",
  "message": "Too many password reset attempts. Please try again later.",
  "statusCode": 429
}
```

The `Retry-After` header indicates how many seconds to wait before retrying:

```
Retry-After: 45
```

## Monitoring & Debugging

### View Rate Limit Usage

1. Log in to Upstash Dashboard
2. Click your Redis database
3. Navigate to **Insights** tab
4. View real-time commands and data size

### Check Rate Limit Status

The utility returns:
- `allowed: boolean` — whether the request passed the limit
- `remaining: number` — requests left in current window
- `resetAt: Date` — when the limit resets

### Disable Rate Limiting (Development Only)

To temporarily disable rate limiting for development:

1. Edit [lib/ratelimit.ts](./lib/ratelimit.ts)
2. Comment out `validateRedisConfig()` or modify the `checkRateLimit` function to always return `{ allowed: true, remaining: -1, resetAt: new Date() }`

**⚠️ Never disable in production!**

## Pricing

**Upstash Free Tier (Generous)**:
- 10,000 commands/day
- 256 MB storage
- 1 database
- Web console access

For a small TCG collection app, you'll use far less than the free tier allows. Estimated usage: ~100-500 commands/day.

If you exceed, paid plans start at **$0.20 per 100k commands**.

## Context7 Documentation

This implementation follows **Upstash Rate Limit** best practices (verified via Context7):
- Uses `fixedWindow` algorithm for simplicity and performance
- Implements Redis-backed state (no in-memory limits that reset on deploy)
- Handles missing credentials gracefully with warning logs
- Scales globally with Upstash's REST API (no connection pools needed)

See: [Upstash Rate Limit Docs](https://upstash.com/docs/redis/sdks/ratelimit-ts/gettingstarted)

## Troubleshooting

| Issue | Solution |
|---|---|
| "Rate limiting is enabled but Redis credentials are missing" | Add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to `.env.local` |
| All requests are rate limited immediately | Check that your Redis credentials are correct in Upstash Dashboard |
| Rate limiting not working (all requests pass) | Verify `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set and non-empty |
| High latency in rate limit checks | Use Upstash **Global** region or select your closest geographic region |

## Next Steps

- [ ] Get Upstash Redis credentials
- [ ] Add credentials to `.env.local`
- [ ] Test rate limiting locally
- [ ] Deploy to production
- [ ] Monitor usage in Upstash Dashboard
- [ ] Adjust rate limits based on production traffic patterns
