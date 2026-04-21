# System Flows

Brief reference for how each auth, subscription, and premium-access action flows through the system.
Use this to verify correct behaviour before and after code changes.

> **Note:** Several flows in this document describe the **intended post-fix state**, not the current
> code. Specifically: the Navbar server component (uses `refreshSession()` not `getSession()`),
> the proxy admin gate (fail-closed `!== 'admin'` not fail-open AND logic), the
> `customer.subscription.updated` webhook (writes `tier` from price ID mapping),
> the portal route (has rate limiting), and `resolveAdminContext()` (returns `userId`).
> These are the targets the verification checklist is written against.

---

## Auth Flows

### Registration
```
/signup form
  → supabase.auth.signUp()
  → Supabase creates auth user (no JWT yet) + sends verification email
  → user clicks link → /auth/confirm callback
  → Supabase issues first JWT → fires custom_access_token_hook at this point
  → hook writes JWT claims: user_role='user', subscription_tier='free'
  → User row inserted in public.User (via trigger or signup action)
  → redirect → /dashboard
```

### Login (no MFA enrolled)
```
/login form
  → supabase.auth.signInWithPassword()
  → custom_access_token_hook runs → JWT: user_role, subscription_tier
  → proxy.ts getUser() validates session, refreshes cookie
  → redirect → /dashboard
```

### Login (MFA enrolled — TOTP)
```
/login form
  → supabase.auth.signInWithPassword() → AAL1 session issued
  → proxy.ts: getAuthenticatorAssuranceLevel() → nextLevel='aal2', !=currentLevel
  → proxy redirects every non-/mfa-challenge route → /mfa-challenge
  → user enters TOTP → supabase.auth.mfa.challengeAndVerify()
  → AAL2 session issued
  → redirect → /dashboard
```

### Logout
```
NavbarClient logout button
  → supabase.auth.signOut()
  → Supabase clears sb-* cookies
  → onAuthStateChange fires SIGNED_OUT → navbar state cleared
  → router.push('/login')
```

---

## Session & JWT Claim Flows

### How JWT claims are populated
```
Any signIn() or token refresh
  → Supabase calls public.custom_access_token_hook (SECURITY DEFINER)
  → hook reads public.User.role → writes user_role claim
  → hook reads public.Subscription.tier → writes subscription_tier claim
  → defaults: user_role='user', subscription_tier='free' if no rows found
  → JWT valid for ~1 hour, then re-issued on next navigation
```

### How tier is read server-side (correct pattern)
```
Server Component / Route Handler
  → supabase.auth.refreshSession()           ← one network call
  → readTierFromAccessToken(session)          ← synchronous, no network call
  → (fallback) DB query if claim is null      ← for stale sessions
```

### How tier is read in Navbar (server)
```
Navbar.tsx (Server Component)
  → createSupabaseClient()
  → supabase.auth.refreshSession()            ← single network call
  → readClaimsFromAccessToken(session)        ← synchronous
  → Promise.all([getAuthenticatorAssuranceLevel(), DB profile query])
  → passes initialUser, initialIsAdmin, initialSubscriptionTier as props to NavbarClient
  → no flash, no skeleton — correct state in initial HTML
```

### How tier is read in NavbarClient (client-side)
```
NavbarClient.tsx (Client Component)
  → initialises state from server props (no loading state needed)
  → supabase.auth.onAuthStateChange((event, session) => ...)
    → skip INITIAL_SESSION (server already handled it)
    → getAuthenticatorAssuranceLevel() [AAL check]
    → Promise.all([
        DB profile query,
        readClaimsFromAccessToken(session)  ← synchronous, uses session from callback
      ])
    → setUser / setIsAdmin / setSubscriptionTier
```

---

## Route Protection Flows

### Proxy (proxy.ts) — runs on every matched request
```
Request arrives
  → supabase.auth.getUser()                   ← refreshes session if expired
  → supabase.auth.getClaims()                 ← reads JWT claims (in-memory, not DB)
  → getAuthenticatorAssuranceLevel()          ← reads in-memory session state

  Auth pages (/login, /signup, /forgot-password, /reset-password):
    user present → redirect /dashboard

  Dashboard (/dashboard/*):
    no user → redirect /login

  Cards (/cards/*):
    no user → redirect /login

  Profile (/profile/*):
    no user → redirect /login

  Admin (/admin/*):
    no user → redirect /login
    claimUserRole !== 'admin' → redirect /dashboard   ← fail-closed

  Premium API (/api/gleamvision/*):
    no user → 401
    subscription_tier not premium/premium_plus → 403
```

### Admin page double-check (server-side, beyond proxy)
```
Admin page / Server Component
  → requireAdminAndGetUserId()          ← used by pages that need userId
    → resolveAdminContext()
      → supabase.auth.refreshSession()        ← single network call
      → readClaimsFromAccessToken(session)    ← synchronous
      → if role≠admin: DB fallback check on User.role
      → if still ≠admin: return null → redirect /dashboard
    → returns userId (number | null)          ← user_id from User table; null if no profile row
  → admin page uses returned userId directly  ← no second getUser() call

  requireAdmin()                        ← simpler variant for pages that don't need userId
    → calls isCurrentUserAdmin() → resolveAdminContext()
    → redirects to /dashboard if not admin; returns void
```

### JWT staleness — when DB changes don't immediately appear in the token
```
The custom_access_token_hook ONLY runs on:
  - signIn()
  - supabase.auth.refreshSession()      ← explicit call
  - automatic token expiry + refresh    ← happens every ~1 hour

A DB change (tier upgrade via webhook, role promotion, etc.) does NOT
immediately update the active JWT. The stale window is up to ~1 hour.

Stale token handling per layer:
  proxy.ts:
    → reads claimUserRole from JWT for admin gate
    → no DB fallback (JWT-only by design)
    → stale admin demotion: user retains /admin access until next token refresh
    → stale tier downgrade: user retains /api/gleamvision access until next token refresh

  Navbar.tsx (server):
    → reads claims from refreshed JWT (refreshSession() — always fresh)
    → DB profile query for accurate User.role (DB is source of truth for admin)
    → isAdmin = claimedRole === 'admin' OR (claimedRole==null AND db.role==='admin')

  Route handlers (admin):
    → resolveAdminContext(): refreshSession() → readClaimsFromAccessToken()
    → DB fallback if claim is null (handles old sessions without the claim)

  Route handlers (/api/gleamvision):
    → proxy already checked tier claim
    → route handler re-checks tier claim (defense in depth)
    → no DB fallback in route handler — relies on JWT + proxy

Explicit refresh trigger:
  → cancel route calls supabase.auth.refreshSession() after DB downgrade
    so the JWT reflects free tier immediately (no stale window)
  → upgrade path: no explicit server-side refresh; client receives { upgraded: true }
    and the next navigation triggers a refresh naturally
```

### Admin role — promotion and demotion
```
Promotion (via admin dashboard or direct DB change):
  Admin in /admin/dashboard
    → PATCH /api/admin/users/[id]        ← sets User.role='admin' in DB
    → no immediate JWT change for target user
    → target user's stale window:
        proxy.ts     — still claimUserRole='user' until their next token refresh
        Navbar.tsx   — DB fallback detects role='admin' from profile query immediately
  requireAdmin — DB fallback in resolveAdminContext() detects role if JWT claim is stale
    → on target user's next sign-in or token refresh (~1h):
        custom_access_token_hook reads User.role='admin'
        new JWT: user_role='admin'
        proxy.ts admin gate now passes without DB fallback

Demotion:
  Admin sets User.role='user' in DB
    → same stale window applies in reverse
    → proxy.ts keeps passing for up to ~1h (JWT still says 'admin')
    → Navbar.tsx: DB query returns role='user', so isAdmin=false immediately
    → requireAdmin() / requireAdminAndGetUserId(): DB fallback in resolveAdminContext() returns
      role!='admin' → redirect /dashboard (safe — server-side double-check catches the demotion)
    → forcing immediate logout of the demoted user is the only way to revoke proxy access
```

### Auth session revocation
```
An admin cannot directly invalidate a user's Supabase session tokens.

What CAN be done:
  1. supabase.auth.admin.deleteUser(userId)
       → deletes the auth user entirely
       → existing signed-in sessions: next getUser() call returns an error
       → proxy.ts: authError → stale cookie cleanup + redirect /login

  2. supabase.auth.admin.signOut(userId, 'others')
       → signs out all other sessions (available via service role)
       → user's active session in current browser is cleared on next cookie check

  3. Manually rotating the JWT secret (breaks ALL user sessions — nuclear option)

In practice for this app:
  → Deleted users hit the proxy authError branch → cookies cleared → /login
  → Banned/suspended users: set User.role to a non-admin value; full revocation
    requires deletion or the admin signOut API
```

---

## Subscription / Payment Flows

### Free → Premium (new subscription)
```
/premium page (server)
  → refreshSession() → readTierFromAccessToken() → tier='free'
  → renders PricingCards with currentTier='free'

User clicks "Upgrade to Premium"
  → PricingCards → POST /api/subscription/checkout { tier: 'premium' }
  → rate limit check
  → getAuthenticatedUserId()
  → Subscription table check (must be free)
  → User table: look up or create Stripe customer (stripe_customer_id persisted)
  → stripe.checkout.sessions.create({ ui_mode: 'embedded_page', metadata: { userId, tier:'premium' } })
  → returns { clientSecret }
  → client renders <EmbeddedCheckout> with clientSecret

User completes payment
  → Stripe fires checkout.session.completed webhook
  → POST /api/webhooks/stripe
    → stripe.webhooks.constructEvent() signature verification
    → stripe.subscriptions.retrieve() → get period_end
    → User.stripe_customer_id updated
    → Subscription upserted: { tier:'premium', status:'active', current_period_end }
  → next navigation → proxy getUser() → token expired/refreshed
  → custom_access_token_hook runs → subscription_tier='premium' in new JWT
  → user sees premium features
```

### Premium → Premium Plus (upgrade)
```
/premium page
  → refreshSession() → tier='premium' → shows upgrade CTA

User clicks "Upgrade to Premium+"
  → GET /api/subscription/upgrade-preview
    → reads existing Subscription (tier='premium', stripe_subscription_id)
    → calculates proration: (newPrice - oldPrice) × (remainingDays / periodDays)
    → returns { needsConfirmation: true, amount, currency }
  → client shows confirmation dialog with proration amount

User confirms
  → POST /api/subscription/checkout { tier: 'premium_plus' }
    → rate limit check
    → getAuthenticatedUserId()
    → Subscription check: tier='premium' → enters upgrade branch
    → stripe.subscriptions.update(stripeSubId, { items:[{price:plusPriceId}], proration_behavior:'create_prorations' })
    → DB: Subscription.tier updated to 'premium_plus'     ← immediate dual-write
    → Stripe fires customer.subscription.updated webhook  ← also updates DB.tier (idempotent)
    → returns { upgraded: true }
  → client redirects to /premium/success
  → next navigation → JWT refresh → subscription_tier='premium_plus'
```

### Free → Premium Plus (direct, no existing sub)
```
User clicks "Upgrade to Premium+" from free tier
  → GET /api/subscription/upgrade-preview
    → no existing premium sub → returns { needsConfirmation: false }
  → client goes straight to checkout (no confirmation dialog)
  → POST /api/subscription/checkout { tier: 'premium_plus' }
    → no existing sub → falls through to embedded checkout path
    → stripe.checkout.sessions.create({ metadata: { userId, tier:'premium_plus' } })
    → returns { clientSecret }
  → user pays → checkout.session.completed webhook
    → Subscription upserted with tier='premium_plus'
```

### Subscription Renewal (automatic)
```
Stripe billing date arrives
  → Stripe charges card on file
  → Stripe fires invoice.paid webhook
    → POST /api/webhooks/stripe
    → retrieves subscription → gets new current_period_end
    → Subscription updated: { status:'active', current_period_end: <new date> }
  → no tier change (tier stays as-is)
```

### Payment Failure
```
Stripe fails to charge card
  → Stripe fires invoice.payment_failed webhook
    → Subscription updated: { status:'past_due' }
  → user still has access (Stripe dunning handles retries + final cancellation)
  → if Stripe gives up → customer.subscription.deleted → tier downgraded to free
```

### Cancel Subscription (immediate, test only)
```
Profile page → Cancel button
  → POST /api/subscription/cancel
    → rate limit check
    → getAuthenticatedUserId()
    → reads Subscription (stripe_subscription_id)
    → stripe.subscriptions.cancel(stripeSubId)
    → DB: Subscription { tier:'free', status:'cancelled', stripe_subscription_id:null }
    → supabase.auth.refreshSession()         ← updates cookie on the HTTP response
    → returns { success: true }
  → Stripe also fires customer.subscription.deleted (webhook sets same state — idempotent)
  → client calls router.refresh() after success response
    → Next.js re-runs the Server Components → navbar re-reads the now-free JWT
    → user sees free features without a full page reload
```

### Billing Portal (production cancel/manage)
```
Profile page → Manage Billing button
  → POST /api/subscription/portal
    → rate limit check
    → getAuthenticatedUserId()
    → reads User.stripe_customer_id
    → stripe.billingPortal.sessions.create({ customer, return_url:'/profile' })
    → returns { url }
  → client redirects to Stripe-hosted portal
  → user can: cancel at period end, change payment method, view invoices, change plan
  → any plan change → Stripe fires customer.subscription.updated webhook
    → DB: Subscription { tier: <derived from new price ID>, status, current_period_end }
  → any cancellation → Stripe fires customer.subscription.deleted at period end
    → DB: Subscription { tier:'free', status:'cancelled' }
  → user returns to /profile via return_url
  → next navigation → JWT refresh → claims reflect new state
```

### Stripe Webhook — `customer.subscription.updated`
```
Fires when: renewal, plan change via portal, admin change, proration confirmed

  → POST /api/webhooks/stripe
    → stripe.webhooks.constructEvent() — signature verified
    → reads subscription.items.data[0].price.id
    → maps price ID to tier:
        STRIPE_PREMIUM_PRICE_ID      → 'premium'
        STRIPE_PREMIUM_PLUS_PRICE_ID → 'premium_plus'
        anything else                → existing tier unchanged
    → Subscription update: { tier, status, current_period_end }
  → next JWT refresh picks up new tier claim
```

---

## GleamVision (Premium AI Feature)

### AI card identification
```
/cards page → AI Identify button
  → POST /api/gleamvision/identify
    → proxy.ts runs first:
        checks user JWT → 401 if not authenticated
        reads subscription_tier claim → 403 if 'free'
    → route handler: re-checks tier (defense in depth)
    → rate limit check (AI-specific limiter)
    → AI availability check
    → AI call → card identification result
    → returns result + updates AiUsage table (increments monthly count)
  → client renders identified card data
```

---

## Verification Checklist

After implementing the audit fixes, verify each flow manually or via the Stripe CLI:

| Flow | Verify |
|------|--------|
| Login (no MFA) | User lands on /dashboard with correct tier in navbar |
| Login (MFA) | AAL1 user bounced to /mfa-challenge from every other route |
| Admin gate | Non-admin JWT with null claims → redirected to /dashboard (not passed through) |
| Admin page | Only 1 `getUser()` network call per page load (check server logs) |
| Free → Premium | After webhook fires, user sees premium badge on next navigation |
| Premium → Premium+ | DB tier='premium_plus' immediately; webhook write is idempotent |
| Portal plan change | `customer.subscription.updated` correctly writes updated tier to DB |
| Cancel | Navbar reflects free tier immediately (no page reload needed) |
| GleamVision | Free user → 403 from proxy before route handler runs |
| Navbar | No `getSession()` call in Navbar server component (grep confirms) |
| JWT-first tier | `/api/subscription` returns tier from JWT claim, not DB-only |
