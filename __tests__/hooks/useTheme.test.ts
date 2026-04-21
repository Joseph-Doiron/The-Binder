// =============================================================================
// TESTS — hooks/useTheme.ts
// =============================================================================
// Verifies the useTheme hook:
//   - Initialises theme from localStorage when a valid value is stored
//   - Falls back to system preference (prefers-color-scheme) when no value is stored
//   - Ignores invalid localStorage values and falls back to system preference
//   - Adds / removes the `dark` class on <html> to match the resolved theme
//   - toggleTheme() flips the theme, updates localStorage, and updates classList
//
// localStorage and window.matchMedia are stubbed — no real browser APIs are called.
// =============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTheme } from '@/hooks/useTheme';

// AI-assisted: stubs window.matchMedia so tests can control the system colour-scheme
function mockMatchMedia(matches: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('useTheme()', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    mockMatchMedia(false);
  });

  it('defaults to light when no stored preference and system prefers light', async () => {
    const { result } = renderHook(() => useTheme());
    await act(async () => {});
    expect(result.current.theme).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('initialises to dark when system prefers dark and no stored preference', async () => {
    mockMatchMedia(true);
    const { result } = renderHook(() => useTheme());
    await act(async () => {});
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('initialises to dark when localStorage has "dark"', async () => {
    localStorage.setItem('theme', 'dark');
    const { result } = renderHook(() => useTheme());
    await act(async () => {});
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('initialises to light when localStorage has "light" even if system prefers dark', async () => {
    mockMatchMedia(true);
    localStorage.setItem('theme', 'light');
    const { result } = renderHook(() => useTheme());
    await act(async () => {});
    expect(result.current.theme).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('ignores invalid localStorage values and falls back to system preference', async () => {
    localStorage.setItem('theme', 'invalid-value');
    mockMatchMedia(true);
    const { result } = renderHook(() => useTheme());
    await act(async () => {});
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('toggleTheme() switches from light to dark, updates classList and localStorage', async () => {
    const { result } = renderHook(() => useTheme());
    await act(async () => {});
    act(() => {
      result.current.toggleTheme();
    });
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it('toggleTheme() switches from dark to light, updates classList and localStorage', async () => {
    localStorage.setItem('theme', 'dark');
    const { result } = renderHook(() => useTheme());
    await act(async () => {});
    act(() => {
      result.current.toggleTheme();
    });
    expect(result.current.theme).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('theme')).toBe('light');
  });
});
