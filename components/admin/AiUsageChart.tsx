'use client';

// =============================================================================
// AI USAGE CHART — components/admin/AiUsageChart.tsx
// =============================================================================
// Displays daily AI identification totals as a dual-series area chart:
//   - Images sent (one per API call, even on failure)
//   - Cards matched (sum of top_matches returned per call)
// View options: Last 7 days / 30 days / 90 days.
// =============================================================================

import { useReducer, useState, useEffect } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import type { AiUsageDayPoint } from '@/app/api/admin/ai-usage/route';

const VIEW_OPTIONS = [
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
] as const;

type Days = 7 | 30 | 90;

function formatXAxis(dateStr: string, days: Days): string {
  const date = new Date(dateStr + 'T00:00:00');
  if (days === 7) {
    return date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
  }
  if (days === 30) {
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }
  return date.getDate() === 1 ? date.toLocaleDateString('en-GB', { month: 'short' }) : '';
}

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { name: string; value: number; color: string }[];
  label?: string;
}) {
  if (!active || !payload?.length || !label) return null;
  const date = new Date(label + 'T00:00:00');
  const formatted = date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return (
    <div className="rounded-lg border border-border bg-background px-3 py-2 text-sm shadow-md">
      <p className="mb-1.5 text-muted-foreground">{formatted}</p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-muted-foreground">{entry.name}:</span>
          <span className="font-semibold text-foreground">{entry.value}</span>
        </div>
      ))}
    </div>
  );
}

type FetchState = { loading: boolean; error: boolean; data: AiUsageDayPoint[] };
type FetchAction =
  | { type: 'fetch' }
  | { type: 'success'; data: AiUsageDayPoint[] }
  | { type: 'error' };

function fetchReducer(state: FetchState, action: FetchAction): FetchState {
  if (action.type === 'fetch') return { loading: true, error: false, data: state.data };
  if (action.type === 'success') return { loading: false, error: false, data: action.data };
  return { ...state, loading: false, error: true };
}

export function AiUsageChart() {
  const [days, setDays] = useState<Days>(7);
  const [{ loading, error, data }, dispatch] = useReducer(fetchReducer, {
    loading: true,
    error: false,
    data: [],
  });

  useEffect(() => {
    dispatch({ type: 'fetch' });
    fetch(`/api/admin/ai-usage?days=${days}`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch');
        return res.json() as Promise<AiUsageDayPoint[]>;
      })
      .then((points) => dispatch({ type: 'success', data: points }))
      .catch(() => dispatch({ type: 'error' }));
  }, [days]);

  const totalImages = data.reduce((sum, d) => sum + d.images_sent, 0);
  const totalCards = data.reduce((sum, d) => sum + d.cards_matched, 0);

  return (
    <div>
      {/* ── Header row ──────────────────────────────────────────────────────── */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-6">
          <div>
            <p className="text-xs text-muted-foreground">Images sent</p>
            <p className="text-lg font-semibold text-foreground">
              {loading ? '—' : totalImages.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Cards matched</p>
            <p className="text-lg font-semibold text-foreground">
              {loading ? '—' : totalCards.toLocaleString()}
            </p>
          </div>
        </div>

        {/* View toggle */}
        <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/40 p-1">
          {VIEW_OPTIONS.map(({ label, days: d }) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                days === d
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Chart ───────────────────────────────────────────────────────────── */}
      <div className="h-56">
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <p className="text-sm text-muted-foreground">Loading…</p>
          </div>
        ) : error ? (
          <div className="flex h-full items-center justify-center">
            <p className="text-sm text-red-500">Failed to load usage data.</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
              <defs>
                <linearGradient id="gradImages" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradCards" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(38 92% 50%)" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="hsl(38 92% 50%)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={(v: string) => formatXAxis(v, days)}
                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'var(--border)' }} />
              <Legend
                wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }}
                formatter={(value) => (
                  <span style={{ color: 'var(--muted-foreground)' }}>{value}</span>
                )}
              />
              <Area
                type="monotone"
                dataKey="images_sent"
                name="Images sent"
                stroke="var(--primary)"
                strokeWidth={2}
                fill="url(#gradImages)"
                dot={false}
                activeDot={{ r: 4, fill: 'var(--primary)' }}
              />
              <Area
                type="monotone"
                dataKey="cards_matched"
                name="Cards matched"
                stroke="hsl(38 92% 50%)"
                strokeWidth={2}
                fill="url(#gradCards)"
                dot={false}
                activeDot={{ r: 4, fill: 'hsl(38 92% 50%)' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
