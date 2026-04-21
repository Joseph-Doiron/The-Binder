// =============================================================================
// TESTS — lib/utils.ts
// =============================================================================
// NEW — added in consolidation sweep
//
// Verifies the cn() utility that merges class names, resolving Tailwind
// conflicts via clsx + tailwind-merge (last class wins).
// =============================================================================

import { describe, it, expect } from 'vitest';
import { cn } from '@/lib/utils';

// NEW — added in consolidation sweep
describe('cn()', () => {
  it('returns an empty string when called with no arguments', () => {
    expect(cn()).toBe('');
  });

  it('passes through a single class string unchanged', () => {
    expect(cn('px-4 py-2')).toBe('px-4 py-2');
  });

  it('merges multiple class strings', () => {
    const result = cn('px-4', 'py-2', 'text-sm');
    expect(result).toContain('px-4');
    expect(result).toContain('py-2');
    expect(result).toContain('text-sm');
  });

  it('resolves conflicting Tailwind classes — last wins', () => {
    // tailwind-merge should resolve px-4 vs px-8 → px-8 (last wins)
    expect(cn('px-4', 'px-8')).toBe('px-8');
  });

  it('filters out falsy values (false, null, undefined)', () => {
    const result = cn('px-4', false && 'hidden', null, undefined, 'py-2');
    expect(result).toBe('px-4 py-2');
    expect(result).not.toContain('hidden');
  });

  it('supports conditional class application via boolean expressions', () => {
    const isActive = true;
    const result = cn('base', isActive && 'bg-primary');
    expect(result).toContain('bg-primary');
  });
});
