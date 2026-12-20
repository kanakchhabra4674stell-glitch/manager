import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Ban, Filter, RotateCcw } from "lucide-react";
import { api } from "@/lib/api";
import type { FestivalEvent, Venue } from "@/types/festival";
import { formatDuration, formatINR, slotToTime } from "@/lib/format";
import {
  AlertBanner,
  Badge,
  Button,
  LoadingState,
  PageHeader,
  Panel,
  PriorityBadge,
  Select,
  StatusBadge,
} from "@/components/ui/primitives";
import { EventDetailSheet } from "@/components/EventDetailSheet";
import { cn } from "@/lib/utils";

const TOTAL_SLOTS = 24; // 09:00 to 21:00 (30-min slots)
const SLOT_WIDTH = 44;  // px per 30-min slot

const STATUS_STYLE: Record<string, string> = {
  completed: "bg-forest-soft border-[#B5D3C5] text-forest",
  scheduled: "bg-navy-soft border-[#BFD0E3] text-navy",
  moved: "bg-amber-soft border-amber-border text-[#7C4F0E]",
  at_risk: "bg-amber-soft border-[#D99B38] text-[#7C4F0E] border-dashed",
  cancelled: "bg-crimson-soft border-crimson-border text-crimson opacity-70",
};

export function SchedulePage({ onGlobalChange }: { onGlobalChange: () => void }) {
  const [events, setEvents] = useState<FestivalEvent[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [loading, setLoading] = useState(true);
  const [day, setDay] = useState<1 | 2>(1);
  const [priority, setPriority] = useState("all");
  const [status, setStatus] = useState("all");
  const [venueFilter, setVenueFilter] = useState("all");
  const [category, setCategory] = useState("all");
  const [selectedEvent, setSelectedEvent] = useState<FestivalEvent | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setError(null);
      const [ev, vn] = await Promise.all([api.getEvents(), api.getVenues()]);
      setEvents(ev);
      setVenues(vn);
    } catch (e: any) {
      setError(e.message || "Failed to load schedule.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const categories = useMemo(
    () => Array.from(new Set(events.map((e) => e.category))).sort(),
    [events]
  );

  const filteredEvents = useMemo(
    () =>
      events.filter((e) => {
        if (e.day !== day) return false;
        if (priority !== "all" && e.priority !== priority) return false;
        if (status !== "all" && e.status !== status) return false;
        if (venueFilter !== "all" && e.assigned_venue_id !== venueFilter) return false;
        if (category !== "all" && e.category !== category) return false;
        return true;
      }),
    [events, day, priority, status, venueFilter, category]
  );

  const activeForGrid = useMemo(
    () => filteredEvents.filter((e) => e.status !== "cancelled" && e.assigned_venue_id),
    [filteredEvents]
  );

  const cancelledOnDay = useMemo(
    () => filteredEvents.filter((e) => e.status === "cancelled"),
    [filteredEvents]
  );

  const displayedVenues = useMemo(
    () => (venueFilter === "all" ? venues : venues.filter((v) => v.id === venueFilter)),
    [venues, venueFilter]
  );

  const conflictCount = useMemo(
    () => events.filter((e) => e.has_conflict).length,
    [events]
  );

  const resetFilters = () => {
    setPriority("all");
    setStatus("all");
    setVenueFilter("all");
    setCategory("all");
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

  if (loading) return <LoadingState label="Building interactive timetable…" />;

  const hours = Array.from({ length: 13 }, (_, i) => i + 9); // 09:00..21:00

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Interactive Timetable · 30 Events"
        title="Festival Schedule"
        description="Day-wise allocation matrix across all 10 venues. Click any block to inspect speaker, volunteer staffing, cost, and CP-SAT placement rationale."
        actions={
          <div className="flex items-center rounded-md border border-border bg-surface p-0.5">
            {([1, 2] as const).map((d) => (
              <button
                key={d}
                onClick={() => setDay(d)}
                className={cn(
                  "rounded px-3 py-1 text-[12.5px] font-medium transition-colors",
                  day === d
                    ? "bg-navy text-white shadow-subtle"
                    : "text-ink-secondary hover:text-ink"
                )}
              >
                Day {d} {d === 1 ? "· Sat" : "· Sun"}
              </button>
            ))}
          </div>
        }
      />

      {error && <AlertBanner tone="error">{error}</AlertBanner>}

      {conflictCount > 0 ? (
        <AlertBanner tone="error" title={`${conflictCount} event(s) have active scheduling conflicts`}>
          Overlapping bookings or capacity mismatches are highlighted in red on the grid.
        </AlertBanner>
      ) : null}

      {/* Filter Bar & Legend */}
      <Panel className="px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 text-[12px] font-medium text-ink-muted mr-1">
              <Filter className="h-3.5 w-3.5" /> Filters
            </span>
            <Select value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Filter by priority">
              <option value="all">All priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
              <option value="all">All statuses</option>
              <option value="scheduled">Scheduled</option>
              <option value="completed">Completed</option>
              <option value="moved">Moved</option>
              <option value="at_risk">At Risk</option>
              <option value="cancelled">Cancelled</option>
            </Select>
            <Select value={venueFilter} onChange={(e) => setVenueFilter(e.target.value)} aria-label="Filter by venue">
              <option value="all">All venues</option>
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.id} · {v.name}
                </option>
              ))}
            </Select>
            <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
              <option value="all">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            {(priority !== "all" || status !== "all" || venueFilter !== "all" || category !== "all") && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw className="h-3 w-3" /> Reset
              </Button>
            )}
          </div>

          {/* Visual Legend */}
          <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-ink-secondary">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-[#B5D3C5] bg-forest-soft" /> Completed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-[#BFD0E3] bg-navy-soft" /> Scheduled
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-amber-border bg-amber-soft" /> Moved / At Risk
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-crimson-border bg-crimson-soft" /> Cancelled
            </span>
          </div>
        </div>
      </Panel>

      {/* Time x Venue Gantt Timetable */}
      <Panel className="overflow-hidden">
        <div className="overflow-x-auto">
          <div style={{ minWidth: 210 + TOTAL_SLOTS * SLOT_WIDTH }}>
            {/* Time Header */}
            <div className="flex border-b border-border bg-canvas/80">
              <div className="sticky left-0 z-20 w-[210px] shrink-0 border-r border-border bg-canvas/95 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Venue (Capacity)
              </div>
              <div className="relative h-8 flex-1">
                {hours.map((h, i) => (
                  <div
                    key={h}
                    className="absolute top-0 bottom-0 flex items-center border-l border-border/70 pl-1.5 font-mono text-[10.5px] text-ink-muted"
                    style={{ left: i * 2 * SLOT_WIDTH }}
                  >
                    {String(h).padStart(2, "0")}:00
                  </div>
                ))}
              </div>
            </div>

            {/* Venue Rows */}
            <div className="divide-y divide-border">
              {displayedVenues.map((v) => {
                const rowEvents = activeForGrid.filter((e) => e.assigned_venue_id === v.id);
                return (
                  <div
                    key={v.id}
                    className={cn(
                      "flex min-h-[76px]",
                      !v.available && "bg-crimson-soft/25"
                    )}
                  >
                    {/* Sticky Venue Column */}
                    <div className="sticky left-0 z-10 flex w-[210px] shrink-0 flex-col justify-center border-r border-border bg-surface px-3 py-2">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[10.5px] font-medium text-ink-muted">
                          {v.id}
                        </span>
                        {!v.available ? (
                          <Badge tone="crimson">
                            <Ban className="h-2.5 w-2.5" /> Closed
                          </Badge>
                        ) : (
                          <span className="text-[11px] tabular-nums text-ink-muted">
                            cap {v.capacity}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[12.5px] font-medium text-ink">
                        {v.name}
                      </p>
                      <p className="text-[10.5px] text-ink-muted tabular-nums">
                        {v.open_time}–{v.close_time} · {formatINR(v.setup_cost)}
                      </p>
                    </div>

                    {/* Timeline Track */}
                    <div
                      className="relative flex-1 py-1.5"
                      style={{ width: TOTAL_SLOTS * SLOT_WIDTH }}
                    >
                      {/* Operating hours shading */}
                      {v.open_slot > 0 && (
                        <div
                          className="pointer-events-none absolute top-0 bottom-0 left-0 bg-surface-muted/70"
                          style={{ width: v.open_slot * SLOT_WIDTH }}
                        />
                      )}
                      {v.close_slot < TOTAL_SLOTS && (
                        <div
                          className="pointer-events-none absolute top-0 bottom-0 right-0 bg-surface-muted/70"
                          style={{ width: (TOTAL_SLOTS - v.close_slot) * SLOT_WIDTH }}
                        />
                      )}
                      {/* Vertical gridlines */}
                      {Array.from({ length: TOTAL_SLOTS }, (_, s) => (
                        <div
                          key={s}
                          className={cn(
                            "pointer-events-none absolute top-0 bottom-0 border-l",
                            s % 2 === 0 ? "border-border/80" : "border-border/35"
                          )}
                          style={{ left: s * SLOT_WIDTH }}
                        />
                      ))}

                      {/* Event Blocks */}
                      {rowEvents.map((ev) => {
                        const left = ev.start_slot * SLOT_WIDTH + 2;
                        const width = Math.max(ev.duration_slots * SLOT_WIDTH - 4, 60);
                        return (
                          <button
                            key={ev.id}
                            onClick={() => setSelectedEvent(ev)}
                            style={{ left, width }}
                            className={cn(
                              "absolute top-1.5 bottom-1.5 flex flex-col justify-between rounded border px-2 py-1 text-left shadow-subtle transition-all hover:z-10 hover:brightness-95",
                              STATUS_STYLE[ev.status] || STATUS_STYLE.scheduled,
                              ev.has_conflict && "ring-2 ring-crimson"
                            )}
                            title={`${ev.id}: ${ev.name} (${ev.start_time}–${ev.end_time}, ${ev.attendee_count} seats)`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center justify-between gap-1 text-[10px] font-mono opacity-80">
                                <span>{ev.id}</span>
                                <span className="truncate">{formatDuration(ev.duration_minutes)}</span>
                              </div>
                              <p className="truncate text-[11.5px] font-semibold leading-tight">
                                {ev.name}
                              </p>
                            </div>
                            <div className="flex items-center justify-between gap-1 text-[10px] opacity-85 tabular-nums">
                              <span className="truncate">{ev.attendee_count}p · {ev.assigned_volunteer_count}v</span>
                              {ev.has_conflict && <AlertTriangle className="h-3 w-3 shrink-0 text-crimson" />}
                            </div>
                          </button>
                        );
                      })}

                      {!v.available && rowEvents.length === 0 && (
                        <div className="flex h-full items-center px-4 text-[11.5px] text-crimson/80">
                          Venue unavailable: {v.unavailable_reason || "offline"}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Panel>

      {/* Cancelled Events on this Day */}
      {cancelledOnDay.length > 0 && (
        <Panel>
          <div className="border-b border-border px-4 py-2.5">
            <h3 className="text-[13px] font-semibold text-crimson">
              Cancelled Events on Day {day} ({cancelledOnDay.length})
            </h3>
            <p className="text-[11.5px] text-ink-muted">
              Removed by CP-SAT to respect hard budget, venue, speaker, or dependency constraints. Click to inspect reason.
            </p>
          </div>
          <div className="divide-y divide-border">
            {cancelledOnDay.map((ev) => (
              <button
                type="button"
                key={ev.id}
                onClick={() => setSelectedEvent(ev)}
                className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-left text-[12.5px] hover:bg-canvas/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy/40"
                aria-label={`View cancelled event details for ${ev.name}`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-ink-muted">{ev.id}</span>
                    <span className="font-medium text-ink line-through decoration-crimson/50">{ev.name}</span>
                    <PriorityBadge priority={ev.priority} />
                    <StatusBadge status={ev.status} />
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-ink-secondary">{ev.cancellation_reason || ev.decision_reason}</p>
                </div>
                <span className="font-mono text-[11.5px] text-ink-muted tabular-nums">
                  {ev.original_venue_id} · {slotToTime(ev.original_start_slot)} · {formatINR(ev.event_cost)}
                </span>
              </button>
            ))}
          </div>
        </Panel>
      )}

      <EventDetailSheet
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onMarkComplete={handleMarkComplete}
      />
    </div>
  );
}
