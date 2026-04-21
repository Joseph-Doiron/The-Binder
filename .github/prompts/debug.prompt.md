---
mode: 'agent'
description: 'Debug the current task, open file, or failing tests'
---

You are debugging. Work through the following steps methodically — do not jump straight to a fix.

## Step 1 — Gather context

Collect all of the following that are available:
- The currently open file in the editor
- Any error messages, stack traces, or failing test output from the terminal
- Any relevant information from the current conversation about what the user is trying to do

## Step 2 — Identify symptoms

State clearly in one or two sentences: what is the observed behaviour, and what was the expected behaviour?

## Step 3 — Isolate the root cause

Trace the problem back to its origin. Consider:
- Type mismatches or incorrect assumptions about data shape
- Missing or incorrect async/await
- Wrong Supabase client used (browser vs server)
- Auth state not available when expected (`getUser()` not `getSession()`)
- Environment variable not defined or used on the wrong side (client vs server)
- React hydration mismatches (`'use client'` missing or in the wrong place)
- RLS policy blocking a query silently

## Step 4 — Propose a targeted fix

Describe the minimal change needed to fix the root cause. Show a code diff or the specific lines to change.

Explicitly state what you are **not** changing and why — avoid scope creep.

## Step 5 — Verify

Suggest how to confirm the fix worked: a specific test to run (`pnpm test run`), a browser action, or a log to check.

---

**Project conventions reminder (do not violate these while fixing):**
- Never use `any` — use `unknown` and narrow it
- Never use `getSession()` server-side — always `getUser()`
- Never hardcode secrets — use `process.env.VARIABLE_NAME`
- Never suggest git commands
