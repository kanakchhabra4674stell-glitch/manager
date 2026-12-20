import React, { useEffect, useState } from "react";
import { AlertCircle, Ban, CheckCircle2, Clock, Users } from "lucide-react";
import { api } from "@/lib/api";
import type { FestivalEvent, Venue } from "@/types/festival";
import { capitalize, formatINR } from "@/lib/format";
import {
  AlertBanner,
  Badge,
  Button,
  LoadingState,
  MeterBar,
  PageHeader,
  Panel,
  PanelHeader,
} from "@/components/ui/primitives";

export function VenuesPage({ onGlobalChange }: { onGlobalChange: () => void }) {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [events, setEvents] = useState<FestivalEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = async () => {
    try {
      setError(null);
      const [vn, ev] = await Promise.all([api.getVenues(), api.getEvents()]);
      setVenues(vn);
      setEvents(ev);
    } catch (e: any) {
      setError(e.message || "Failed to load venues.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleAvailability = async (v: Venue) => {
    setTogglingId(v.id);
    try {
      await api.updateVenue(v.id, {
        available: !v.available,
        unavailable_reason: v.available ? "Manual maintenance hold by organizer" : null,
      });
      await load();
      onGlobalChange();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setTogglingId(null);
    }
  };

  if (loading) return <LoadingState label="Loading venue inventory…" />;

  const activeEvents = events.filter((e) => e.status !== "cancelled");
  const openCount = venues.filter((v) => v.available).length;
  const totalCapacity = venues.reduce((sum, v) => sum + (v.available ? v.capacity : 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${openCount}/${venues.length} Open · ${totalCapacity.toLocaleString("en-IN")} Combined Seat Capacity`}
        title="Venue Management"
        description="Inspect capacities, operating windows, setup costs, staffing minimums, current assignments, and event compatibility."
      />

      {error && <AlertBanner tone="error">{error}</AlertBanner>}

      {/* Venue Cards Grid */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {venues.map((v) => {
          const isDemoHighlight = v.id === "VEN-04" || v.id === "VEN-05" || v.id === "VEN-03";
          return (
            <Panel key={v.id} className={!v.available ? "border-crimson-border bg-crimson-soft/20" : ""}>
              <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-medium text-ink-muted">{v.id}</span>
                    <Badge tone="neutral">{capitalize(v.venue_type)}</Badge>
                    {v.available ? (
                      <Badge tone="forest">
                        <CheckCircle2 className="h-2.5 w-2.5" /> Available
                      </Badge>
                    ) : (
                      <Badge tone="crimson">
                        <Ban className="h-2.5 w-2.5" /> Unavailable
                      </Badge>
                    )}
                    {isDemoHighlight && v.id === "VEN-04" && <Badge tone="amber">Cap 120 · Venue A</Badge>}
                    {isDemoHighlight && v.id === "VEN-05" && <Badge tone="navy">Cap 220 · Venue B</Badge>}
                  </div>
                  <h3 className="mt-1 text-[14.5px] font-semibold text-ink">{v.name}</h3>
                  <p className="text-[11.5px] text-ink-muted">
                    {v.building} · {v.floor}
                  </p>
                </div>
                <Button
                  variant={v.available ? "outline" : "forest"}
                  size="sm"
                  loading={togglingId === v.id}
                  onClick={() => toggleAvailability(v)}
                >
                  {v.available ? "Mark Offline" : "Reopen"}
                </Button>
              </div>

              <div className="space-y-3 p-4 text-[12.5px]">
                {!v.available && v.unavailable_reason && (
                  <AlertBanner tone="error">{v.unavailable_reason}</AlertBanner>
                )}

                <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-canvas/60 px-3 py-2 text-center sm:grid-cols-4">
                  <div>
                    <p className="text-[10.5px] uppercase tracking-wider text-ink-muted">Capacity</p>
                    <p className="font-semibold tabular-nums text-ink">{v.capacity}</p>
                  </div>
                  <div>
                    <p className="text-[10.5px] uppercase tracking-wider text-ink-muted">Setup Cost</p>
                    <p className="font-semibold tabular-nums text-ink">{formatINR(v.setup_cost)}</p>
                  </div>
                  <div>
                    <p className="text-[10.5px] uppercase tracking-wider text-ink-muted">Staff Min</p>
                    <p className="font-semibold tabular-nums text-ink">{v.min_venue_staff}</p>
                  </div>
                  <div>
                    <p className="text-[10.5px] uppercase tracking-wider text-ink-muted">Utilization</p>
                    <p className="font-semibold tabular-nums text-navy">{v.utilization_pct}%</p>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11.5px] text-ink-secondary">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3 text-ink-muted" /> Hours: {v.open_time}–{v.close_time}
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="h-3 w-3 text-ink-muted" /> {v.assigned_event_count} events booked
                    </span>
                  </div>
                  <MeterBar
                    value={v.utilization_pct}
                    tone={!v.available ? "crimson" : v.utilization_pct >= 50 ? "navy" : "forest"}
                  />
                </div>

                {/* Current Assignments */}
                <div>
                  <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    Assigned Events
                  </p>
                  {v.assigned_events.length === 0 ? (
                    <p className="text-[12px] text-ink-muted">No active events assigned.</p>
                  ) : (
                    <div className="divide-y divide-border rounded border border-border">
                      {v.assigned_events.map((ae) => (
                        <div key={ae.id} className="flex items-center justify-between px-2.5 py-1.5 text-[11.5px]">
                          <div className="min-w-0 truncate pr-2">
                            <span className="font-mono text-[10.5px] text-ink-muted mr-1.5">{ae.id}</span>
                            <span className="font-medium text-ink">{ae.name}</span>
                          </div>
                          <span className="shrink-0 font-mono text-[10.5px] text-ink-secondary tabular-nums">
                            D{ae.day} {ae.start_time}–{ae.end_time} · {ae.attendee_count}p
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Restrictions & Compatibility */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-[11px] text-ink-muted">
                  <span>{v.restrictions.join(" · ")}</span>
                  <span className="flex items-center gap-1 text-amber font-medium">
                    <AlertCircle className="h-3 w-3" /> {v.incompatible_event_ids.length} incompatible events
                  </span>
                </div>
              </div>
            </Panel>
          );
        })}
      </div>

      {/* Key Event Compatibility Matrix (large events >= 150 attendees) */}
      <Panel className="overflow-hidden">
        <PanelHeader
          title="High-Attendance Capacity Compatibility Check"
          description="Identifies which venues can legally accommodate sessions with 150 or more attendees."
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="border-b border-border bg-canvas/70 text-[10.5px] font-medium uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="sticky left-0 bg-canvas px-4 py-2">Event (Seats)</th>
                {venues.map((v) => (
                  <th key={v.id} className="px-2 py-2 text-center font-mono">
                    {v.id}
                    <span className="block font-sans text-[10px] font-normal normal-case">{v.capacity}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {activeEvents
                .filter((e) => e.attendee_count >= 150)
                .map((e) => (
                  <tr key={e.id}>
                    <td className="sticky left-0 bg-surface px-4 py-2 whitespace-nowrap">
                      <span className="font-mono text-[10.5px] text-ink-muted mr-1.5">{e.id}</span>
                      <span className="font-medium text-ink">{e.name}</span>
                      <span className="ml-1.5 text-[11px] text-ink-muted tabular-nums">({e.attendee_count})</span>
                    </td>
                    {venues.map((v) => {
                      const capOk = v.capacity >= e.attendee_count;
                      const typeOk = !e.allowed_venue_types.length || e.allowed_venue_types.includes(v.venue_type);
                      const ok = v.available && capOk && typeOk;
                      const isAssigned = e.assigned_venue_id === v.id;
                      return (
                        <td key={v.id} className="px-2 py-2 text-center">
                          {isAssigned ? (
                            <Badge tone="navy">Assigned</Badge>
                          ) : ok ? (
                            <span className="text-[11px] font-medium text-forest">OK</span>
                          ) : !v.available ? (
                            <span className="text-[11px] text-crimson">Off</span>
                          ) : !capOk ? (
                            <span className="text-[10.5px] text-ink-muted tabular-nums">-{e.attendee_count - v.capacity}</span>
                          ) : (
                            <span className="text-[10.5px] text-ink-muted/70">Type</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
