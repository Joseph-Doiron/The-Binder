---
mode: 'ask'
description: 'Verify changes against project conventions and full checklist'
---

Review the currently open file (or the files discussed in this conversation) against the full project convention checklist below. For each item, clearly mark it as ✅ Pass, ❌ Fail, or ⚠️ Warning (needs attention but not a hard failure). Group results by category.

Do not generate or rewrite code unless a specific failure is found — this is an audit, not a refactor.

---

## TypeScript

- [ ] No `any` types used — `unknown` with narrowing, or a proper type, is used instead
- [ ] All shared domain types (`Card`, `Collection`, `UserProfile`, `SubscriptionTier`, `ApiResponse<T>`, `ApiError`) are imported from `@/types` — not redefined inline
- [ ] No unsafe type assertions (`as SomeType`) without an explanatory comment
- [ ] Path alias `@/*` used for all project imports — no relative `../../` chains

## React & Next.js

- [ ] `'use client'` is only present where strictly necessary (event handlers, hooks, browser APIs)
- [ ] `'use client'` is NOT present on any `layout.tsx` file
- [ ] Server Components are used by default; `'use client'` is pushed to leaf components
- [ ] Every page exports a `metadata` object with `title` and `description`
- [ ] `next/image` is used for all images — no native `<img>` tags
- [ ] `next/font` is used for fonts — no `<link>` or CSS `@import` for fonts

## Styling

- [ ] No inline `style={{}}` props — Tailwind classes only
- [ ] Semantic colour tokens used (`bg-background`, `text-foreground`, etc.) — no raw colour values like `bg-zinc-900`
- [ ] `cn()` from `@/lib/utils` used for conditional class names — no string concatenation

## API Routes

- [ ] Returns `ApiResponse<T>` on success and `ApiError` on failure (from `@/types`)
- [ ] Logic wrapped in `try/catch` with a structured error response
- [ ] No direct database calls from Client Components
- [ ] No secrets or service role keys exposed in responses

## Supabase & Auth

- [ ] `getUser()` used server-side — NOT `getSession()`
- [ ] Server Supabase client never imported into a `'use client'` component
- [ ] `SUPABASE_SERVICE_ROLE_KEY` only used in secure server contexts
- [ ] RLS is relied upon for data access control — service role key not used to bypass it

## Accessibility (WCAG 2.1 AA)

- [ ] Semantic HTML used — no `onClick` on `<div>` or `<span>`
- [ ] Every `<img>` / `<Image>` has a meaningful `alt` (or `alt=""` for decorative)
- [ ] Every form input has an associated label (`htmlFor`, wrapping, or `aria-label`)
- [ ] Error messages connected to inputs with `aria-describedby` and `aria-invalid`
- [ ] Interactive elements have accessible names (`aria-label` where text label is absent)

## Security

- [ ] No hardcoded secrets, API keys, or tokens
- [ ] `NEXT_PUBLIC_` prefix not used on server-only secrets
- [ ] User input validated or sanitised before use
- [ ] No SQL injection vectors (parameterised queries used)

## Testing

- [ ] New logic in `lib/` or `hooks/` has a corresponding test in `__tests__/`
- [ ] New API routes have a corresponding test in `__tests__/app/api/`
- [ ] Tests use `screen` queries and `userEvent` — not `fireEvent` or class selectors
- [ ] No real network calls in tests — Supabase mocked with `vi.fn()`

---

After the checklist, provide a **summary** of any failures or warnings with the specific file and line number, and a one-line suggestion for each.
