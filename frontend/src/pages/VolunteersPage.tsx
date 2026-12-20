import React, { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, CheckCircle2, Search } from "lucide-react";
import { api } from "@/lib/api";
import type { Volunteer, VolunteerAnalytics } from "@/types/festival";
import {
  AlertBanner,
  Badge,
  Button,
  Input,
  LoadingState,
  PageHeader,
  Panel,
  PanelHeader,
  Select,
} from "@/components/ui/primitives";

export function VolunteersPage({ onGlobalChange }: { onGlobalChange: () => void }) {
  const [volunteers, setVolunteers] = useState<Volunteer[]>([]);
  const [analytics, setAnalytics] = useState<VolunteerAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [team, setTeam] = useState("all");
  const [skill, setSkill] = useState("all");
  const [availFilter, setAvailFilter] = useState("all");
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = async () => {
    if (!analytics) setLoading(true);
    try {
      setError(null);
      const [vols, an] = await Promise.all([api.getVolunteers(), api.getVolunteerAnalytics()]);
      setVolunteers(vols);
      setAnalytics(an);
    } catch (e: any) {
      setError(e.message || "Failed to load volunteer roster.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return volunteers.filter((v) => {
      if (team !== "all" && v.team !== team) return false;
      if (skill !== "all" && !v.skills.includes(skill)) return false;
      if (availFilter === "assigned" && v.assigned_event_count === 0) return false;
      if (availFilter === "unassigned" && v.assigned_event_count > 0) return false;
      if (availFilter === "unavailable" && v.available) return false;
      if (
        q &&
        !v.name.toLowerCase().includes(q) &&
        !v.id.toLowerCase().includes(q) &&
        !v.department.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [volunteers, search, team, skill, availFilter]);

  const toggleAvailability = async (vol: Volunteer) => {
    setTogglingId(vol.id);
    try {
      await api.updateVolunteer(vol.id, {
        available: !vol.available,
        unavailable_reason: vol.available ? "Marked unavailable by ops lead" : null,
      });
      await load();
      onGlobalChange();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setTogglingId(null);
    }
  };

  if (loading) return <LoadingState label="Loading volunteer operations…" />;
  if (!analytics) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Volunteer Operations" title="Volunteer Operations" />
        <AlertBanner tone="error">{error || "Volunteer operations could not be loaded."}</AlertBanner>
        <Button variant="outline" onClick={load}>Try again</Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${analytics.total} Registered Volunteers · ${analytics.teams.length} Teams`}
        title="Volunteer Operations"
        description="Skill-matched shift allocation enforcing minimum staffing requirements and zero double-bookings across overlapping events."
      />

      {error && <AlertBanner tone="error">{error}</AlertBanner>}

      {(analytics.double_bookings > 0 || analytics.staffing_shortages > 0) && (
        <AlertBanner tone="error" title="Staffing constraint alerts">
          Detected {analytics.double_bookings} volunteer double-booking(s) and{" "}
          {analytics.staffing_shortages} understaffed event(s). Run the optimizer to rebalance shifts.
        </AlertBanner>
      )}

      {/* Analytics Row */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Panel className="p-3.5">
          <p className="text-[11.5px] font-medium text-ink-muted">Assigned Volunteers</p>
          <p className="mt-1.5 text-[24px] font-semibold leading-none tabular-nums text-ink">
            {analytics.assigned}
            <span className="ml-1.5 text-[12px] font-normal text-ink-muted">/ {analytics.available} avail</span>
          </p>
        </Panel>
        <Panel className="p-3.5">
          <p className="text-[11.5px] font-medium text-ink-muted">Unassigned Count</p>
          <p className="mt-1.5 text-[24px] font-semibold leading-none tabular-nums text-amber">
            {analytics.unassigned}
          </p>
        </Panel>
        <Panel className="p-3.5">
          <p className="text-[11.5px] font-medium text-ink-muted">Utilization Rate</p>
          <p className="mt-1.5 text-[24px] font-semibold leading-none tabular-nums text-forest">
            {analytics.utilization_pct}%
          </p>
        </Panel>
        <Panel className="p-3.5">
          <p className="text-[11.5px] font-medium text-ink-muted">Shift Conflicts</p>
          <p
            className={`mt-1.5 text-[24px] font-semibold leading-none tabular-nums ${
              analytics.double_bookings > 0 ? "text-crimson" : "text-forest"
            }`}
          >
            {analytics.double_bookings}
          </p>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Panel className="lg:col-span-7">
          <PanelHeader
            title="Team Utilization & Hours"
            description="Assigned vs total members across each operational crew."
          />
          <div className="h-[220px] p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.teams} margin={{ top: 6, right: 12, left: -16, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E2" vertical={false} />
                <XAxis
                  dataKey="team"
                  tick={{ fontSize: 10.5, fill: "#6E747D" }}
                  axisLine={{ stroke: "#E2DFD7" }}
                  tickLine={false}
                />
                <YAxis tick={{ fontSize: 11, fill: "#6E747D" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E2DFD7",
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="total" name="Total Crew" fill="#CFD6DE" radius={[2, 2, 0, 0]} maxBarSize={24} />
                <Bar dataKey="assigned" name="Assigned" fill="#1E324A" radius={[2, 2, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-5">
          <PanelHeader title="Skill Coverage" description="Headcount qualified per operational skill." />
          <div className="divide-y divide-border px-4 py-2 text-[12.5px]">
            {analytics.skills.map((s) => (
              <div key={s.skill} className="flex items-center justify-between py-1.5">
                <span className="font-medium text-ink-secondary">{s.skill}</span>
                <span className="font-mono text-[12px] text-ink tabular-nums">{s.count} volunteers</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* 50 Volunteer Directory */}
      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-ink-muted" />
            <Input
              className="pl-8"
              placeholder="Search name, ID, or department…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={team} onChange={(e) => setTeam(e.target.value)}>
            <option value="all">All teams</option>
            {analytics.teams.map((t) => (
              <option key={t.team} value={t.team}>{t.team}</option>
            ))}
          </Select>
          <Select value={skill} onChange={(e) => setSkill(e.target.value)}>
            <option value="all">All skills</option>
            {analytics.skills.map((s) => (
              <option key={s.skill} value={s.skill}>{s.skill}</option>
            ))}
          </Select>
          <Select value={availFilter} onChange={(e) => setAvailFilter(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="assigned">Assigned</option>
            <option value="unassigned">Unassigned</option>
            <option value="unavailable">Unavailable</option>
          </Select>
          <span className="ml-auto text-[12px] text-ink-muted tabular-nums">
            Showing {filtered.length} of {volunteers.length}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead className="border-b border-border bg-canvas/70 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-2.5">ID</th>
                <th className="px-3 py-2.5">Volunteer</th>
                <th className="px-3 py-2.5">Team &amp; Shift</th>
                <th className="px-3 py-2.5">Skills</th>
                <th className="px-3 py-2.5">Assigned Events</th>
                <th className="px-3 py-2.5 text-right">Hours</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((v) => (
                <tr key={v.id} className={!v.available ? "bg-crimson-soft/20" : "hover:bg-canvas/50"}>
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-[11.5px] text-ink-muted">
                    {v.id}
                  </td>
                  <td className="px-3 py-2">
                    <p className="font-medium text-ink">{v.name}</p>
                    <p className="text-[11px] text-ink-muted">
                      {v.department} · {v.year}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <p className="text-ink-secondary">{v.team}</p>
                    <p className="text-[11px] text-ink-muted">{v.shift_label}</p>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {v.skills.map((sk) => (
                        <Badge key={sk} tone="neutral">{sk}</Badge>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    {v.assigned_events.length === 0 ? (
                      <span className="text-[11.5px] text-ink-muted">Unassigned</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {v.assigned_events.map((ae) => (
                          <span
                            key={ae.id}
                            className="inline-flex items-center rounded border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10.5px] text-ink-secondary"
                            title={`${ae.name} · D${ae.day} ${ae.start_time}–${ae.end_time} (${ae.role})`}
                          >
                            {ae.id} · D{ae.day} {ae.start_time}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-[12px] tabular-nums text-ink-secondary">
                    {v.assigned_hours}h
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {v.has_conflict ? (
                      <Badge tone="crimson">
                        <AlertTriangle className="h-2.5 w-2.5" /> Conflict
                      </Badge>
                    ) : !v.available ? (
                      <Badge tone="crimson">Offline</Badge>
                    ) : v.assigned_event_count > 0 ? (
                      <Badge tone="forest">
                        <CheckCircle2 className="h-2.5 w-2.5" /> Active
                      </Badge>
                    ) : (
                      <Badge tone="amber">Standby</Badge>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={togglingId === v.id}
                      onClick={() => toggleAvailability(v)}
                    >
                      {v.available ? "Set Offline" : "Restore"}
                    </Button>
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
