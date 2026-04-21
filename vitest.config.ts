// =============================================================================
// VITEST CONFIGURATION
// =============================================================================
// Vitest is a fast unit testing framework that works great with React and
// Next.js. This file configures the test environment.
//
// Run tests:
//   pnpm test             — run tests in watch mode
//   pnpm test:ui          — open the Vitest UI in your browser
//   pnpm test:coverage    — generate a coverage report
//
// See /docs/testing.md for guidance on writing tests.
// =============================================================================

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';
import { readFileSync } from 'fs';

// Load .env.local into process.env so integration tests can read
// GLEAMVISION_API_URL, GLEAMVISION_API_KEY, etc.
// Only loads variables that are not already set (won't override CI env vars).
try {
  const raw = readFileSync(path.resolve(__dirname, '.env.local'), 'utf-8');
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim();
    if (key && !(key in process.env)) process.env[key] = value;
  }
} catch {
  // .env.local doesn't exist — fine in CI
}

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    css: true,
    include: ['**/*.{test,spec}.{ts,tsx}'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
    },
  },
});
