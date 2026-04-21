// =============================================================================
// VITEST SETUP
// =============================================================================
// This file runs before every test suite and sets up the testing environment.
// It imports jest-dom matchers which add custom assertions like:
//   - toBeInTheDocument()
//   - toHaveTextContent()
//   - toBeVisible()
//   - toBeDisabled()
//   and many more.
//
// See: https://github.com/testing-library/jest-dom
// =============================================================================

import '@testing-library/jest-dom';

// In production Next.js, redirect() throws a special error that the framework
// catches and converts to an HTTP redirect. In tests, the mock redirect also
// throws (so server actions stop executing), but there is no Next.js router to
// swallow those throws. Suppress them here so they don't fail the test run.
function isNextRedirectError(err: unknown): boolean {
  return err instanceof Error && (err as { digest?: string }).digest === 'NEXT_REDIRECT';
}
process.on('uncaughtException', (err) => {
  if (!isNextRedirectError(err)) throw err;
});
process.on('unhandledRejection', (reason) => {
  if (!isNextRedirectError(reason)) throw reason as Error;
});

// AI-assisted: localStorage mock for SDKs that use browser storage (e.g. @tcgdex/sdk via @cachex/web-storage)
// jsdom's localStorage is not always exposed to globalThis in all vitest environments.
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => {
      store[key] = String(value);
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
    get length() {
      return Object.keys(store).length;
    },
    key: (index: number) => Object.keys(store)[index] ?? null,
  };
})();

Object.defineProperty(globalThis, 'localStorage', {
  value: localStorageMock,
  writable: true,
});
