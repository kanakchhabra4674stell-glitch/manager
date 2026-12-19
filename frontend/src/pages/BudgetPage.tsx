import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "@/lib/api";
import type { BudgetData } from "@/types/festival";
import { formatINR, formatINRCompact, formatTimestamp } from "@/lib/format";
import {
  AlertBanner,
  Badge,
  LoadingState,
  MeterBar,
  PageHeader,
  Panel,
  PanelHeader,
  PriorityBadge,
  StatusBadge,
} from "@/components/ui/primitives";

export function BudgetPage() {
  const [data, setData] = useState<BudgetData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getBudget()
      .then(setData)
      .catch((e) => setError(e.message || "Failed to load budget ledger."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Loading financial ledger…" />;
  if (error || !data) {
    return <AlertBanner tone="error">{error || "Budget unavailable."}</AlertBanner>;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Financial Operations · INR Ledger"
        title="Budget Management"
        description="Track initial and active budget caps, sponsor commitments, direct event costs, venue setup fees, and crisis impacts."
      />

      {data.is_over_budget && (
        <AlertBanner tone="error" title="Budget ceiling exceeded">
          Planned expenditure exceeds current available funds by{" "}
          {formatINR(data.total_planned_expenditure - data.current_budget)}.
        </AlertBanner>
      )}

      {/* Top Financial KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Panel className="p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Initial Budget</p>
          <p className="mt-1.5 text-[20px] font-semibold tabular-nums text-ink">
            {formatINR(data.initial_budget)}
          </p>
        </Panel>
        <Panel className="p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Current Budget</p>
          <p
            className={`mt-1.5 text-[20px] font-semibold tabular-nums ${
              data.current_budget < data.initial_budget ? "text-crimson" : "text-ink"
            }`}
          >
            {formatINR(data.current_budget)}
          </p>
        </Panel>
        <Panel className="p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Planned Spend</p>
          <p className="mt-1.5 text-[20px] font-semibold tabular-nums text-navy">
            {formatINR(data.total_planned_expenditure)}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
            Events {formatINRCompact(data.planned_event_costs)} · Venues {formatINRCompact(data.planned_venue_costs)}
          </p>
        </Panel>
        <Panel className="p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Actual Spent</p>
          <p className="mt-1.5 text-[20px] font-semibold tabular-nums text-forest">
            {formatINR(data.actual_expenditure)}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted">Completed locked events</p>
        </Panel>
        <Panel className="p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Remaining Funds</p>
          <p
            className={`mt-1.5 text-[20px] font-semibold tabular-nums ${
              data.remaining_funds < 0 ? "text-crimson" : "text-forest"
            }`}
          >
            {formatINR(data.remaining_funds)}
          </p>
          <MeterBar
            className="mt-2"
            value={data.utilization_pct}
            tone={data.is_over_budget ? "crimson" : data.utilization_pct > 92 ? "amber" : "navy"}
          />
        </Panel>
      </div>

      {/* Category Spend Chart + Sponsors */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Panel className="lg:col-span-7">
          <PanelHeader
            title="Expenditure by Category"
            description="Stacked breakdown of direct event production and venue setup costs."
          />
          <div className="h-[250px] p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.category_spend} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E2" vertical={false} />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 11, fill: "#6E747D" }}
                  axisLine={{ stroke: "#E2DFD7" }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatINRCompact(v)}
                  tick={{ fontSize: 11, fill: "#6E747D" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E2DFD7",
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                  formatter={(v: any) => formatINR(Number(v))}
                />
                <Legend wrapperStyle={{ fontSize: 11.5 }} />
                <Bar dataKey="event_cost" name="Event Cost" stackId="a" fill="#1E324A" maxBarSize={36} />
                <Bar dataKey="venue_cost" name="Venue Setup" stackId="a" fill="#8AA0B8" radius={[3, 3, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-5">
          <PanelHeader
            title="Sponsor Contributions"
            description={`College grant ${formatINR(data.college_grant)} + ${formatINR(data.sponsor_total_confirmed)} confirmed sponsors.`}
          />
          <div className="divide-y divide-border">
            {data.sponsors.map((s) => (
              <div key={s.id} className="flex items-start justify-between gap-3 px-4 py-3 text-[12.5px]">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10.5px] text-ink-muted">{s.id}</span>
                    <span className="font-medium text-ink">{s.name}</span>
                  </div>
                  <p className="text-[11.5px] text-ink-muted">
                    {s.tier} · {s.sponsored_track}
                  </p>
                  {s.withdrawn_reason && (
                    <p className="mt-0.5 text-[11px] text-crimson">{s.withdrawn_reason}</p>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <p
                    className={`font-semibold tabular-nums ${
                      s.status === "withdrawn" ? "text-crimson line-through" : "text-ink"
                    }`}
                  >
                    {formatINR(s.contribution)}
                  </p>
                  <Badge tone={s.status === "confirmed" ? "forest" : "crimson"} className="mt-1">
                    {s.status === "confirmed" ? "Confirmed" : "Withdrawn"}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* Crisis Financial Impact Table */}
      {data.crisis_impacts.length > 0 && (
        <Panel className="overflow-hidden">
          <PanelHeader
            title="Financial Impact of Crisis Revisions"
            description="Budget cap and planned spending shifts recorded after each solver run."
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-border bg-canvas/70 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-2">Crisis ID</th>
                  <th className="px-3 py-2">Scenario</th>
                  <th className="px-3 py-2 text-right">Budget Cap</th>
                  <th className="px-3 py-2 text-right">Spend Before</th>
                  <th className="px-3 py-2 text-right">Spend After</th>
                  <th className="px-3 py-2 text-right">Net Impact</th>
                  <th className="px-3 py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.crisis_impacts.map((ci) => (
                  <tr key={ci.crisis_id}>
                    <td className="px-4 py-2 font-mono text-[11.5px] text-ink-muted">{ci.crisis_id}</td>
                    <td className="px-3 py-2 font-medium text-ink">{ci.title}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-ink-secondary">
                      {formatINR(ci.budget_before)} → {formatINR(ci.budget_after)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-ink-secondary">
                      {formatINR(ci.spend_before)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-ink">
                      {formatINR(ci.spend_after)}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold tabular-nums ${
                        ci.budget_impact < 0 ? "text-forest" : ci.budget_impact > 0 ? "text-crimson" : "text-ink-muted"
                      }`}
                    >
                      {ci.budget_impact > 0 ? "+" : ""}
                      {formatINR(ci.budget_impact)}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-ink-muted">
                      {formatTimestamp(ci.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Event-wise Costs */}
      <Panel className="overflow-hidden">
        <PanelHeader
          title="Event-Wise Cost Ledger"
          description="Per-event production cost plus assigned venue setup fee."
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead className="border-b border-border bg-canvas/70 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-2">ID</th>
                <th className="px-3 py-2">Event</th>
                <th className="px-3 py-2">Venue</th>
                <th className="px-3 py-2">Priority</th>
                <th className="px-3 py-2 text-right">Event Cost</th>
                <th className="px-3 py-2 text-right">Venue Setup</th>
                <th className="px-3 py-2 text-right">Planned Total</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.event_costs.map((row) => (
                <tr key={row.id} className={row.status === "cancelled" ? "opacity-60" : ""}>
                  <td className="px-4 py-2 font-mono text-[11.5px] text-ink-muted">{row.id}</td>
                  <td className="px-3 py-2 font-medium text-ink">
                    {row.name}
                    <span className="ml-1.5 text-[11px] font-normal text-ink-muted">{row.category}</span>
                  </td>
                  <td className="px-3 py-2 text-ink-secondary">{row.venue_name}</td>
                  <td className="px-3 py-2">
                    <PriorityBadge priority={row.priority} />
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-ink-secondary">
                    {formatINR(row.event_cost)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-ink-secondary">
                    {formatINR(row.venue_cost)}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums text-ink">
                    {formatINR(row.planned_total)}
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={row.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
