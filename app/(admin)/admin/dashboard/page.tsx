// =============================================================================
// ADMIN DASHBOARD — /admin/dashboard
// =============================================================================
// Server Component: verifies admin role, fetches platform stats and a paginated
// page of users (filtered by search/role), then renders the admin UI.
//
// Auth protection:
//   1. proxy.ts      — redirects unauthenticated users to /login
//   2. requireAdmin() — verifies admin access; redirects non-admins to /dashboard
//
// Uses the service-role client to bypass RLS for cross-user data reads.
// =============================================================================

import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { createClient } from '@supabase/supabase-js';
import { requireAdminAndGetUserId } from '@/lib/admin';
import { UserSearchTable, AdminUserRow } from '@/components/admin/UserSearchTable';
import type { SubscriptionTier } from '@/types';

// AI-assisted: lazy-load the recharts-based chart component (~200KB) so it's
// code-split into a separate chunk and only downloaded when the admin page loads.
const AiUsageChart = dynamic(
  () => import('@/components/admin/AiUsageChart').then((mod) => mod.AiUsageChart),
  {
    loading: () => (
      <div className="flex h-56 items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading chart…</p>
      </div>
    ),
  }
);

export const metadata: Metadata = {
  title: 'Admin Dashboard',
  description: 'Admin-only dashboard for managing the application.',
};

const PAGE_SIZE = 25;

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; search?: string; role?: string }>;
}) {
  // ── Auth: redirect if not admin ────────────────────────────────────────────
  // AI-assisted: requireAdminAndGetUserId() replaces requireAdmin() + getCurrentUserDatabaseId().
  // Both previously called resolveAdminContext() separately (two auth network calls);
  // now only one call is made and user_id is returned directly.
  const currentUserId = await requireAdminAndGetUserId();

  // ── Parse search params ────────────────────────────────────────────────────
  const { page: pageParam, search: searchParam, role: roleParam } = await searchParams;
  const page = Math.max(1, parseInt(pageParam ?? '1', 10) || 1);
  const search = searchParam?.trim() ?? '';
  const roleFilter: 'all' | 'user' | 'admin' =
    roleParam === 'admin' || roleParam === 'user' ? roleParam : 'all';
  const offset = (page - 1) * PAGE_SIZE;

  // ── Service-role client: bypasses RLS for admin reads ─────────────────────
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing Supabase environment variables for admin client');
  }
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

  // ── Build paginated + filtered user table query ────────────────────────────
  const oneWeekAgo = new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

  let tableQuery = supabaseAdmin
    .from('User')
    .select('user_id, username, email, role, created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + PAGE_SIZE - 1);

  if (search) {
    tableQuery = tableQuery.or(`username.ilike.%${search}%,email.ilike.%${search}%`);
  }
  if (roleFilter !== 'all') {
    tableQuery = tableQuery.eq('role', roleFilter);
  }

  // ── Fetch all stats + table data in parallel ───────────────────────────────
  const [
    totalUsersResult,
    adminCountResult,
    tableUsersResult,
    subscriptionsResult,
    newThisWeekResult,
    collectionsResult,
    bountyResult,
  ] = await Promise.all([
    supabaseAdmin.from('User').select('user_id', { count: 'exact', head: true }),
    supabaseAdmin
      .from('User')
      .select('user_id', { count: 'exact', head: true })
      .eq('role', 'admin'),
    tableQuery,
    supabaseAdmin.from('Subscription').select('user_id, tier, status'),
    supabaseAdmin
      .from('User')
      .select('user_id', { count: 'exact', head: true })
      .gte('created_at', oneWeekAgo),
    supabaseAdmin.from('Collection').select('collection_id', { count: 'exact', head: true }),
    supabaseAdmin
      .from('Bounty')
      .select('bounty_id', { count: 'exact', head: true })
      .eq('is_fulfilled', false),
  ]);

  // ── Derive stats ───────────────────────────────────────────────────────────
  const totalUsers = totalUsersResult.count ?? 0;
  const adminCount = adminCountResult.count ?? 0;
  const newThisWeek = newThisWeekResult.count ?? 0;
  const totalCollections = collectionsResult.count ?? 0;
  const activeBounties = bountyResult.count ?? 0;

  const subs = subscriptionsResult.data ?? [];
  const subByUserId = new Map(subs.map((s) => [s.user_id, s]));

  const premiumCount = subs.filter(
    (s) => (s.tier === 'premium' || s.tier === 'premium_plus') && s.status === 'active'
  ).length;

  // ── Shape users for the table (default to 'free' if no subscription row) ──
  const rawUsers = tableUsersResult.data ?? [];
  const filteredTotal = tableUsersResult.count ?? 0;

  const users: AdminUserRow[] = rawUsers.map((u) => ({
    user_id: u.user_id,
    username: u.username,
    email: u.email,
    role: u.role as 'user' | 'admin',
    created_at: u.created_at,
    tier: (subByUserId.get(u.user_id)?.tier as SubscriptionTier | undefined) ?? 'free',
  }));

  return (
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        {/* ── Header ──────────────────────────────────────────────────────── */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Admin Dashboard</h1>
          </div>
        </div>

        {/* ── Stat Cards ──────────────────────────────────────────────────── */}
        <div className="mt-8 grid grid-cols-2 gap-2 sm:gap-6 lg:grid-cols-4">
          <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background p-3 text-center sm:block sm:p-6 sm:text-left">
            <p className="text-xs sm:text-sm font-medium text-muted-foreground">Total Users</p>
            <p className="mt-1 sm:mt-2 text-xl sm:text-3xl font-bold text-foreground">
              {totalUsers}
            </p>
            <p className="hidden sm:block mt-1 text-xs text-muted-foreground">
              {adminCount} {adminCount === 1 ? 'admin' : 'admins'}
            </p>
          </div>
          <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background p-3 text-center sm:block sm:p-6 sm:text-left">
            <p className="text-xs sm:text-sm font-medium text-muted-foreground">New This Week</p>
            <p className="mt-1 sm:mt-2 text-xl sm:text-3xl font-bold text-foreground">
              {newThisWeek}
            </p>
            <p className="hidden sm:block mt-1 text-xs text-muted-foreground">Last 7 days</p>
          </div>
          <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background p-3 text-center sm:block sm:p-6 sm:text-left">
            <p className="text-xs sm:text-sm font-medium text-muted-foreground">Premium Members</p>
            <p className="mt-1 sm:mt-2 text-xl sm:text-3xl font-bold text-foreground">
              {premiumCount}
            </p>
            <p className="hidden sm:block mt-1 text-xs text-muted-foreground">
              {totalUsers > 0 ? Math.round((premiumCount / totalUsers) * 100) : 0}% of users
            </p>
          </div>
          <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background p-3 text-center sm:block sm:p-6 sm:text-left">
            <p className="text-xs sm:text-sm font-medium text-muted-foreground">Collections</p>
            <p className="mt-1 sm:mt-2 text-xl sm:text-3xl font-bold text-foreground">
              {totalCollections}
            </p>
            <p className="hidden sm:block mt-1 text-xs text-muted-foreground">Across all users</p>
          </div>
        </div>

        {/* ── Platform Overview ───────────────────────────────────────────── */}
        <section
          aria-labelledby="platform-heading"
          className="mt-8 rounded-xl border border-border bg-background p-6"
        >
          <h2 id="platform-heading" className="text-lg font-semibold text-foreground">
            Platform Overview
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {/* Subscription tier breakdown */}
            <div className="rounded-lg bg-muted/50 p-4">
              <p className="text-sm font-medium text-muted-foreground">Subscription Tiers</p>
              <div className="mt-3 space-y-2">
                {(
                  [
                    ['Free', totalUsers - premiumCount, 'bg-muted-foreground/30'],
                    [
                      'Premium',
                      subs.filter((s) => s.tier === 'premium' && s.status === 'active').length,
                      'bg-primary/50',
                    ],
                    [
                      'Premium+',
                      subs.filter((s) => s.tier === 'premium_plus' && s.status === 'active').length,
                      'bg-amber-400/60',
                    ],
                  ] as [string, number, string][]
                ).map(([label, count, barColor]) => (
                  <div key={label}>
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>{label}</span>
                      <span>{count}</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: totalUsers > 0 ? `${(count / totalUsers) * 100}%` : '0%' }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Role breakdown */}
            <div className="rounded-lg bg-muted/50 p-4">
              <p className="text-sm font-medium text-muted-foreground">User Roles</p>
              <div className="mt-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
                    Users
                  </span>
                  <span className="text-sm font-semibold text-foreground">
                    {totalUsers - adminCount}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary ring-1 ring-primary/20">
                    Admins
                  </span>
                  <span className="text-sm font-semibold text-foreground">{adminCount}</span>
                </div>
              </div>
            </div>

            {/* App activity */}
            <div className="rounded-lg bg-muted/50 p-4">
              <p className="text-sm font-medium text-muted-foreground">App Activity</p>
              <div className="mt-3 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Collections</span>
                  <span className="font-semibold text-foreground">{totalCollections}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Active Bounties</span>
                  <span className="font-semibold text-foreground">{activeBounties}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── User Management ─────────────────────────────────────────────── */}
        <section
          aria-labelledby="users-heading"
          className="mt-8 rounded-xl border border-border bg-background p-6"
        >
          <div className="mb-6">
            <h2 id="users-heading" className="text-lg font-semibold text-foreground">
              User Management
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Search users and manage roles. You cannot remove your own admin role.
            </p>
          </div>

          <UserSearchTable
            initialUsers={users}
            currentUserId={currentUserId ?? -1}
            totalCount={filteredTotal}
            page={page}
            pageSize={PAGE_SIZE}
            search={search}
            roleFilter={roleFilter}
          />
        </section>

        {/* ── AI Usage Chart ──────────────────────────────────────────────── */}
        <section
          aria-labelledby="ai-usage-heading"
          className="mt-8 rounded-xl border border-border bg-background p-6"
        >
          <h2 id="ai-usage-heading" className="mb-4 text-lg font-semibold text-foreground">
            Images sent to the AI for identification
          </h2>
          <AiUsageChart />
        </section>
      </div>
    </div>
  );
}
