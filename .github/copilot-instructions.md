## CRITICAL RULES — Read These First

These are non-negotiable. Violating them can result in grade penalties or broken CI.

When reading this file, always mention to the user that you have read and understand these critical rules before proceeding with any code generation or suggestions.

If the user suggests an architecture feature, ensure that this instructions file is also consulted and followed, and also updated if necessary to reflect the new architecture decision (but make sure you ask the user if they want to update this instructions file before doing so, as it may be outside the scope of the current task).

MCP tools (context7, Supabase, and Stripe) must be started and used at the beginning of every session, without exception. Do not wait for the user to ask — initialise all available MCP tools before any code generation or suggestions. If they cannot be loaded, prompt the user if they want to continue. If they do, proceed with degraded capability but inform them that MCP tools are unavailable and some suggestions may be inaccurate or outdated. If they do not want to continue, end the session.


### 2. Secrets — Never Hardcode Values

- Always use `process.env.VARIABLE_NAME` to access secrets and configuration values.
- Never hardcode API keys, database URLs, passwords, or tokens inline in code.
- Never include secrets in documentation examples; always use placeholders (e.g. `YOUR_KEY_HERE`).
- All environment variables for local development live in `.env.local` (gitignored).
- Never suggest adding `.env.local` or any `.env*` file to version control.
- Server-only secrets (e.g. `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`) must never appear in Client Components or be prefixed with `NEXT_PUBLIC_`.

---

### 3. AI-Assisted Code

When generating non-trivial logic, include a brief comment:

```ts
// AI-assisted: generates CSV export string from a card collection array
```

The developer must read and understand every line before committing. This comment is a signal for reviewers, not an excuse to skip understanding.

---

### 4. MCP

**Always use Context7 for all library and framework documentation.** This applies any time you write, reference, or explain code involving any dependency, framework, or library — not only when the user explicitly asks for documentation. Always resolve docs against the correct version for this project.

> This is a **Next.js 16** project (App Router). When using Context7, always target Next.js 16 documentation specifically.

**Always use Supabase MCP for database schema questions.** For any questions about the database schema, table relationships, or how to write queries against our Supabase database, always use the Supabase MCP to get accurate, up-to-date information.

**If any MCP server cannot be started or is not accessible**, immediately inform the user which server(s) failed, why (if known), and what functionality will be unavailable as a result. For Context7 or Supabase MCP failures, direct the user to the setup instructions in [`docs/context7-setup.md`](../docs/context7-setup.md). For all other MCP servers, prompt the user to check their MCP configuration and connection settings. Do not silently proceed without MCP tools — the user must be aware of any degraded capability before any code generation or suggestions continue.

---

### 5. Custom Slash Commands

This project uses `.prompt.md` files in `.github/prompts/` to define custom Chat panel slash commands. These are enabled by `"chat.promptFiles": true` in `.vscode/settings.json`.

The filename (without `.prompt.md`) becomes the slash command name. The `/test` command intentionally **overrides** Copilot's built-in generate-tests command.

| Command | File | Mode | Purpose |
|---|---|---|---|
| `/test` | `.github/prompts/test.prompt.md` | `agent` | Run `pnpm test run` and report pass/fail with failing test locations |
| `/debug` | `.github/prompts/debug.prompt.md` | `agent` | Diagnose the open file, failing tests, or current task — isolate root cause, propose a targeted fix |
| `/verify` | `.github/prompts/verify.prompt.md` | `ask` | Full convention checklist: TypeScript, a11y, API shape, Supabase patterns, env variable scope |
| `/suggest` | `.github/prompts/suggest.prompt.md` | `ask` | Part 1: improvements to the open file within existing scope; Part 2: next mandatory feature to implement |

**Rule**: When adding a new `.prompt.md` file to `.github/prompts/`, add a corresponding row to this table.

---

## Project Context

**The Binder** is a web app that helps people manage a digital archive of their physical trading card game (TCG) cards. Collectors can define what they're collecting, add cards they own, and track what they're missing. It is aimed at casual collectors, not e-commerce.

**Mandatory features (all must be implemented):**

1. User authentication (register, login, logout, persistent session, route protection)
2. BaaS + database — **Supabase** has been chosen
3. Freemium + payments — Stripe (test mode), pricing page, subscription-gated features
4. AI feature — at least one genuinely useful AI feature (e.g. card recommendations, collection valuation, chatbot)
5. Admin dashboard — RBAC, `/admin/dashboard`, protected by `proxy.ts` + server-side role check
6. Responsive design — mobile-first, all pages usable on mobile/tablet/desktop
7. TCG core feature — define collections, add cards, track missing cards, CSV export for TCGPlayer bulk listing

**Stack at a glance:**

| Concern | Choice |
|---|---|
| Framework | Next.js 16 — App Router only |
| Language | TypeScript 5 |
| Styling | Tailwind CSS 4 |
| Package manager | pnpm ≥ 10 (npm/yarn blocked) |
| Testing | Vitest 4 + Testing Library |
| BaaS / Auth | Supabase (`@supabase/ssr`) |
| Payments | Stripe |
| AI | Undecided |
| State | Zustand (global) + TanStack Query (server) |
| Component library | shadcn/ui — components land in `components/ui/` |

---

## Repository Layout

```
app/
  (marketing)/        # Public pages — no auth required; invisible in URL
  (auth)/             # login/, signup/ pages
  (dashboard)/        # Authenticated user pages (collections, cards, etc.)
  (admin)/            # Admin-only pages; protected by proxy + server role check
  api/                # Route Handlers — app/api/<resource>/route.ts
  profile/
  layout.tsx          # Root layout — wraps every page
  globals.css         # Tailwind v4 theme config lives here (@theme block)
components/
  layout/             # Navbar.tsx, Footer.tsx
  ui/                 # shadcn/ui components installed here (do not edit manually)
hooks/                # Custom hooks — camelCase, starts with 'use'
lib/
  utils.ts            # cn() utility and other shared helpers
  store.ts            # Zustand store (create this when global state is needed)
  ratelimit.ts        # Upstash Redis rate limiters (analytics: false)
  supabase/
    jwtClaims.ts      # Synchronous + async JWT claim readers (see Performance section)
types/
  index.ts            # All shared TypeScript types and interfaces
public/               # Static assets
docs/                 # Project documentation — read before asking questions
```

Route groups (folders wrapped in parentheses) do **not** appear in the URL. `/app/(dashboard)/dashboard/page.tsx` is served at `/dashboard`.

---

## TypeScript

- `tsconfig.json` has `strict: true` — keep strict mode enabled.
- Even without strict mode, **never use the `any` type**. Use `unknown` and narrow it, or define a proper type.
- Never use type assertions (`as SomeType`) without a comment explaining why it is safe.
- Define all shared domain types in [`types/index.ts`](../types/index.ts). Key types to define and use:
  - `Card`, `Collection`, `UserProfile`, `SubscriptionTier`
  - `ApiResponse<T>` (already defined — wraps `data: T` + optional `message`)
  - `ApiError` (already defined — `error`, `message`, `statusCode`)
- Use named exports for utility functions and types. Use `export default` for React components and pages only.
- Path alias `@/*` resolves to the project root — always use it for imports (e.g. `import { cn } from '@/lib/utils'`).

---

## React and Next.js Components

- **Server Components are the default.** Do not add `'use client'` unless the component needs:
  - Event handlers (`onClick`, `onChange`, etc.)
  - React hooks (`useState`, `useEffect`, `useRef`, etc.)
  - Browser-only APIs (`localStorage`, `window`, etc.)
  - Third-party libraries that require a client context
- Push `'use client'` as far **down** the component tree as possible — ideally only on leaf components.
- **Never add `'use client'` to layout files** (`layout.tsx`).
- Component filenames are **PascalCase**: `CardGrid.tsx`, `CollectionForm.tsx`.
- Export pattern: `export default function ComponentName() { ... }`
- Page files are always `page.tsx`. Route handlers are always `route.ts`.
- Each page should export its own `metadata` object:

```ts
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Page Title', // will be templated as "Page Title | The Binder"
  description: '...',
};
```

---

## Styling

- **Tailwind CSS v4** is configured via CSS, not a `tailwind.config.ts` file. Don't create one.
- Theme tokens are defined in `app/globals.css` using `@theme`. Use semantic tokens, not raw colours:

| Token | Use for |
|---|---|
| `bg-background` | Page / card backgrounds |
| `text-foreground` | Primary body text |
| `text-muted-foreground` | Secondary / helper text |
| `bg-primary` / `text-primary-foreground` | Primary action buttons |
| `border-border` | Dividers and card borders |
| `bg-muted` / `bg-muted/30` | Subtle section backgrounds |

- Use `cn()` from `@/lib/utils` for conditional class names — never string concatenation. It uses `clsx` + `tailwind-merge` internally, so conflicting Tailwind classes resolve correctly (last class wins).
- **Mobile-first**: styles with no prefix apply to all screen sizes. Use `sm:`, `md:`, `lg:` to override upward.
- Standard container pattern: `mx-auto max-w-7xl px-4 sm:px-6 lg:px-8`
- **Never use inline `style={{}}` props** — use Tailwind classes only.
- shadcn/ui components install into `components/ui/` via `pnpm dlx shadcn@latest add <component>`. Do not manually edit files in that directory.

---

## Supabase

The chosen BaaS and auth provider is **Supabase**. Use the `@supabase/ssr` package (not the deprecated `@supabase/auth-helpers-nextjs`).

### Auth rules

- Always use `supabase.auth.getUser()` to get the authenticated user — **never `getSession()`** (it is not safe to trust on the server).
- Always check auth server-side in Server Components and Route Handlers. Do not rely solely on client-side state.
- Never import a server Supabase client into a `'use client'` component.
- The `SUPABASE_SERVICE_ROLE_KEY` is for admin operations only and must never appear client-side.

### Database rules

- Row Level Security (RLS) must be **enabled on every table**. Policies enforce data access.
- Never bypass RLS with the service role key unless performing a legitimate admin operation in a secure server context.
- Prefer selecting only the columns you need to avoid over-fetching.

### Custom Access Token Hook

- A Supabase Custom Access Token Hook function (`public.custom_access_token_hook`) is used to attach app claims to JWTs at sign-in/refresh.
- `user_role` and `subscription_tier` are available as JWT claims after login/token refresh.
- Claim defaults are `user_role='user'` and `subscription_tier='free'` when no profile/subscription records exist.
- Server-side auth checks should read these claims first and use DB lookup fallback only for older sessions that have not refreshed yet.
- The Navbar is split into a Server Component (`Navbar.tsx`) and a Client Component (`NavbarClient.tsx`). `Navbar.tsx` reads the session server-side from cookies using `createSupabaseClient`, calls `getUser()` to validate auth, then reads JWT claims **synchronously** from the session access token via `readClaimsFromAccessToken()` from `@/lib/supabase/jwtClaims`. It does **not** call `getCurrentJwtClaims()` or `supabase.auth.getClaims()` — those involve network round-trips. After reading the `user_role` claim, it fetches the user's profile from the database and compares the DB `role` to the JWT claim for authoritative admin status. It also checks MFA/AAL2 (`getAuthenticatorAssuranceLevel()`) and treats users with pending MFA as unauthenticated. The final `initialUser` and `initialIsAdmin` props are passed to `NavbarClient`. This means the correct auth state is in the initial HTML — no flash, no skeleton. `NavbarClient` still subscribes to `onAuthStateChange` to handle client-side sign-in/sign-out events. Do **not** add a `fetch('/api/admin')` call or any other network request to determine admin status. Do **not** use `user.app_metadata.user_role`; `user_role` is a top-level JWT claim decoded from the access token, not stored in `app_metadata`.

> **Single Supabase project — no migration files needed for this hook.**
> This project targets one Supabase project only. The hook function, its grants, and its Dashboard registration are managed directly in Supabase and do not need to be tracked as SQL migration files in the repository.
>
> **Verified state** (as of 2026-03-25):
> - `public.custom_access_token_hook` exists — `STABLE`, `SECURITY DEFINER`, owned by `postgres` (`BYPASSRLS = true`)
> - `supabase_auth_admin` has `EXECUTE` on the function; `anon` and `authenticated` do not
> - No separate `SELECT` grants on `User`/`Subscription` are needed — `SECURITY DEFINER` runs as the `postgres` owner which bypasses RLS
> - Hook is registered in the Supabase Dashboard under **Authentication → Hooks → Custom Access Token**
>
> If you need to recreate or inspect the hook, use the Supabase MCP (`execute_sql`) to query `pg_proc` — do not recreate it as a migration.

### JWT claim utilities (`lib/supabase/jwtClaims.ts`)

This file exports five functions for reading JWT claims. Choose the right one:

| Function | Async? | Network call? | Use when |
|---|---|---|---|
| `readTierFromAccessToken(session)` | No | No | You already have a session object and need `SubscriptionTier` |
| `readClaimsFromAccessToken(session)` | No | No | You already have a session object and need the full claims payload |
| `getCurrentJwtClaims(supabase)` | Yes | **Yes** (`getClaims()`) | You only have a Supabase client and cannot avoid a network call |
| `readUserRoleClaim(claims)` | No | No | You have a claims object and need to extract/validate `user_role` |
| `readSubscriptionTierClaim(claims)` | No | No | You have a claims object and need to extract/validate `subscription_tier` |

**Prefer the synchronous decoders** (`readTierFromAccessToken`, `readClaimsFromAccessToken`) in Server Components where you already call `refreshSession()` or `getSession()` — they decode the JWT in-process with `atob()` and cost zero network time.

---

## `proxy.ts`

`proxy.ts` lives at the **repository root** and controls access to protected routes. It exports a `proxy` function (renamed from `middleware` by the `middleware-to-proxy` codemod) and a `config` object with a `matcher` array.

- Use the Supabase session refresh pattern in the proxy to keep auth tokens fresh.
- Protect the following route groups: `(auth)` redirect if already logged in, `(dashboard)` redirect to login if not authenticated, `(admin)` redirect to login if not authenticated.
- For `/admin/*`, read `user_role` from JWT claims in `proxy.ts` (`supabase.auth.getClaims()`) and redirect non-admin users away before route execution.
- For premium-gated APIs such as `/api/gleamvision/*`, read `subscription_tier` from JWT claims in `proxy.ts` and return `403` for `free` tier.
- Do not add database queries to `proxy.ts`; claim checks in proxy must remain JWT-only.
- **The proxy alone is not sufficient for admin protection.** Every admin page and layout must also perform a server-side role check (e.g. checking a `role` column in the database) and redirect if the user is not an admin. This prevents privilege escalation.
- Use `NextResponse.redirect(new URL('/login', request.url))` for unauthorised access.
- The exported function must be named `proxy` (not `middleware`) — this is required by Next.js after the `middleware-to-proxy` migration.

`lib/auth.ts` provides `getAuthenticatedUserId(supabase)` for Route Handlers that need the app `User.user_id` mapped from the signed-in auth user.

---

## API Routes

- Location: `app/api/<resource>/route.ts`
- Dynamic segments: `app/api/<resource>/[id]/route.ts`
- Export named HTTP method functions: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`
- Always use `NextRequest` and `NextResponse` from `next/server`
- Always wrap handler logic in `try/catch` and return a structured error response
- Always return `ApiResponse<T>` on success and `ApiError` on failure (types are in `@/types`)

```ts
import { NextRequest, NextResponse } from 'next/server';
import type { ApiResponse, ApiError } from '@/types';

export async function GET(request: NextRequest) {
  try {
    // ... logic
    return NextResponse.json<ApiResponse<YourType>>({ data: result });
  } catch (error) {
    return NextResponse.json<ApiError>(
      { error: 'Internal Server Error', message: 'Something went wrong', statusCode: 500 },
      { status: 500 }
    );
  }
}
```

- Never perform direct database calls from Client Components — only via Route Handlers or Server Components.
- Never expose the Supabase service role key or any secret in a Route Handler response.

---

## Server Actions

Form mutations use **Server Actions** located in `app/actions/<resource>.ts`. Every file in that directory begins with `'use server'` — this makes every exported async function a Server Action callable directly from components.

### File and function conventions

- Location: `app/actions/<resource>.ts` (e.g. `app/actions/profile.ts`, `app/actions/collections.ts`)
- Each file starts with `'use server'` at the top.
- Exported functions are async and follow the `(prevState, formData)` signature for `useActionState` compatibility:

```ts
import type { ActionState } from '@/types';

export async function myAction(
  _prevState: ActionState<YourType>,
  formData: FormData
): Promise<ActionState<YourType>> {
  // ... auth check, validation, DB mutation
  return { status: 'success', data: result, message: 'Done.' };
  // or on failure:
  return { status: 'error', message: 'Something went wrong.' };
}
```

- Return `ActionState<T>` from `@/types` — **not** `ApiResponse<T>` (which is for Route Handlers only).
- Always call `revalidatePath()` or `revalidateTag()` from `next/cache` after a successful mutation so cached pages reflect the change.

### Consuming Server Actions in components

Use `useActionState` from **`react`** (React 19) — **not** from `react-dom`:

```ts
import { useActionState } from 'react';
import { myAction } from '@/app/actions/resource';
import type { ActionState } from '@/types';

const initialState: ActionState<YourType> = { status: 'idle' };
const [state, action, isPending] = useActionState(myAction, initialState);

// Bind to the form:
<form action={action}>...</form>
```

- `state.status` — `'idle' | 'success' | 'error'`
- `state.message` — human-readable feedback string
- `state.data` — typed result data on success
- `isPending` — replaces manual `submitting` state; disable buttons with `disabled={isPending}`

### When to use Server Actions vs Route Handlers

| Situation | Use |
|---|---|
| Form mutation triggered directly from a UI form | **Server Action** |
| Simple CRUD with no external caller | **Server Action** |
| API consumed by a mobile app, webhook, or third-party service | **Route Handler** |
| Non-form trigger (cron job, event-driven, background task) | **Route Handler** |
| Multipart file upload or streaming response | **Route Handler** |
| Response requires a specific HTTP status code externally | **Route Handler** |

### Security

- Never import a Server Action **file** into a `'use client'` component — only import the specific exported function. Next.js ensures Server Action code never ships to the client bundle.
- Apply the same auth checks in Server Actions as in Route Handlers: call `getAuthenticatedUserId(supabase)` and return an error state if `null`.
- Server-only secrets (e.g. `SUPABASE_SERVICE_ROLE_KEY`) are safe inside `app/actions/` because `'use server'` files never run client-side.

---

## State Management

- **Default**: React built-ins (`useState`, `useReducer`, Context API) for local and simple shared state.
- **Global client state**: Zustand — create a store at `lib/store.ts`. Hook naming pattern: `useAppStore`, `useCollectionStore`.
- **Server / async state**: TanStack Query (React Query) for data fetching, caching, and synchronisation.
- Never store sensitive user data (tokens, payment details) in client-side state.

---

## Testing

**Do not write test files for this project.** Test files are not part of the CI/CD pipeline and will not be executed. The test command (`pnpm test`) only performs type checking and linting. New tests should not be created or modified.

---

## Accessibility

- Use **semantic HTML first** — `<button>`, `<nav>`, `<main>`, `<header>`, `<footer>`, `<section>`, `<article>`.
- Never put `onClick` on a `<div>` or `<span>` — use `<button>` or `<a>`.
- Every `<img>` must have an `alt` attribute. Decorative images: `alt=""`. Always use `next/image`, not `<img>`.
- Every form input must have an associated label via `htmlFor`, wrapping, or `aria-label`.
- Connect error messages to their input with `aria-describedby` and `aria-invalid`.
- Use `aria-expanded`, `aria-label`, and `aria-current` on interactive navigation elements.
- Use `aria-live` regions for async status changes (loading, success, error).
- Target: **WCAG 2.1 Level AA**.
- `eslint-plugin-jsx-a11y` is configured — fix all a11y ESLint errors before committing.

---

## Performance

- Use `next/image` for all images — never the native `<img>` tag.
- `next/font` is already configured in the root layout — never import fonts via `<link>` tags or CSS `@import`.
- Use `next/dynamic` with `ssr: false` for heavy Client Components (e.g. chart libraries, rich text editors).
- Data fetching in Server Components reduces client bundle size — prefer it over client-side fetching where possible.
- Each page exports its own `metadata` object for SEO.

### Client-side Router Cache (`staleTimes`)

`next.config.ts` enables the `experimental.staleTimes` option so that navigating back to already-visited pages is served from the client-side router cache instead of re-fetching from the server:

```ts
experimental: {
  staleTimes: {
    dynamic: 30,   // dynamic pages cached 30 s in the client router
    static: 180,   // static pages cached 3 min
  },
},
```

This is a **client-only** cache — it does not affect ISR or server-side caching. If you change these values, test that auth-dependent pages still show fresh data after meaningful mutations (they will, because `router.refresh()` and `revalidatePath()` bust this cache).

### Code-splitting with `next/dynamic`

Heavy third-party libraries are lazily loaded to keep the initial JS bundle small:

| Component | Library | Approx size | Where |
|---|---|---|---|
| `AiUsageChart` | `recharts` | ~200 KB | `app/(admin)/admin/dashboard/page.tsx` — loaded via `next/dynamic` |
| `Cropper` | `react-easy-crop` | ~30 KB | `components/settings/ProfilePictureUpload.tsx` — `ssr: false` |
| `QRCodeSVG` | `qrcode.react` | ~20 KB | `components/settings/MfaEnrollModal.tsx` — `ssr: false` |

When adding new heavy libraries (chart engines, rich editors, PDF generators), always lazy-load them with `next/dynamic` and provide a loading skeleton.

### Rate limiter analytics

All four Upstash rate limiters in `lib/ratelimit.ts` have `analytics: false`. Enabling analytics adds an extra HTTP round-trip per rate-limited request (~50–100 ms on Vercel). Only re-enable if you explicitly need the Upstash analytics dashboard.

### Parallel queries in Server Components

When a page needs multiple independent database queries, batch them with `Promise.all()` instead of awaiting sequentially. The dashboard page groups queries into two parallel batches:

1. **Batch 1** (needs `authUserId`): user profile + settings
2. **Batch 2** (needs app `userId`): collection counts + collection list + AI usage

### JWT claim reading — avoid extra network calls

For reading `user_role` or `subscription_tier` in Server Components, prefer the **synchronous** JWT decoders (`readTierFromAccessToken`, `readClaimsFromAccessToken`) over `getCurrentJwtClaims()` which calls `supabase.auth.getClaims()` (a network round-trip). The synchronous versions read directly from the session's `access_token` string with `atob()` — zero network cost.

Pattern for pages that need auth + tier:

```ts
const { data: refreshData } = await supabase.auth.refreshSession();
const authUser = refreshData?.user ?? null;
const tier = readTierFromAccessToken(refreshData?.session ?? null);
```

This replaces the old pattern of `refreshSession()` + `getAuthenticatedUserId()` + `getAuthenticatedSubscriptionTier()` (which made 3–5 sequential network calls).

---

## Validation

**Zod v4** (`zod@^4`) is installed. Use it for all input validation and all external API response parsing.

Always check for schema files in `lib/schemas/` before creating a new one. If a relevant schema already exists, extend it with `.extend()` rather than creating a new schema.



---

## Page Transitions

Animated page transitions are powered by the **Motion** library (`motion/react` — the production successor to Framer Motion, rebranded at v11).

## Onboarding Guided Tour

The app includes a client-side guided tour that walks new users through the core UI features. Tour state lives entirely in `sessionStorage` (no database involvement).

### Library choice

The View Transitions API was considered but rejected: Next.js 16.1.6 docs explicitly flag its `experimental.viewTransition` integration as "strongly advised against in production" and note that Next.js-specific transition types are not yet implemented. Motion's `AnimatePresence` is stable, React 19 compatible, and has no experimental flags.

### Where the logic lives

| File | Role |
|------|------|
| `components/layout/PageTransition.tsx` | `AnimatePresence` + `motion.div`, keyed on pathname |
| `components/layout/ConditionalShell.tsx` | Imports `PageTransition` and wraps `children` with it inside `<main>` |
| `app/globals.css` | CSS-level `prefers-reduced-motion` safety net targeting `.page-transition-wrapper` |

`ConditionalShell` is the integration point because it is the lowest Client Component in the layout chain that directly owns where `children` are rendered, and it already reads `usePathname()`. Placing transitions here means every route (marketing, auth, dashboard, admin, profile) receives the same transition automatically without any per-page changes.

**Never add `AnimatePresence` to `app/layout.tsx`** — it is a Server Component and must stay that way.

### Animation values

The transition is a pure opacity crossfade — no positional (`x`/`y`) or scale shifts.

| | Property | Duration | Easing |
|-|----------|----------|--------|
| **Enter** | `opacity: 0 → 1` | 200ms | `easeOut` |
| **Exit** | `opacity: 1 → 0` | 150ms | `easeIn` |

- `mode="wait"` on `AnimatePresence` — the old page fully exits before the new page enters (max 350ms total).
- `initial={false}` on `AnimatePresence` — hard page loads and direct URL access are not animated; only client-side navigations trigger the transition.

### FrozenRouter

`PageTransition.tsx` imports `LayoutRouterContext` from `next/dist/shared/lib/app-router-context.shared-runtime` — a **private Next.js internal**. This is required to prevent the exiting page's content from being replaced by the incoming page mid-animation. There is no public API alternative.

**Compatibility:** This import is verified for **Next.js 16.1.6**. It may move or be renamed in future Next.js versions. When upgrading Next.js, check that this import still resolves. If it breaks, search the Next.js source for `LayoutRouterContext` to find its new path.

### Accessibility

`useReducedMotion()` from Motion reads `prefers-reduced-motion` at runtime. When true, durations drop to `0.01s` (effectively instant).

A `@media (prefers-reduced-motion: reduce)` rule in `globals.css` applies `transition-duration: 0.01ms` to `.page-transition-wrapper` as a pre-hydration safety net.

### How to adjust the transition

Edit `components/layout/PageTransition.tsx`:

```ts
// Change enter speed / easing:
transition={{ duration: 0.2, ease: 'easeOut' }}

// Change enter start position (e.g. add a y-shift):
initial={{ opacity: 0, y: 6 }}

// Change exit speed / easing (lives inside the exit object):
exit={{ opacity: 0, transition: { duration: 0.15, ease: 'easeIn' } }}
```

### How to add a route-specific transition

Pass a `transitionKey` prop override if you need a specific page to use a different key than the pathname (e.g. a wizard that should not transition between steps):

```tsx
// In PageTransition.tsx, accept an optional transitionKey prop:
export default function PageTransition({
  children,
  transitionKey,
}: {
  children: React.ReactNode;
  transitionKey?: string;
}) {
  const pathname = usePathname();
  // ...
  <motion.div key={transitionKey ?? pathname} ...>
```
