import { useEffect, useRef } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  GitBranch,
  IndianRupee,
  Lock,
  MapPin,
  Mic,
  Users,
  X,
} from "lucide-react";
import type { FestivalEvent } from "@/types/festival";
import { formatDuration, formatINR } from "@/lib/format";
import { AlertBanner, Badge, Button, PriorityBadge, StatusBadge } from "@/components/ui/primitives";

export function EventDetailSheet({
  event,
  onClose,
  onMarkComplete,
}: {
  event: FestivalEvent | null;
  onClose: () => void;
  onMarkComplete?: (eventId: string) => void;
}) {
  const sheetRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!event) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.key === "Escape") {
        keyboardEvent.preventDefault();
        onCloseRef.current();
        return;
      }
      if (keyboardEvent.key !== "Tab" || !sheetRef.current) return;
      const focusable = sheetRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (keyboardEvent.shiftKey && document.activeElement === first) {
        keyboardEvent.preventDefault();
        last.focus();
      } else if (!keyboardEvent.shiftKey && document.activeElement === last) {
        keyboardEvent.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, [event?.id]);

  if (!event) return null;

  const movedVenue = event.original_venue_id && event.assigned_venue_id !== event.original_venue_id;
  const movedTime = event.day !== event.original_day || event.start_slot !== event.original_start_slot;
  const capacityPct = event.assigned_venue_capacity
    ? Math.round((event.attendee_count / event.assigned_venue_capacity) * 100)
    : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-ink/25" aria-hidden="true" onClick={onClose} />
      <aside
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-detail-title"
        className="relative z-10 flex h-full w-full min-w-0 max-w-[460px] flex-col border-l border-border bg-surface shadow-panel"
      >
        {/* Top bar */}
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[11.5px] font-medium text-ink-muted">{event.id}</span>
              <StatusBadge status={event.status} />
              <PriorityBadge priority={event.priority} />
              {event.is_locked && (
                <Badge tone="neutral">
                  <Lock className="h-2.5 w-2.5" /> Locked
                </Badge>
              )}
              {event.is_demo_target && <Badge tone="navy">Demo Target</Badge>}
            </div>
            <h2 id="event-detail-title" className="mt-2 font-display text-[20px] font-medium leading-snug text-ink">
              {event.name}
            </h2>
            <p className="mt-0.5 text-[12px] text-ink-muted">{event.category}</p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded text-ink-muted hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40"
            aria-label="Close panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-[13px]">
          {event.has_conflict && (
            <AlertBanner tone="error" title="Constraint conflict detected">
              <ul className="list-disc space-y-0.5 pl-4">
                {event.conflict_reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </AlertBanner>
          )}

          {event.status === "cancelled" && event.cancellation_reason && (
            <AlertBanner tone="error" title="Event cancelled">
              {event.cancellation_reason}
            </AlertBanner>
          )}

          <p className="leading-relaxed text-ink-secondary">{event.description}</p>

          {/* Schedule & Venue */}
          <div className="rounded-md border border-border bg-canvas/60 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[12px] text-ink-muted">
                <Calendar className="h-3.5 w-3.5" /> Schedule
              </span>
              <span className="font-medium tabular-nums text-ink">
                Day {event.day} · {event.start_time}–{event.end_time} ({formatDuration(event.duration_minutes)})
              </span>
            </div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[12px] text-ink-muted">
                <MapPin className="h-3.5 w-3.5" /> Venue
              </span>
              <div className="text-right">
                {event.assigned_venue_id ? (
                  <>
                    <p className="font-medium text-ink">
                      {event.assigned_venue_name} <span className="font-mono text-[11px] text-ink-muted">({event.assigned_venue_id})</span>
                    </p>
                    <p className="text-[11.5px] text-ink-muted tabular-nums">
                      {event.attendee_count} / {event.assigned_venue_capacity} seats ({capacityPct}% fit)
                    </p>
                  </>
                ) : (
                  <p className="font-medium text-crimson">Unassigned</p>
                )}
              </div>
            </div>
            {(movedVenue || movedTime) && (
              <div className="border-t border-border pt-2 text-[11.5px] text-amber">
                <span className="font-medium">Original assignment:</span>{" "}
                {event.original_venue_name} ({event.original_venue_id}) · Day {event.original_day} {event.original_start_time}
                <ArrowRight className="mx-1 inline h-3 w-3" />
                {event.status === "cancelled" ? "Cancelled" : `Day ${event.day} ${event.start_time}`}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
              <span className="flex items-center gap-1.5 text-[12px] text-ink-muted">
                <IndianRupee className="h-3.5 w-3.5" /> Total Cost
              </span>
              <span className="font-medium tabular-nums text-ink">
                {formatINR(event.total_cost)}
                <span className="ml-1.5 text-[11px] font-normal text-ink-muted">
                  (event {formatINR(event.event_cost)} + venue {formatINR(event.venue_setup_cost)})
                </span>
              </span>
            </div>
          </div>

          {/* Speaker & Dependency */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="rounded-md border border-border p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                <Mic className="h-3 w-3" /> Speaker
              </p>
              {event.speaker_name ? (
                <div className="mt-1.5">
                  <p className="text-[12.5px] font-medium text-ink">{event.speaker_name}</p>
                  <p className="text-[11.5px] text-ink-muted">{event.speaker_org}</p>
                  {!event.speaker_available && (
                    <Badge tone="crimson" className="mt-1.5">Cancelled</Badge>
                  )}
                </div>
              ) : (
                <p className="mt-1.5 text-[12px] text-ink-muted">No external speaker</p>
              )}
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                <GitBranch className="h-3 w-3" /> Prerequisite
              </p>
              {event.dependency_event_id ? (
                <div className="mt-1.5">
                  <p className="font-mono text-[11.5px] font-medium text-navy">{event.dependency_event_id}</p>
                  <p className="text-[11.5px] text-ink-secondary">{event.dependency_event_name}</p>
                </div>
              ) : (
                <p className="mt-1.5 text-[12px] text-ink-muted">None (independent)</p>
              )}
            </div>
          </div>

          {/* Decision Explanation */}
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-ink-muted">
              <Clock className="h-3 w-3" /> Planner Decision Note
            </p>
            <div className="rounded-md border border-border bg-surface-muted/50 px-3 py-2.5 text-[12.5px] leading-relaxed text-ink-secondary">
              {event.decision_reason}
            </div>
          </div>

          {/* Assigned Volunteers */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-ink-muted">
                <Users className="h-3 w-3" /> Assigned Volunteers
              </p>
              <span className="text-[11.5px] font-medium tabular-nums text-ink-secondary">
                {event.assigned_volunteer_count} / {event.min_volunteers} min required
              </span>
            </div>
            <div className="mb-2 flex flex-wrap gap-1">
              {event.required_skills.map((sk) => (
                <Badge key={sk} tone="neutral">{sk}</Badge>
              ))}
            </div>
            {event.volunteers.length === 0 ? (
              <p className="rounded-md border border-dashed border-border px-3 py-3 text-center text-[12px] text-ink-muted">
                No volunteers currently assigned.
              </p>
            ) : (
              <div className="divide-y divide-border rounded-md border border-border">
                {event.volunteers.map((v) => (
                  <div key={v.id} className="flex items-center justify-between px-3 py-2 text-[12.5px]">
                    <div>
                      <p className="font-medium text-ink">
                        {v.name}{" "}
                        <span className="font-mono text-[10.5px] text-ink-muted">{v.id}</span>
                      </p>
                      <p className="text-[11px] text-ink-muted">{v.team}</p>
                    </div>
                    <Badge tone="navy">{v.assigned_role}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-canvas/50 px-4 py-3 sm:px-5">
          <div className="text-[11.5px] text-ink-muted">
            {event.is_locked ? (
              <span className="flex items-center gap-1 text-forest">
                <CheckCircle2 className="h-3.5 w-3.5" /> Immutable record
              </span>
            ) : event.delay_slots > 0 ? (
              <span className="flex items-center gap-1 text-amber">
                <AlertTriangle className="h-3.5 w-3.5" /> Delayed +{event.delay_slots * 30}m
              </span>
            ) : (
              "Editable upcoming event"
            )}
          </div>
          <div className="flex items-center gap-2">
            {!event.is_locked && event.status !== "cancelled" && onMarkComplete && (
              <Button variant="forest" size="sm" className="min-h-10" onClick={() => onMarkComplete(event.id)}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Mark Complete
              </Button>
            )}
            <Button variant="outline" size="sm" className="min-h-10" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </aside>
    </div>
  );
}
