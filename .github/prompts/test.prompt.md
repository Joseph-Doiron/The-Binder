---
mode: 'agent'
description: 'Run all project tests with pnpm and report results'
---

Run the project test suite using the command `pnpm test run` in the terminal.

After the run completes:
1. Report the total number of tests: passed, failed, and skipped.
2. If any tests failed, list each failing test by name and file path (as a clickable link if possible).
3. For each failure, show the error message and the relevant line number.
4. If all tests passed, confirm with a one-line success summary.

If terminal tools are unavailable, instruct the user to run:
```
pnpm test run
```
and share the output so you can analyse it.

Do not modify any source files or test files as part of this command.
