import React, { useEffect, useMemo, useState } from "react";
import { Lock, Plus, Search } from "lucide-react";
import { api } from "@/lib/api";
import type { FestivalEvent, Speaker, Venue } from "@/types/festival";
import { formatDuration, formatINR, slotToTime } from "@/lib/format";
import {
  AlertBanner,
  Button,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Panel,
  PriorityBadge,
  Select,
  StatusBadge,
} from "@/components/ui/primitives";
import { EventDetailSheet } from "@/components/EventDetailSheet";

export function EventsPage({ onGlobalChange }: { onGlobalChange: () => void }) {
  const [events, setEvents] = useState<FestivalEvent[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [speakers, setSpeakers] = useState<Speaker[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [priority, setPriority] = useState("all");
  const [status, setStatus] = useState("all");
  const [selectedEvent, setSelectedEvent] = useState<FestivalEvent | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // New event form state
  const [form, setForm] = useState({
    name: "",
    category: "Workshop",
    description: "",
    priority: "medium" as const,
    day: 1 as 1 | 2,
    start_slot: 14,
    duration_slots: 2,
    attendee_count: 60,
    min_volunteers: 2,
    event_cost: 6000,
    assigned_venue_id: "VEN-04",
    speaker_id: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = async () => {
    try {
      setError(null);
      const [ev, vn, sp] = await Promise.all([api.getEvents(), api.getVenues(), api.getSpeakers()]);
      setEvents(ev);
      setVenues(vn);
      setSpeakers(sp);
    } catch (e: any) {
      setError(e.message || "Failed to load events.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return events.filter((e) => {
      if (priority !== "all" && e.priority !== priority) return false;
      if (status !== "all" && e.status !== status) return false;
      if (
        q &&
        !e.name.toLowerCase().includes(q) &&
        !e.id.toLowerCase().includes(q) &&
        !(e.assigned_venue_name || "").toLowerCase().includes(q) &&
        !(e.speaker_name || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [events, search, priority, status]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      await api.createEvent({
        ...form,
        speaker_id: form.speaker_id || null,
        required_skills: ["Logistics"],
      });
      setCreateOpen(false);
      setForm({ ...form, name: "", description: "" });
      await load();
      onGlobalChange();
    } catch (err: any) {
      setFormError(err.message || "Could not create event.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkComplete = async (eventId: string) => {
    try {
      await api.updateEvent(eventId, { status: "completed" });
      await load();
      onGlobalChange();
      setSelectedEvent(null);
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) return <LoadingState label="Loading festival events…" />;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Master Program Registry"
        title="Events"
        description={`${events.length} total sessions across 2 days with full speaker, staffing, dependency, and INR cost metadata.`}
        actions={
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Add Event
          </Button>
        }
      />

      {error && <AlertBanner tone="error">{error}</AlertBanner>}

      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-ink-muted" />
            <Input
              className="pl-8"
              placeholder="Search by ID, name, venue, or speaker…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="all">All priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="completed">Completed</option>
            <option value="scheduled">Scheduled</option>
            <option value="moved">Moved</option>
            <option value="at_risk">At Risk</option>
            <option value="cancelled">Cancelled</option>
          </Select>
          <span className="ml-auto text-[12px] text-ink-muted tabular-nums">
            Showing {filtered.length} of {events.length}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead className="border-b border-border bg-canvas/70 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-2.5">ID</th>
                <th className="px-3 py-2.5">Event</th>
                <th className="px-3 py-2.5">Schedule</th>
                <th className="px-3 py-2.5">Venue</th>
                <th className="px-3 py-2.5">Priority</th>
                <th className="px-3 py-2.5 text-right">Seats</th>
                <th className="px-3 py-2.5 text-right">Staff</th>
                <th className="px-3 py-2.5 text-right">Total Cost</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((ev) => (
                <tr
                  key={ev.id}
                  className="transition-colors hover:bg-canvas/70"
                >
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11.5px] text-ink-muted">
                    <span className="inline-flex items-center gap-1">
                      {ev.is_locked && <Lock className="h-3 w-3 text-forest" />}
                      {ev.id}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedEvent(ev)}
                      className="text-left font-medium text-ink hover:text-navy focus-visible:outline-none focus-visible:underline"
                      aria-label={`View details for ${ev.name}`}
                    >
                      {ev.name}
                    </button>
                    <p className="text-[11px] text-ink-muted">
                      {ev.category}
                      {ev.speaker_name ? ` · ${ev.speaker_name}` : ""}
                      {ev.dependency_event_id ? ` · After ${ev.dependency_event_id}` : ""}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11.5px] text-ink-secondary tabular-nums">
                    D{ev.day} · {ev.start_time}–{ev.end_time}
                    <span className="block font-sans text-[10.5px] text-ink-muted">
                      {formatDuration(ev.duration_minutes)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink-secondary">
                    {ev.assigned_venue_name || <span className="text-ink-muted">—</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <PriorityBadge priority={ev.priority} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-ink-secondary">
                    {ev.attendee_count}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-ink-secondary">
                    {ev.assigned_volunteer_count}/{ev.min_volunteers}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums text-ink">
                    {ev.status === "cancelled" ? (
                      <span className="text-ink-muted line-through">{formatINR(ev.event_cost)}</span>
                    ) : (
                      formatINR(ev.total_cost)
                    )}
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

      {/* Add Event Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Schedule New Event"
        description="Backend validation enforces venue capacity and prevents double-booking."
      >
        <form onSubmit={handleCreate} className="space-y-3 text-[12.5px]">
          {formError && <AlertBanner tone="error">{formError}</AlertBanner>}
          <div>
            <label className="mb-1 block font-medium text-ink-secondary">Event Name</label>
            <Input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g., Systems Observability Lightning Talks"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-ink-secondary">Category</label>
              <Select
                className="w-full"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {["Workshop", "Keynote", "Competition", "Exhibition", "Cultural", "Literary", "Networking"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink-secondary">Priority</label>
              <Select
                className="w-full"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as any })}
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-medium text-ink-secondary">Day</label>
              <Select
                className="w-full"
                value={form.day}
                onChange={(e) => setForm({ ...form, day: Number(e.target.value) as 1 | 2 })}
              >
                <option value={1}>Day 1</option>
                <option value={2}>Day 2</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink-secondary">Start Time</label>
              <Select
                className="w-full"
                value={form.start_slot}
                onChange={(e) => setForm({ ...form, start_slot: Number(e.target.value) })}
              >
                {Array.from({ length: 22 }, (_, i) => (
                  <option key={i} value={i}>{slotToTime(i)}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink-secondary">Duration</label>
              <Select
                className="w-full"
                value={form.duration_slots}
                onChange={(e) => setForm({ ...form, duration_slots: Number(e.target.value) })}
              >
                <option value={1}>30 min</option>
                <option value={2}>1 hr</option>
                <option value={3}>1.5 hr</option>
                <option value={4}>2 hr</option>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-medium text-ink-secondary">Attendees</label>
              <Input
                type="number"
                min={10}
                max={1000}
                value={form.attendee_count}
                onChange={(e) => setForm({ ...form, attendee_count: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink-secondary">Min Staff</label>
              <Input
                type="number"
                min={1}
                max={10}
                value={form.min_volunteers}
                onChange={(e) => setForm({ ...form, min_volunteers: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink-secondary">Cost (INR)</label>
              <Input
                type="number"
                min={0}
                step={500}
                value={form.event_cost}
                onChange={(e) => setForm({ ...form, event_cost: Number(e.target.value) })}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-ink-secondary">Venue</label>
              <Select
                className="w-full"
                value={form.assigned_venue_id}
                onChange={(e) => setForm({ ...form, assigned_venue_id: e.target.value })}
              >
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} (cap {v.capacity})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink-secondary">Speaker (Optional)</label>
              <Select
                className="w-full"
                value={form.speaker_id}
                onChange={(e) => setForm({ ...form, speaker_id: e.target.value })}
              >
                <option value="">None</option>
                {speakers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </Select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Create Event
            </Button>
          </div>
        </form>
      </Modal>

      <EventDetailSheet
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onMarkComplete={handleMarkComplete}
      />
    </div>
  );
}
