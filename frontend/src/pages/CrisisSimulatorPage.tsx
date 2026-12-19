import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  IndianRupee,
  MicOff,
  Play,
  RotateCcw,
  ShieldAlert,
  Undo2,
  Users,
  Wallet,
} from "lucide-react";
import { api } from "@/lib/api";
import type {
  ChangeLog,
  CrisisResponse,
  FestivalEvent,
  Speaker,
  Sponsor,
  Venue,
} from "@/types/festival";
import { formatINR } from "@/lib/format";
import {
  AlertBanner,
  Badge,
  Button,
  Input,
  LoadingState,
  PageHeader,
  Panel,
  PanelHeader,
  PriorityBadge,
  Select,
  StatusBadge,
} from "@/components/ui/primitives";

type CrisisType =
  | "speaker_cancel"
  | "venue_unavailable"
  | "two_venues_close"
  | "sponsor_withdraw"
  | "budget_reduction"
  | "volunteer_team_unavailable"
  | "event_delayed";

const CRISIS_OPTIONS: Array<{
  type: CrisisType;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { type: "speaker_cancel", label: "Speaker Cancels", desc: "Withdraw a confirmed guest speaker", icon: MicOff },
  { type: "venue_unavailable", label: "Venue Unavailable", desc: "Take one venue offline immediately", icon: Building2 },
  { type: "two_venues_close", label: "Two Venues Close", desc: "Simultaneous dual-venue shutdown", icon: Ban },
  { type: "sponsor_withdraw", label: "Sponsor Withdraws", desc: "Remove a sponsor's INR commitment", icon: Wallet },
  { type: "budget_reduction", label: "Budget Reduction", desc: "Apply an across-the-board budget cut", icon: IndianRupee },
  { type: "volunteer_team_unavailable", label: "Volunteer Team Offline", desc: "Mark an entire crew unavailable", icon: Users },
  { type: "event_delayed", label: "Event Delayed", desc: "Push an event start time forward", icon: Clock },
];

const VOLUNTEER_TEAMS = [
  "Stage Ops",
  "Tech Crew",
  "Logistics Core",
  "Hospitality Desk",
  "Registration & Help",
  "Media & Comms",
];

export function CrisisSimulatorPage({ onGlobalChange }: { onGlobalChange: () => void }) {
  const [speakers, setSpeakers] = useState<Speaker[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [events, setEvents] = useState<FestivalEvent[]>([]);
  const [latestLog, setLatestLog] = useState<ChangeLog | null>(null);
  const [lastResponse, setLastResponse] = useState<CrisisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [solving, setSolving] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);

  // Form state
  const [crisisType, setCrisisType] = useState<CrisisType>("venue_unavailable");
  const [speakerId, setSpeakerId] = useState("SPK-02");
  const [venueId, setVenueId] = useState("VEN-03");
  const [secondaryVenueId, setSecondaryVenueId] = useState("VEN-08");
  const [sponsorId, setSponsorId] = useState("SPN-02");
  const [budgetPct, setBudgetPct] = useState(30);
  const [volunteerTeam, setVolunteerTeam] = useState("Tech Crew");
  const [eventId, setEventId] = useState("EVT-06");
  const [delaySlots, setDelaySlots] = useState(2);
  const [reason, setReason] = useState("");
  const [cancelOnSpeakerLoss, setCancelOnSpeakerLoss] = useState(true);

  const loadAll = async () => {
    try {
      const [sp, vn, bd, ev, hist] = await Promise.all([
        api.getSpeakers(),
        api.getVenues(),
        api.getBudget(),
        api.getEvents(),
        api.getHistory(),
      ]);
      setSpeakers(sp);
      setVenues(vn);
      setSponsors(bd.sponsors);
      setEvents(ev);
      if (hist.length > 0) setLatestLog(hist[0]);
      else setLatestLog(null);
    } catch (e: any) {
      setActionMsg({ tone: "error", text: e.message || "Failed to load simulator state." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleRunDemo = async () => {
    setSolving(true);
    setActionMsg(null);
    try {
      const res = await api.runDemoCrisis();
      setLastResponse(res);
      setLatestLog(res.change_log);
      setActionMsg({
        tone: res.feasible ? "success" : "error",
        text: res.message,
      });
      await loadAll();
      onGlobalChange();
    } catch (e: any) {
      setActionMsg({ tone: "error", text: e.message || "Demo crisis failed." });
    } finally {
      setSolving(false);
    }
  };

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSolving(true);
    setActionMsg(null);
    try {
      const payload: Record<string, any> = {
        crisis_type: crisisType,
        reason: reason.trim() || undefined,
        cancel_on_speaker_loss: cancelOnSpeakerLoss,
      };
      if (crisisType === "speaker_cancel") payload.speaker_id = speakerId;
      if (crisisType === "venue_unavailable") payload.venue_id = venueId;
      if (crisisType === "two_venues_close") {
        payload.venue_id = venueId;
        payload.secondary_venue_id = secondaryVenueId;
      }
      if (crisisType === "sponsor_withdraw") payload.sponsor_id = sponsorId;
      if (crisisType === "budget_reduction") payload.budget_reduction_pct = Number(budgetPct);
      if (crisisType === "volunteer_team_unavailable") payload.volunteer_team = volunteerTeam;
      if (crisisType === "event_delayed") {
        payload.event_id = eventId;
        payload.delay_slots = Number(delaySlots);
      }

      const res = await api.simulateCrisis(payload);
      setLastResponse(res);
      setLatestLog(res.change_log);
      setReason("");
      setActionMsg({
        tone: res.feasible ? "success" : "error",
        text: res.message,
      });
      await loadAll();
      onGlobalChange();
    } catch (err: any) {
      setActionMsg({ tone: "error", text: err.message || "Crisis simulation failed." });
    } finally {
      setSolving(false);
    }
  };

  const handleUndo = async () => {
    setSolving(true);
    setActionMsg(null);
    try {
      const res = await api.undoCrisis();
      setLastResponse(null);
      setActionMsg({
        tone: "info",
        text: `Reverted crisis ${res.reverted_crisis_id} (${res.reverted_title}).`,
      });
      await loadAll();
      onGlobalChange();
    } catch (err: any) {
      setActionMsg({ tone: "error", text: err.message });
    } finally {
      setSolving(false);
    }
  };

  const handleReset = async () => {
    setSolving(true);
    setActionMsg(null);
    try {
      const res = await api.resetSimulation();
      setLastResponse(null);
      setLatestLog(null);
      setActionMsg({ tone: "info", text: res.message });
      await loadAll();
      onGlobalChange();
    } catch (err: any) {
      setActionMsg({ tone: "error", text: err.message });
    } finally {
      setSolving(false);
    }
  };

  if (loading) return <LoadingState label="Initializing OR-Tools crisis simulator…" />;

  const activeLog = lastResponse?.change_log || latestLog;
  const before = activeLog?.before_metrics || {};
  const after = activeLog?.after_metrics || {};
  const hasLog = Boolean(activeLog);
  const comp = lastResponse?.comparison || (hasLog
    ? {
        events_saved: after.active_events ?? 0,
        events_moved: activeLog!.changes.filter((c) => c.change_type === "moved").length,
        events_cancelled: activeLog!.changes.filter((c) => c.change_type === "cancelled").length,
        completed_preserved: after.completed_events ?? 0,
        budget_before: before.current_budget ?? 0,
        budget_after: after.current_budget ?? 0,
        spend_before: before.planned_spend ?? 0,
        spend_after: after.planned_spend ?? 0,
        budget_impact: activeLog!.total_budget_impact,
        newly_unassigned_volunteers: Math.max(0, (after.unassigned_volunteers ?? 0) - (before.unassigned_volunteers ?? 0)),
        venue_utilization_before: before.venue_utilization_pct ?? 0,
        venue_utilization_after: after.venue_utilization_pct ?? 0,
        conflicts_resolved: Math.max(0, (before.total_conflicts ?? 0) - (after.total_conflicts ?? 0)),
      }
    : null);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Deterministic Solver · Google OR-Tools CP-SAT"
        title="Crisis Simulator"
        description="Trigger single or sequential operational disruptions. Every recalculation runs CP-SAT while locking completed events, enforcing hard constraints, and logging every decision."
        actions={
          <>
            <Button
              variant="outline"
              onClick={handleUndo}
              disabled={!latestLog?.can_undo || solving}
            >
              <Undo2 className="h-3.5 w-3.5" /> Undo Last
            </Button>
            <Button variant="danger" onClick={handleReset} disabled={solving}>
              <RotateCcw className="h-3.5 w-3.5" /> RESET SIMULATION
            </Button>
          </>
        }
      />

      {/* Featured Required Demo Scenario Banner */}
      <Panel className="border-navy/25 bg-navy-soft/45 p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2">
              <Badge tone="navy">Required Demo Scenario</Badge>
              <span className="font-mono text-[11px] text-navy/80">
                ₹5,00,000 → ₹3,50,000 (-30%) + VEN-03 Closed
              </span>
            </div>
            <h2 className="mt-1.5 text-[15px] font-semibold text-ink">
              Budget Drop (-30%) &amp; Innovation Hall Closure Affecting 200-Attendee Workshop
            </h2>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-secondary">
              Executes the genuine OR-Tools CP-SAT solver: drops the budget to ₹3,50,000, takes Innovation Hall
              (cap 240) offline so <strong>EVT-11 (200 attendees)</strong> loses its venue, automatically rejects{" "}
              <strong>Venue A (Seminar Room A, cap 120)</strong>, evaluates{" "}
              <strong>Venue B (Lecture Theatre B, cap 220)</strong> on cost and availability, and preserves all
              completed events.
            </p>
          </div>
          <Button variant="primary" size="lg" loading={solving} onClick={handleRunDemo}>
            <Play className="h-4 w-4" /> Run Demo Crisis
          </Button>
        </div>
      </Panel>

      {actionMsg && (
        <AlertBanner
          tone={actionMsg.tone}
          title={
            actionMsg.tone === "success"
              ? `Solver completed · ${activeLog?.solver_status || "OPTIMAL"} (${activeLog?.solver_runtime_ms || 0} ms)`
              : actionMsg.tone === "error"
              ? "Constraint alert / Infeasible scenario"
              : "Simulation updated"
          }
        >
          <p>{actionMsg.text}</p>
          {lastResponse && !lastResponse.feasible && lastResponse.change_log.suggestions.length > 0 && (
            <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[12px]">
              {lastResponse.change_log.suggestions.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          )}
        </AlertBanner>
      )}

      {/* Main Split: Trigger Form + Latest Solver Result */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Crisis Picker & Parameters */}
        <Panel className="lg:col-span-5">
          <PanelHeader
            title="Trigger Custom Crisis"
            description="Select a scenario to stack onto the current festival state."
          />
          <form onSubmit={handleSimulate} className="space-y-4 p-4 text-[12.5px]">
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {CRISIS_OPTIONS.map(({ type, label, desc, icon: Icon }) => {
                const selected = crisisType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setCrisisType(type)}
                    className={`flex items-start gap-2 rounded-md border p-2.5 text-left transition-colors ${
                      selected
                        ? "border-navy bg-navy-soft/60 text-ink"
                        : "border-border bg-surface text-ink-secondary hover:bg-canvas"
                    }`}
                  >
                    <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${selected ? "text-navy" : "text-ink-muted"}`} />
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold leading-tight">{label}</p>
                      <p className="mt-0.5 text-[10.5px] leading-snug text-ink-muted">{desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Dynamic Parameters */}
            <div className="space-y-3 rounded-md border border-border bg-canvas/50 p-3">
              {crisisType === "speaker_cancel" && (
                <>
                  <div>
                    <label className="mb-1 block font-medium text-ink-secondary">Speaker</label>
                    <Select className="w-full" value={speakerId} onChange={(e) => setSpeakerId(e.target.value)}>
                      {speakers.filter((s) => s.available).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.id} · {s.name} ({s.organization})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <label className="flex items-center gap-2 text-[12px] text-ink-secondary">
                    <input
                      type="checkbox"
                      checked={cancelOnSpeakerLoss}
                      onChange={(e) => setCancelOnSpeakerLoss(e.target.checked)}
                      className="rounded border-border"
                    />
                    Cancel affected event (uncheck to hold slot as At Risk)
                  </label>
                </>
              )}

              {(crisisType === "venue_unavailable" || crisisType === "two_venues_close") && (
                <div>
                  <label className="mb-1 block font-medium text-ink-secondary">Primary Venue to Close</label>
                  <Select className="w-full" value={venueId} onChange={(e) => setVenueId(e.target.value)}>
                    {venues.filter((v) => v.available).map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.id} · {v.name} (cap {v.capacity})
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {crisisType === "two_venues_close" && (
                <div>
                  <label className="mb-1 block font-medium text-ink-secondary">Secondary Venue to Close</label>
                  <Select
                    className="w-full"
                    value={secondaryVenueId}
                    onChange={(e) => setSecondaryVenueId(e.target.value)}
                  >
                    {venues.filter((v) => v.available && v.id !== venueId).map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.id} · {v.name} (cap {v.capacity})
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {crisisType === "sponsor_withdraw" && (
                <div>
                  <label className="mb-1 block font-medium text-ink-secondary">Sponsor</label>
                  <Select className="w-full" value={sponsorId} onChange={(e) => setSponsorId(e.target.value)}>
                    {sponsors.filter((s) => s.status === "confirmed").map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.id} · {s.name} ({formatINR(s.contribution)})
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {crisisType === "budget_reduction" && (
                <div>
                  <label className="mb-1 block font-medium text-ink-secondary">
                    Budget Reduction (%) — currently {budgetPct}%
                  </label>
                  <Input
                    type="range"
                    min={5}
                    max={50}
                    step={5}
                    value={budgetPct}
                    onChange={(e) => setBudgetPct(Number(e.target.value))}
                    className="px-0"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-ink-muted font-mono">
                    <span>5%</span>
                    <span>30% (Demo)</span>
                    <span>50%</span>
                  </div>
                </div>
              )}

              {crisisType === "volunteer_team_unavailable" && (
                <div>
                  <label className="mb-1 block font-medium text-ink-secondary">Volunteer Team</label>
                  <Select
                    className="w-full"
                    value={volunteerTeam}
                    onChange={(e) => setVolunteerTeam(e.target.value)}
                  >
                    {VOLUNTEER_TEAMS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </Select>
                </div>
              )}

              {crisisType === "event_delayed" && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block font-medium text-ink-secondary">Event</label>
                    <Select className="w-full" value={eventId} onChange={(e) => setEventId(e.target.value)}>
                      {events
                        .filter((e) => !e.is_locked && e.status !== "cancelled")
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.id} · {e.name}
                          </option>
                        ))}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-ink-secondary">Delay Duration</label>
                    <Select
                      className="w-full"
                      value={delaySlots}
                      onChange={(e) => setDelaySlots(Number(e.target.value))}
                    >
                      <option value={1}>+30 min</option>
                      <option value={2}>+1 hour</option>
                      <option value={3}>+1.5 hours</option>
                      <option value={4}>+2 hours</option>
                    </Select>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block font-medium text-ink-secondary">Reason / Incident Note</label>
                <Input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Optional operational note recorded in change log"
                />
              </div>
            </div>

            <Button type="submit" variant="primary" className="w-full" loading={solving}>
              <ShieldAlert className="h-4 w-4" /> Trigger Crisis &amp; Recalculate Schedule
            </Button>
          </form>
        </Panel>

        {/* BEFORE vs AFTER Comparison Panel */}
        <div className="space-y-4 lg:col-span-7">
          {!activeLog || !comp ? (
            <Panel className="flex h-full min-h-[340px] flex-col items-center justify-center p-8 text-center">
              <ShieldAlert className="h-8 w-8 text-ink-muted/60" />
              <h3 className="mt-3 text-[15px] font-semibold text-ink">Ready for Crisis Simulation</h3>
              <p className="mt-1 max-w-md text-[12.5px] text-ink-muted">
                No crisis has been applied to the baseline festival plan yet. Click{" "}
                <strong>Run Demo Crisis</strong> above or configure a custom disruption on the left to
                view BEFORE vs AFTER metrics and solver decision logs.
              </p>
            </Panel>
          ) : (
            <>
              <Panel>
                <PanelHeader
                  title="BEFORE vs AFTER Comparison"
                  description={`${activeLog.crisis_id} · ${activeLog.crisis_title}`}
                  actions={
                    <Badge tone={activeLog.status === "applied" ? "forest" : activeLog.status === "infeasible" ? "crimson" : "neutral"}>
                      {activeLog.solver_status} · {activeLog.solver_runtime_ms} ms
                    </Badge>
                  }
                />
                <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
                  <div className="bg-surface p-3.5">
                    <p className="text-[11px] text-ink-muted">Events Saved</p>
                    <p className="mt-1 text-[20px] font-semibold tabular-nums text-forest">
                      {comp.events_saved}
                    </p>
                    <p className="text-[10.5px] text-ink-muted">{comp.completed_preserved} completed locked</p>
                  </div>
                  <div className="bg-surface p-3.5">
                    <p className="text-[11px] text-ink-muted">Events Moved</p>
                    <p className="mt-1 text-[20px] font-semibold tabular-nums text-amber">
                      {comp.events_moved}
                    </p>
                    <p className="text-[10.5px] text-ink-muted">Reassigned/shifted</p>
                  </div>
                  <div className="bg-surface p-3.5">
                    <p className="text-[11px] text-ink-muted">Events Cancelled</p>
                    <p className={`mt-1 text-[20px] font-semibold tabular-nums ${comp.events_cancelled > 0 ? "text-crimson" : "text-ink"}`}>
                      {comp.events_cancelled}
                    </p>
                    <p className="text-[10.5px] text-ink-muted">Only if infeasible</p>
                  </div>
                  <div className="bg-surface p-3.5">
                    <p className="text-[11px] text-ink-muted">Conflicts Resolved</p>
                    <p className="mt-1 text-[20px] font-semibold tabular-nums text-navy">
                      {comp.conflicts_resolved}
                    </p>
                    <p className="text-[10.5px] text-ink-muted">Post-solve: {after.total_conflicts ?? 0}</p>
                  </div>
                </div>

                <div className="divide-y divide-border border-t border-border text-[12.5px]">
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-ink-secondary">Budget Cap</span>
                    <span className="font-mono tabular-nums text-ink">
                      {formatINR(comp.budget_before)} <ArrowRight className="mx-1 inline h-3 w-3 text-ink-muted" />{" "}
                      <strong>{formatINR(comp.budget_after)}</strong>
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-ink-secondary">Planned Expenditure</span>
                    <span className="font-mono tabular-nums text-ink">
                      {formatINR(comp.spend_before)} <ArrowRight className="mx-1 inline h-3 w-3 text-ink-muted" />{" "}
                      <strong>{formatINR(comp.spend_after)}</strong>{" "}
                      <span className={comp.budget_impact <= 0 ? "text-forest" : "text-crimson"}>
                        ({comp.budget_impact > 0 ? "+" : ""}{formatINR(comp.budget_impact)})
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-ink-secondary">Newly Unassigned Volunteers</span>
                    <span className="font-mono tabular-nums text-ink">
                      +{comp.newly_unassigned_volunteers} ({before.unassigned_volunteers ?? 0} → {after.unassigned_volunteers ?? 0})
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-ink-secondary">Overall Venue Utilization</span>
                    <span className="font-mono tabular-nums text-ink">
                      {comp.venue_utilization_before}% <ArrowRight className="mx-1 inline h-3 w-3 text-ink-muted" />{" "}
                      <strong>{comp.venue_utilization_after}%</strong>
                    </span>
                  </div>
                </div>
              </Panel>

              {/* Venue Evaluation Trace (Crucial for Demo Case!) */}
              {activeLog.venue_evaluations.length > 0 && (
                <Panel className="overflow-hidden">
                  <PanelHeader
                    title="Replacement Venue Evaluation Trace"
                    description="Genuine CP-SAT candidate check explaining why smaller or incompatible venues were rejected."
                  />
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[12px]">
                      <thead className="border-b border-border bg-canvas/70 text-[10.5px] font-medium uppercase tracking-wider text-ink-muted">
                        <tr>
                          <th className="px-4 py-2">Venue</th>
                          <th className="px-2 py-2 text-right">Cap</th>
                          <th className="px-2 py-2 text-right">Setup</th>
                          <th className="px-2 py-2">Verdict</th>
                          <th className="px-3 py-2">Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {activeLog.venue_evaluations.map((ev) => (
                          <tr
                            key={ev.venue_id}
                            className={
                              ev.verdict === "SELECTED"
                                ? "bg-forest-soft/45"
                                : ev.venue_id === "VEN-04"
                                ? "bg-crimson-soft/30"
                                : ""
                            }
                          >
                            <td className="whitespace-nowrap px-4 py-2">
                              <span className="font-mono text-[11px] text-ink-muted mr-1.5">{ev.venue_id}</span>
                              <span className="font-medium text-ink">{ev.venue_name}</span>
                            </td>
                            <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">{ev.capacity}</td>
                            <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">{formatINR(ev.setup_cost)}</td>
                            <td className="whitespace-nowrap px-2 py-2">
                              <Badge
                                tone={
                                  ev.verdict === "SELECTED"
                                    ? "forest"
                                    : ev.verdict === "FEASIBLE_ALT"
                                    ? "navy"
                                    : "crimson"
                                }
                              >
                                {ev.verdict === "SELECTED" && <CheckCircle2 className="h-2.5 w-2.5" />}
                                {ev.verdict}
                              </Badge>
                            </td>
                            <td className="px-3 py-2 text-ink-secondary">{ev.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Panel>
              )}
            </>
          )}
        </div>
      </div>

      {/* Detailed Decision Change Log Table */}
      {activeLog && activeLog.changes.length > 0 && (
        <Panel className="overflow-hidden">
          <PanelHeader
            title={`Schedule Revisions (${activeLog.changes.length} events changed)`}
            description={activeLog.explanation}
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-border bg-canvas/70 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5">Event</th>
                  <th className="px-3 py-2.5">Priority</th>
                  <th className="px-3 py-2.5">Previous Assignment</th>
                  <th className="px-3 py-2.5">New Assignment</th>
                  <th className="px-3 py-2.5 text-right">Budget Δ</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Decision Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {activeLog.changes.map((ch) => (
                  <tr key={ch.event_id}>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <span className="font-mono text-[11px] text-ink-muted mr-1.5">{ch.event_id}</span>
                      <span className="font-medium text-ink">{ch.event_name}</span>
                      <span className="block text-[11px] text-ink-muted">{ch.attendee_count} attendees</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <PriorityBadge priority={ch.priority} />
                    </td>
                    <td className="px-3 py-2.5 text-[12px] text-ink-secondary">{ch.previous_assignment}</td>
                    <td className="px-3 py-2.5 text-[12px] font-medium text-ink">{ch.new_assignment}</td>
                    <td
                      className={`whitespace-nowrap px-3 py-2.5 text-right font-mono text-[12px] tabular-nums ${
                        ch.budget_impact < 0 ? "text-forest" : ch.budget_impact > 0 ? "text-crimson" : "text-ink-muted"
                      }`}
                    >
                      {ch.budget_impact > 0 ? "+" : ""}
                      {formatINR(ch.budget_impact)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <StatusBadge status={ch.status} />
                    </td>
                    <td className="min-w-[240px] px-3 py-2.5 text-[12px] text-ink-secondary">{ch.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
