import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Play,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { api } from "@/lib/api";
import type { DashboardData, FestivalEvent } from "@/types/festival";
import { formatINR, formatINRCompact, formatTimestamp } from "@/lib/format";
import {
  AlertBanner,
  Badge,
  Button,
  LoadingState,
  MeterBar,
  PageHeader,
  Panel,
  PanelHeader,
  PriorityBadge,
  StatusBadge,
} from "@/components/ui/primitives";
import { EventDetailSheet } from "@/components/EventDetailSheet";

export function DashboardPage({ onGlobalChange }: { onGlobalChange: () => void }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<FestivalEvent | null>(null);
  const [runningDemo, setRunningDemo] = useState(false);
  const navigate = useNavigate();

  const load = async () => {
    try {
      setError(null);
      const res = await api.getDashboard();
      setData(res);
    } catch (e: any) {
      setError(e.message || "Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRunDemo = async () => {
    setRunningDemo(true);
    try {
      await api.runDemoCrisis();
      await load();
      onGlobalChange();
      navigate("/simulator");
    } catch (e: any) {
      setError(e.message || "Failed to execute demo crisis.");
    } finally {
      setRunningDemo(false);
    }
  };

  const handleMarkComplete = async (eventId: string) => {
    try {
      await api.updateEvent(eventId, { status: "completed" });
      await load();
      onGlobalChange();
      setSelectedEvent(null);
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (loading) return <LoadingState label="Loading command center…" />;
  if (error || !data) {
    return (
      <AlertBanner tone="error" title="Unable to load command center">
        {error || "Unknown error"}
      </AlertBanner>
    );
  }

  const { kpis, config } = data;
  const budgetPct = Math.round((kpis.planned_spend / Math.max(1, kpis.current_budget)) * 100);
  const remainingPct = Math.max(0, 100 - budgetPct);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${config.total_attendees.toLocaleString("en-IN")} Attendees · ${config.duration_days} Days · ${kpis.total_venues} Venues`}
        title="Command Center"
        description="Real-time operational status across schedule integrity, venue capacity, volunteer deployment, and budget headroom."
        actions={
          <>
            <Button variant="outline" size="md" onClick={load}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Button variant="outline" size="md" onClick={() => navigate("/simulator")}>
              <ShieldAlert className="h-3.5 w-3.5 text-crimson" /> Open Simulator
            </Button>
            <Button variant="primary" size="md" loading={runningDemo} onClick={handleRunDemo}>
              <Play className="h-3.5 w-3.5" /> Run Demo Crisis
            </Button>
          </>
        }
      />

      {data.conflicts.total_conflicts > 0 && (
        <AlertBanner tone="error" title={`${data.conflicts.total_conflicts} active constraint conflict(s) detected`}>
          Venue overlaps, capacity shortfalls, or volunteer double-bookings require immediate solver reconciliation.
        </AlertBanner>
      )}

      {/* Primary KPI Strip — crisp, structured, no repetitive giant blank cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Panel className="p-3.5">
          <div className="flex items-center justify-between text-[11.5px] font-medium text-ink-muted">
            <span>Schedule Status</span>
            <span className="font-mono text-forest">{kpis.completion_pct}% done</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-[24px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-ink">
              {kpis.active_events}
            </span>
            <span className="text-[12px] text-ink-muted">/ {kpis.total_events} active</span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 border-t border-border pt-2 text-[11.5px] tabular-nums">
            <span className="text-forest">{kpis.completed_events} done</span>
            <span className="text-amber">{kpis.at_risk_events + kpis.moved_events} shifted</span>
            <span className={kpis.cancelled_events > 0 ? "text-crimson font-medium" : "text-ink-muted"}>
              {kpis.cancelled_events} cancelled
            </span>
          </div>
        </Panel>

        <Panel className="p-3.5">
          <div className="flex items-center justify-between text-[11.5px] font-medium text-ink-muted">
            <span>Budget &amp; Reserve</span>
            <span className="font-mono text-ink-secondary">{budgetPct}% used</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-[24px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-ink">
              {formatINR(kpis.remaining_budget)}
            </span>
            <span className="text-[11.5px] text-ink-muted">left</span>
          </div>
          <div className="mt-2.5 space-y-1.5">
            <MeterBar
              value={budgetPct}
              tone={budgetPct > 95 ? "amber" : budgetPct > 100 ? "crimson" : "navy"}
            />
            <div className="flex justify-between text-[11px] text-ink-muted tabular-nums">
              <span>Cap {formatINRCompact(kpis.current_budget)}</span>
              <span>Plan {formatINRCompact(kpis.planned_spend)}</span>
            </div>
          </div>
        </Panel>

        <Panel className="p-3.5">
          <div className="flex items-center justify-between text-[11.5px] font-medium text-ink-muted">
            <span>Volunteer Utilization</span>
            <span className="font-mono text-navy">{kpis.volunteer_utilization_pct}%</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-[24px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-ink">
              {kpis.assigned_volunteers}
            </span>
            <span className="text-[12px] text-ink-muted">/ {kpis.available_volunteers} available</span>
          </div>
          <div className="mt-2.5 space-y-1.5">
            <MeterBar value={kpis.volunteer_utilization_pct} tone="forest" />
            <div className="flex justify-between text-[11px] text-ink-muted tabular-nums">
              <span>{kpis.unassigned_volunteers} unassigned</span>
              <span>{data.conflicts.volunteer_overlaps.length} conflicts</span>
            </div>
          </div>
        </Panel>

        <Panel className="p-3.5">
          <div className="flex items-center justify-between text-[11.5px] font-medium text-ink-muted">
            <span>Venue Utilization</span>
            <span className="font-mono text-navy">{kpis.venue_utilization_pct}%</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-[24px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-ink">
              {kpis.open_venues}
            </span>
            <span className="text-[12px] text-ink-muted">/ {kpis.total_venues} open</span>
          </div>
          <div className="mt-2.5 space-y-1.5">
            <MeterBar value={kpis.venue_utilization_pct} tone="navy" />
            <div className="flex justify-between text-[11px] text-ink-muted tabular-nums">
              <span>{kpis.total_venues - kpis.open_venues} closed</span>
              <span>{remainingPct}% budget buffer</span>
            </div>
          </div>
        </Panel>
      </div>

      {/* Main Analytics Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Panel className="lg:col-span-7">
          <PanelHeader
            title="Venue Utilization"
            description="Percentage of operating hours booked across both festival days."
            actions={
              <Button variant="ghost" size="sm" onClick={() => navigate("/venues")}>
                Manage venues <ArrowRight className="h-3 w-3" />
              </Button>
            }
          />
          <div className="h-[250px] p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.venue_utilization_chart}
                margin={{ top: 8, right: 8, left: -16, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E2" vertical={false} />
                <XAxis
                  dataKey="id"
                  tick={{ fontSize: 11, fill: "#6E747D" }}
                  axisLine={{ stroke: "#E2DFD7" }}
                  tickLine={false}
                />
                <YAxis
                  unit="%"
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: "#6E747D" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "#F1EFE9" }}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E2DFD7",
                    borderRadius: 6,
                    fontSize: 12,
                    boxShadow: "0 4px 12px rgba(24,27,31,0.08)",
                  }}
                  formatter={(value: any, _name: any, item: any) => [
                    `${value}% (${item.payload.events} events · cap ${item.payload.capacity})`,
                    item.payload.name,
                  ]}
                />
                <Bar dataKey="utilization" radius={[3, 3, 0, 0]} maxBarSize={38}>
                  {data.venue_utilization_chart.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={!entry.available ? "#C97E7E" : entry.utilization >= 40 ? "#1E324A" : "#5D738C"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-5">
          <PanelHeader
            title="Budget Position (INR)"
            description={`Initial budget ${formatINR(kpis.initial_budget)}`}
            actions={
              <Button variant="ghost" size="sm" onClick={() => navigate("/budget")}>
                Ledger <ArrowRight className="h-3 w-3" />
              </Button>
            }
          />
          <div className="h-[250px] p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.budget_chart}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E2" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => formatINRCompact(v)}
                  tick={{ fontSize: 11, fill: "#6E747D" }}
                  axisLine={{ stroke: "#E2DFD7" }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={90}
                  tick={{ fontSize: 11.5, fill: "#4A515B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "#F1EFE9" }}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E2DFD7",
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                  formatter={(v: any) => [formatINR(Number(v)), "Amount"]}
                />
                <Bar dataKey="amount" radius={[0, 3, 3, 0]} barSize={22}>
                  {data.budget_chart.map((entry) => {
                    const color =
                      entry.name === "Budget Cap"
                        ? "#181B1F"
                        : entry.name === "Planned Spend"
                        ? "#1E324A"
                        : entry.name === "Actual Spent"
                        ? "#1F5740"
                        : "#9A6212";
                    return <Cell key={entry.name} fill={color} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Upcoming Timeline + Operational Feed */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Panel className="lg:col-span-7 overflow-hidden">
          <PanelHeader
            title="Upcoming Events Timeline"
            description="Next active sessions across venues. Click any row for staffing and solver notes."
            actions={
              <Button variant="ghost" size="sm" onClick={() => navigate("/schedule")}>
                Full timetable <ArrowRight className="h-3 w-3" />
              </Button>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-border bg-canvas/70 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-2">Slot</th>
                  <th className="px-3 py-2">Event</th>
                  <th className="px-3 py-2">Venue</th>
                  <th className="px-3 py-2 text-right">Seats</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.upcoming_timeline.map((ev) => (
                  <tr
                    key={ev.id}
                    className="transition-colors hover:bg-canvas/70"
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11.5px] text-ink-secondary">
                      D{ev.day} {ev.start_time}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10.5px] text-ink-muted">{ev.id}</span>
                        <button
                          type="button"
                          onClick={() => setSelectedEvent(ev)}
                          className="text-left font-medium text-ink hover:text-navy focus-visible:outline-none focus-visible:underline"
                          aria-label={`View details for ${ev.name}`}
                        >
                          {ev.name}
                        </button>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-ink-muted">
                        <span>{ev.category}</span>
                        <PriorityBadge priority={ev.priority} />
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-ink-secondary">
                      {ev.assigned_venue_name || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-ink-secondary">
                      {ev.attendee_count}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <StatusBadge status={ev.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="space-y-4 lg:col-span-5">
          {/* Critical Alerts */}
          <Panel>
            <PanelHeader title="Active Operational Alerts" />
            <div className="divide-y divide-border">
              {data.alerts.length === 0 ? (
                <div className="flex items-center gap-2 px-4 py-5 text-[12.5px] text-forest">
                  <CheckCircle2 className="h-4 w-4" /> All clear — no unresolved alerts.
                </div>
              ) : (
                data.alerts.slice(0, 4).map((a) => (
                  <div key={a.id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-ink">
                        <AlertTriangle
                          className={`h-3.5 w-3.5 shrink-0 ${
                            a.severity === "critical"
                              ? "text-crimson"
                              : a.severity === "warning"
                              ? "text-amber"
                              : "text-navy"
                          }`}
                        />
                        {a.title}
                      </span>
                      <Badge
                        tone={
                          a.severity === "critical"
                            ? "crimson"
                            : a.severity === "warning"
                            ? "amber"
                            : "navy"
                        }
                      >
                        {a.severity}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[12px] leading-snug text-ink-secondary">{a.message}</p>
                  </div>
                ))
              )}
            </div>
          </Panel>

          {/* Recent Crisis Updates & Quick Actions */}
          <Panel>
            <PanelHeader
              title="Recent Crisis Revisions"
              actions={
                <Button variant="ghost" size="sm" onClick={() => navigate("/history")}>
                  History <ArrowRight className="h-3 w-3" />
                </Button>
              }
            />
            {data.recent_crises.length === 0 ? (
              <div className="px-4 py-5 text-[12.5px] text-ink-muted">
                <p>No crises simulated yet. Festival is running on its baseline CP-SAT plan.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => navigate("/simulator")}>
                    Simulate Venue Closure
                  </Button>
                  <Button variant="primary" size="sm" loading={runningDemo} onClick={handleRunDemo}>
                    Run Demo Crisis
                  </Button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {data.recent_crises.slice(0, 3).map((c) => (
                  <div key={c.id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-medium text-ink-muted">
                        {c.crisis_id}
                      </span>
                      <span className="flex items-center gap-1 font-mono text-[10.5px] text-ink-muted">
                        <Clock className="h-3 w-3" /> {formatTimestamp(c.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 text-[12.5px] font-medium text-ink">{c.crisis_title}</p>
                    <p className="mt-0.5 text-[12px] text-ink-secondary">{c.explanation}</p>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>

      <EventDetailSheet
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onMarkComplete={handleMarkComplete}
      />
    </div>
  );
}
