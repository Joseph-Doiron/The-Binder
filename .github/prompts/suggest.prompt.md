---
mode: 'ask'
description: 'Suggest improvements for the open file and next feature steps'
---

Provide a two-part response.

---

## Part 1 — Open File Review

Review the currently open file and suggest improvements within its existing scope. Focus on:

1. **Code quality** — logic that could be simplified, unnecessary complexity, or repeated patterns that could be extracted (only if already needed in 2+ places)
2. **Edge cases** — missing null/undefined checks, unhandled async errors, or loading/empty states not accounted for
3. **Accessibility** — any WCAG 2.1 AA issues not caught by linting (missing `aria-*` attributes, poor focus management, non-semantic elements)
4. **Performance** — unnecessary re-renders, missing `useMemo`/`useCallback` for expensive operations, large client bundles that could be Server Components
5. **Type safety** — uses of `any`, missing return types, or overly broad types

For each suggestion: state the issue, the specific location (line or function name), and the recommended fix. Do **not** over-engineer — only suggest what is clearly needed now.

---

## Part 2 — Next Feature Step

Cross-reference the mandatory feature list in `.github/copilot-instructions.md` and `PROJECT-REQUIREMENTS.md`.

1. List which mandatory features are **already implemented** (based on the codebase context available to you).
2. Identify the **most logical next feature to implement** — considering dependencies (e.g. auth before dashboard, collections before cards).
3. Provide a brief implementation plan for that next feature:
   - Files to create or modify
   - Key decisions to make (e.g. Server vs Client Component, which Supabase table to query)
   - Any blockers or prerequisites that must be resolved first

Keep the plan concise and actionable — 5–10 bullet points maximum.

---

**Constraints:**
- Do not suggest changes outside the scope of the open file in Part 1
- Do not suggest features that are not in the mandatory list unless all mandatory features are done
- Never suggest git commands
