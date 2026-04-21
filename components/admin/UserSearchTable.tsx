'use client';

// =============================================================================
// ADMIN USER SEARCH TABLE — components/admin/UserSearchTable.tsx
// =============================================================================
// Client Component: searchable, filterable, paginated user management table.
// Search and role filter are reflected in the URL so the server fetches only
// the relevant page of users from the database.
// =============================================================================

import { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { UserRole, SubscriptionTier } from '@/types';

export interface AdminUserRow {
  user_id: number;
  username: string;
  email: string;
  role: UserRole;
  created_at: string;
  tier: SubscriptionTier;
}

interface UserSearchTableProps {
  initialUsers: AdminUserRow[];
  currentUserId: number;
  totalCount: number;
  page: number;
  pageSize: number;
  search: string;
  roleFilter: 'all' | UserRole;
}

const TIER_LABELS: Record<SubscriptionTier, string> = {
  free: 'Free',
  premium: 'Premium',
  premium_plus: 'Premium+',
};

const TIER_BADGE: Record<SubscriptionTier, string> = {
  free: 'bg-muted text-muted-foreground',
  premium: 'bg-primary/10 text-primary',
  premium_plus: 'bg-amber-100 text-amber-800',
};

export function UserSearchTable({
  initialUsers,
  currentUserId,
  totalCount,
  page,
  pageSize,
  search: initialSearch,
  roleFilter: initialRoleFilter,
}: UserSearchTableProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [users, setUsers] = useState<AdminUserRow[]>(initialUsers);
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const totalPages = Math.ceil(totalCount / pageSize);

  // Sync users when the server re-renders with a new page/filter
  useEffect(() => {
    setUsers(initialUsers);
  }, [initialUsers]);

  function navigate(updates: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      // Remove param if it equals the default value to keep URLs clean
      if (value === '' || value === 'all' || (key === 'page' && value === '1')) {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    }
    router.push(`?${params.toString()}`);
  }

  function handleSearchChange(value: string) {
    setSearchInput(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      navigate({ search: value, page: '1' });
    }, 300);
  }

  function handleRoleChange(value: 'all' | UserRole) {
    navigate({ role: value, page: '1' });
  }

  async function toggleRole(targetUser: AdminUserRow) {
    const newRole: UserRole = targetUser.role === 'admin' ? 'user' : 'admin';
    setPendingId(targetUser.user_id);
    setError(null);

    try {
      const res = await fetch(`/api/admin/users/${targetUser.user_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      });

      if (!res.ok) {
        const data = (await res.json()) as { message?: string };
        setError(data.message ?? 'Failed to update role.');
        return;
      }

      setUsers((prev) =>
        prev.map((u) => (u.user_id === targetUser.user_id ? { ...u, role: newRole } : u))
      );
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div>
      {/* ── Search + Filter Controls ───────────────────────────────────────── */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
            />
          </svg>
          <input
            type="search"
            placeholder="Search by username or email…"
            value={searchInput}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-4 text-sm text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="role-filter" className="text-sm text-muted-foreground">
            Role:
          </label>
          <select
            id="role-filter"
            value={initialRoleFilter}
            onChange={(e) => handleRoleChange(e.target.value as 'all' | UserRole)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="all">All</option>
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* ── Users Table ────────────────────────────────────────────────────── */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="pb-3 font-medium text-muted-foreground">Username</th>
              <th className="pb-3 font-medium text-muted-foreground">Email</th>
              <th className="pb-3 font-medium text-muted-foreground">Role</th>
              <th className="pb-3 font-medium text-muted-foreground">Plan</th>
              <th className="pb-3 font-medium text-muted-foreground">Joined</th>
              <th className="pb-3 font-medium text-muted-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                  No users match your search.
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const isSelf = u.user_id === currentUserId;
                const isPending = pendingId === u.user_id;
                const joined = new Date(u.created_at).toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                });

                return (
                  <tr key={u.user_id} className="border-b border-border last:border-0">
                    <td className="py-3 font-medium text-foreground">{u.username}</td>
                    <td className="py-3 text-muted-foreground">{u.email}</td>
                    <td className="py-3">
                      {u.role === 'admin' ? (
                        <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary ring-1 ring-primary/20">
                          Admin
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
                          User
                        </span>
                      )}
                    </td>
                    <td className="py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${TIER_BADGE[u.tier]}`}
                      >
                        {TIER_LABELS[u.tier]}
                      </span>
                    </td>
                    <td className="py-3 text-muted-foreground">{joined}</td>
                    <td className="py-3">
                      {isSelf ? (
                        <span className="text-xs text-muted-foreground">(you)</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void toggleRole(u)}
                          disabled={isPending}
                          className={
                            u.role === 'admin'
                              ? 'rounded-lg border border-red-300 px-3 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50'
                              : 'rounded-lg border border-primary/30 px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/10 disabled:opacity-50'
                          }
                        >
                          {isPending
                            ? 'Saving…'
                            : u.role === 'admin'
                              ? 'Remove Admin'
                              : 'Make Admin'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── Footer: count + pagination ──────────────────────────────────────── */}
      <div className="mt-4 flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          {totalCount === 0
            ? 'No users found'
            : `Showing ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, totalCount)} of ${totalCount} users`}
        </p>

        {totalPages > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => navigate({ page: String(page - 1) })}
              disabled={page <= 1}
              className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-40"
            >
              Previous
            </button>

            <span className="px-3 text-xs text-muted-foreground">
              {page} / {totalPages}
            </span>

            <button
              type="button"
              onClick={() => navigate({ page: String(page + 1) })}
              disabled={page >= totalPages}
              className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
