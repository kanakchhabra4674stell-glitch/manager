"""Deterministic constraint-based planning engine using Google OR-Tools CP-SAT.

Clearly separates HARD CONSTRAINTS (never violated) from SOFT PREFERENCES
(weighted optimization objective).

Hard constraints:
  1. Completed/locked events remain fixed at their venue, day, and start slot.
  2. Venue capacity >= event attendee requirement.
  3. Venue must be available and match event's allowed venue types.
  4. Event must fit completely inside the assigned venue's operating hours.
  5. No overlapping bookings for the same venue on the same day.
  6. Speaker must be available (when speaker cancellation policy cancels event)
     and no overlapping assignments for the same speaker on the same day.
  7. Event dependencies: prerequisite must be active and finish before dependent starts.
  8. Event time bounds (allowed_days, earliest_start_slot + delay_slots, latest_end_slot).
  9. Total planned expenditure (event_cost + venue.setup_cost) <= current_budget.
 10. Exact volunteer assignment: available, shift covers event, max hours/day respected,
     no volunteer double-booking, and event min_volunteers strictly met.

Soft optimization objective (weighted sum, maximized):
  1. Maximize active (completed/scheduled) events.
  2. Maximize preservation of high-priority events (priority_score: 10=critical, 5=high, 2=medium, 1=low).
  3. Maximize schedule stability (keep original/previous venue, day, and start time).
  4. Maximize venue utilization fit (prefer right-sized venues over oversized halls).
  5. Maximize budget efficiency (tie-break toward lower-cost feasible options).
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any, Optional

from ortools.sat.python import cp_model


@dataclass
class SolverWeights:
    completed: int = 500
    priority: int = 500
    stability: int = 60
    venue_fit: int = 10
    budget_efficiency: int = 1


@dataclass
class SolverVenue:
    id: str
    name: str
    venue_type: str
    capacity: int
    open_slot: int
    close_slot: int
    available: bool
    unavailable_reason: Optional[str]
    setup_cost: int


@dataclass
class SolverSpeaker:
    id: str
    name: str
    available: bool
    unavailable_reason: Optional[str]
    available_days: list[int]
    available_start_slot: int
    available_end_slot: int


@dataclass
class SolverVolunteer:
    id: str
    name: str
    team: str
    skills: list[str]
    available: bool
    available_days: list[int]
    shift_start_slot: int
    shift_end_slot: int
    max_hours_per_day: int


@dataclass
class SolverEvent:
    id: str
    name: str
    priority: str
    priority_score: int
    status: str
    day: int
    start_slot: int
    duration_slots: int
    attendee_count: int
    required_skills: list[str]
    allowed_venue_types: list[str]
    min_volunteers: int
    event_cost: int
    speaker_id: Optional[str]
    dependency_event_id: Optional[str]
    allowed_days: list[int]
    earliest_start_slot: int
    latest_end_slot: int
    assigned_venue_id: Optional[str]
    is_locked: bool
    delay_slots: int = 0
    existing_volunteer_ids: list[str] = field(default_factory=list)


@dataclass
class EventSolution:
    event_id: str
    active: bool
    status: str
    venue_id: Optional[str]
    day: int
    start_slot: int
    volunteer_ids: list[str]
    reason: str
    cancellation_reason: Optional[str] = None
    moved: bool = False


@dataclass
class SolverResult:
    feasible: bool
    status: str  # OPTIMAL | FEASIBLE | INFEASIBLE | MODEL_INVALID
    runtime_ms: int
    total_cost: int
    remaining_budget: int
    event_solutions: dict[str, EventSolution]
    unassigned_volunteer_ids: list[str]
    constraint_violations: list[str]
    venue_evaluations: dict[str, list[dict[str, Any]]]
    suggestions: list[str]
    explanation: str


def _slot_str(slot: int, day_start_hour: int = 9, slot_minutes: int = 30) -> str:
    mins = day_start_hour * 60 + slot * slot_minutes
    return f"{mins // 60:02d}:{mins % 60:02d}"


def _format_inr(amount: int) -> str:
    sign = "-" if amount < 0 else ""
    s = str(abs(int(amount)))
    if len(s) <= 3:
        return f"{sign}₹{s}"
    last3 = s[-3:]
    rest = s[:-3]
    groups = []
    while len(rest) > 2:
        groups.append(rest[-2:])
        rest = rest[:-2]
    if rest:
        groups.append(rest)
    groups.reverse()
    return f"{sign}₹{','.join(groups)},{last3}"


def _event_venue_compatible(ev: SolverEvent, v: SolverVenue) -> tuple[bool, str]:
    if not v.available:
        reason = v.unavailable_reason or "marked unavailable"
        return False, f"Venue unavailable ({reason})"
    if v.capacity < ev.attendee_count:
        return (
            False,
            f"Capacity {v.capacity} is below required {ev.attendee_count} attendees (shortfall of {ev.attendee_count - v.capacity} seats).",
        )
    if ev.allowed_venue_types and v.venue_type not in ev.allowed_venue_types:
        return (
            False,
            f"Venue type '{v.venue_type}' does not match allowed types ({', '.join(ev.allowed_venue_types)}).",
        )
    eff_start = ev.earliest_start_slot
    eff_end = ev.latest_end_slot
    low = max(v.open_slot, eff_start)
    high = min(v.close_slot, eff_end)
    if high - low < ev.duration_slots:
        return (
            False,
            f"Operating window ({_slot_str(v.open_slot)}–{_slot_str(v.close_slot)}) cannot fit {ev.duration_slots * 30} min duration.",
        )
    return True, f"Meets capacity ({v.capacity} >= {ev.attendee_count}), type, and operating hours."


def evaluate_venues_for_event(
    ev: SolverEvent,
    venues: list[SolverVenue],
    selected_venue_id: Optional[str],
    original_venue_cost: int = 0,
    scheduled_others: Optional[list[tuple[str, int, int, int]]] = None,
) -> list[dict[str, Any]]:
    """Build transparent venue-by-venue evaluation trace for a single event."""
    evaluations = []
    ev_end = ev.start_slot + ev.duration_slots
    for v in sorted(venues, key=lambda x: x.id):
        cap_ok = v.capacity >= ev.attendee_count
        type_ok = (not ev.allowed_venue_types) or (v.venue_type in ev.allowed_venue_types)
        ok, compat_reason = _event_venue_compatible(ev, v)
        cost_delta = v.setup_cost - original_venue_cost

        has_overlap_at_orig = False
        if scheduled_others:
            for ov_id, od, os_, oe_ in scheduled_others:
                if ov_id == v.id and od == ev.day and not (ev_end <= os_ or ev.start_slot >= oe_):
                    has_overlap_at_orig = True
                    break

        if not v.available:
            verdict = "UNAVAILABLE"
            reason = f"Closed/unavailable: {v.unavailable_reason or 'maintenance/outage'}."
        elif not cap_ok:
            verdict = "REJECTED"
            reason = f"Rejected: capacity {v.capacity} < {ev.attendee_count} required attendees (short by {ev.attendee_count - v.capacity})."
        elif not type_ok:
            verdict = "REJECTED"
            reason = f"Rejected: incompatible venue type '{v.venue_type}' (requires {', '.join(ev.allowed_venue_types)})."
        elif v.id == selected_venue_id:
            verdict = "SELECTED"
            util = round(100 * ev.attendee_count / v.capacity)
            delta_str = (
                f"saves {_format_inr(abs(cost_delta))}"
                if cost_delta < 0
                else (f"+{_format_inr(cost_delta)}" if cost_delta > 0 else "same cost")
            )
            reason = f"Selected by CP-SAT: capacity {v.capacity} >= {ev.attendee_count} ({util}% utilization), {delta_str}, staffing & schedule constraints satisfied."
        elif ok:
            verdict = "FEASIBLE_ALT"
            util = round(100 * ev.attendee_count / v.capacity)
            overlap_note = " (occupied at original slot)" if has_overlap_at_orig else " (open at original slot)"
            reason = f"Feasible alternative{overlap_note}: capacity {v.capacity} ({util}% fit), setup {_format_inr(v.setup_cost)}."
        else:
            verdict = "REJECTED"
            reason = compat_reason

        evaluations.append(
            {
                "venue_id": v.id,
                "venue_name": v.name,
                "capacity": v.capacity,
                "setup_cost": v.setup_cost,
                "available": v.available,
                "capacity_ok": cap_ok,
                "type_ok": type_ok,
                "cost_delta": cost_delta,
                "verdict": verdict,
                "reason": reason,
            }
        )
    return evaluations


def solve_volunteer_assignment(
    active_events: list[tuple[SolverEvent, int, int]],  # (ev, day, start_slot)
    volunteers: list[SolverVolunteer],
    locked_assignments: dict[str, list[str]],
    time_limit_s: float = 2.0,
) -> tuple[bool, dict[str, list[str]], list[str]]:
    """Stage 2 CP-SAT solver: exact non-overlapping, skill-matched volunteer staffing.

    Returns (feasible, event_id -> [volunteer_ids], conflict_event_ids).
    """
    model = cp_model.CpModel()
    vol_map = {v.id: v for v in volunteers}
    result_map: dict[str, list[str]] = {}

    # Track fixed (locked) volunteer intervals so non-locked assignments never double-book them
    fixed_busy: dict[str, list[tuple[int, int, int]]] = {v.id: [] for v in volunteers}
    fixed_slots_per_day: dict[tuple[str, int], int] = {}

    unlocked_events: list[tuple[SolverEvent, int, int]] = []
    for ev, day, start in active_events:
        if ev.is_locked:
            kept = [vid for vid in locked_assignments.get(ev.id, []) if vid in vol_map]
            result_map[ev.id] = kept
            for vid in kept:
                fixed_busy[vid].append((day, start, start + ev.duration_slots))
                fixed_slots_per_day[(vid, day)] = fixed_slots_per_day.get((vid, day), 0) + ev.duration_slots
        else:
            unlocked_events.append((ev, day, start))

    if not unlocked_events:
        return True, result_map, []

    # Create assignment decision vars x[(ev_id, vol_id)]
    x: dict[tuple[str, str], cp_model.IntVar] = {}
    obj_terms = []
    short_events: list[str] = []

    for ev, day, start in unlocked_events:
        end = start + ev.duration_slots
        req_skills = set(ev.required_skills or [])
        eligible = []
        for vol in volunteers:
            if not vol.available:
                continue
            if day not in (vol.available_days or [1, 2]):
                continue
            if start < vol.shift_start_slot or end > vol.shift_end_slot:
                continue
            if any(d == day and not (end <= s or start >= e) for d, s, e in fixed_busy[vol.id]):
                continue
            already_used = fixed_slots_per_day.get((vol.id, day), 0)
            if (already_used + ev.duration_slots) * 0.5 > vol.max_hours_per_day:
                continue
            var = model.NewBoolVar(f"xv_{ev.id}_{vol.id}")
            x[(ev.id, vol.id)] = var
            eligible.append(var)
            skill_score = len(req_skills.intersection(set(vol.skills or [])))
            keep_bonus = 10 if vol.id in ev.existing_volunteer_ids else 0
            # Strongly favor skill match, slightly favor keeping prior assignment
            obj_terms.append(var * (skill_score * 100 + keep_bonus + 1))

        if len(eligible) < ev.min_volunteers:
            short_events.append(ev.id)
        else:
            model.Add(sum(eligible) == ev.min_volunteers)

    if short_events:
        return False, result_map, short_events

    # Hard constraint: no volunteer double-booking across overlapping unlocked events
    n = len(unlocked_events)
    for i in range(n):
        ev_i, d_i, s_i = unlocked_events[i]
        e_i = s_i + ev_i.duration_slots
        for j in range(i + 1, n):
            ev_j, d_j, s_j = unlocked_events[j]
            if d_i != d_j:
                continue
            e_j = s_j + ev_j.duration_slots
            if not (e_i <= s_j or s_i >= e_j):
                for vol in volunteers:
                    vi = x.get((ev_i.id, vol.id))
                    vj = x.get((ev_j.id, vol.id))
                    if vi is not None and vj is not None:
                        model.Add(vi + vj <= 1)

    # Hard constraint: max hours per day per volunteer
    for vol in volunteers:
        for day in (1, 2):
            day_terms = []
            for ev, d, _s in unlocked_events:
                if d == day and (ev.id, vol.id) in x:
                    day_terms.append(x[(ev.id, vol.id)] * ev.duration_slots)
            if day_terms:
                max_slots = int(vol.max_hours_per_day * 2) - fixed_slots_per_day.get((vol.id, day), 0)
                model.Add(sum(day_terms) <= max(0, max_slots))

    if obj_terms:
        model.Maximize(sum(obj_terms))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = time_limit_s
    solver.parameters.num_search_workers = 4
    solver.parameters.random_seed = 42
    status = solver.Solve(model)

    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        # Identify peak overlapping events for conflict cut
        peak_ids = []
        peak_demand = -1
        for day in (1, 2):
            for slot in range(24):
                covering = [ev for ev, d, s in unlocked_events if d == day and s <= slot < s + ev.duration_slots]
                demand = sum(ev.min_volunteers for ev in covering)
                if demand > peak_demand:
                    peak_demand = demand
                    peak_ids = [ev.id for ev in covering]
        return False, result_map, peak_ids

    for ev, _day, _start in unlocked_events:
        chosen = [vol.id for vol in volunteers if (ev.id, vol.id) in x and solver.Value(x[(ev.id, vol.id)]) == 1]
        result_map[ev.id] = chosen

    return True, result_map, []


def solve_schedule(
    events: list[SolverEvent],
    venues: list[SolverVenue],
    speakers: list[SolverSpeaker],
    volunteers: list[SolverVolunteer],
    budget: int,
    duration_days: int = 2,
    weights: Optional[SolverWeights] = None,
    cancel_on_speaker_loss: bool = True,
    time_limit_s: float = 5.0,
    track_venue_eval_for: Optional[list[str]] = None,
) -> SolverResult:
    """Solve the festival scheduling problem deterministically with OR-Tools CP-SAT."""
    t0 = time.perf_counter()
    w = weights or SolverWeights()
    venue_map = {v.id: v for v in venues}
    speaker_map = {s.id: s for s in speakers}
    event_map = {e.id: e for e in events}
    violations: list[str] = []
    suggestions: list[str] = []

    # Pre-check: completed/locked events alone must fit within budget
    locked_events = [e for e in events if e.is_locked or e.status == "completed"]
    locked_cost = 0
    for e in locked_events:
        v = venue_map.get(e.assigned_venue_id or "")
        locked_cost += e.event_cost + (v.setup_cost if v else 0)

    if locked_cost > budget:
        runtime_ms = int((time.perf_counter() - t0) * 1000)
        deficit = locked_cost - budget
        violations.append(
            f"Completed/locked events already committed {_format_inr(locked_cost)}, exceeding budget {_format_inr(budget)} by {_format_inr(deficit)}."
        )
        suggestions.extend(
            [
                f"Increase available budget by at least {_format_inr(deficit)} (e.g. emergency reserve or sponsor bridge).",
                "Verify whether any completed event expenses can be deferred or reclassified.",
            ]
        )
        return SolverResult(
            feasible=False,
            status="INFEASIBLE",
            runtime_ms=runtime_ms,
            total_cost=locked_cost,
            remaining_budget=budget - locked_cost,
            event_solutions={},
            unassigned_volunteer_ids=[vol.id for vol in volunteers if vol.available],
            constraint_violations=violations,
            venue_evaluations={},
            suggestions=suggestions,
            explanation=violations[0],
        )

    # Pre-compute slot-level available volunteer counts for aggregate feasibility cuts
    avail_vols_by_slot: dict[tuple[int, int], int] = {}
    for d in range(1, duration_days + 1):
        for s in range(24):
            avail_vols_by_slot[(d, s)] = sum(
                1
                for vol in volunteers
                if vol.available
                and d in (vol.available_days or [1, 2])
                and vol.shift_start_slot <= s
                and vol.shift_end_slot >= s + 1
            )

    # Also build locked volunteer usage per slot so locked events reduce remaining supply
    locked_vol_usage: dict[tuple[int, int], int] = {}
    for e in locked_events:
        for s in range(e.start_slot, e.start_slot + e.duration_slots):
            locked_vol_usage[(e.day, s)] = locked_vol_usage.get((e.day, s), 0) + len(e.existing_volunteer_ids)

    # Iterative Stage 1 + Stage 2 loop to guarantee exact volunteer non-overlap
    banned_simultaneous_sets: list[list[str]] = []
    banned_event_slot_caps: list[tuple[int, int, int, list[str]]] = []  # (day, slot, cap, event_ids)
    max_iters = 6
    final_status_name = "INFEASIBLE"
    chosen_active: dict[str, bool] = {}
    chosen_venue: dict[str, Optional[str]] = {}
    chosen_day: dict[str, int] = {}
    chosen_start: dict[str, int] = {}
    chosen_vols: dict[str, list[str]] = {}
    forced_cancel_reason: dict[str, str] = {}

    for attempt in range(max_iters):
        model = cp_model.CpModel()
        active_vars: dict[str, cp_model.IntVar] = {}
        day_vars: dict[tuple[str, int], cp_model.IntVar] = {}
        venue_vars: dict[tuple[str, str], cp_model.IntVar] = {}
        b_evd: dict[tuple[str, str, int], cp_model.IntVar] = {}
        start_vars: dict[str, cp_model.IntVar] = {}
        end_vars: dict[str, cp_model.IntVar] = {}
        global_start_vars: dict[str, cp_model.IntVar] = {}
        global_end_vars: dict[str, cp_model.IntVar] = {}
        slot_active_vars: dict[tuple[str, int, int], cp_model.IntVar] = {}

        venue_day_intervals: dict[tuple[str, int], list[cp_model.IntervalVar]] = {}
        speaker_day_intervals: dict[tuple[str, int], list[cp_model.IntervalVar]] = {}
        cost_terms = []
        obj_terms = []
        forced_cancel_reason = {}

        # Scale budget efficiency weight carefully so it doesn't overpower event preservation
        max_budget_term = max(1, budget)

        for e in events:
            dur = e.duration_slots
            is_locked = e.is_locked or e.status == "completed"

            # Speaker availability check
            spk = speaker_map.get(e.speaker_id) if e.speaker_id else None
            speaker_unavailable = bool(spk is not None and not spk.available)

            if is_locked:
                v_id = e.assigned_venue_id
                v_obj = venue_map.get(v_id or "")
                act = model.NewConstant(1)
                active_vars[e.id] = act
                s_var = model.NewConstant(e.start_slot)
                en_var = model.NewConstant(e.start_slot + dur)
                start_vars[e.id] = s_var
                end_vars[e.id] = en_var
                g_start = (e.day - 1) * 24 + e.start_slot
                global_start_vars[e.id] = model.NewConstant(g_start)
                global_end_vars[e.id] = model.NewConstant(g_start + dur)
                for d in range(1, duration_days + 1):
                    day_vars[(e.id, d)] = model.NewConstant(1 if d == e.day else 0)
                if v_id and v_obj:
                    venue_vars[(e.id, v_id)] = model.NewConstant(1)
                    b_evd[(e.id, v_id, e.day)] = model.NewConstant(1)
                    iv = model.NewFixedSizeIntervalVar(e.start_slot, dur, f"lock_{e.id}")
                    venue_day_intervals.setdefault((v_id, e.day), []).append(iv)
                    if e.speaker_id:
                        speaker_day_intervals.setdefault((e.speaker_id, e.day), []).append(iv)
                    cost_terms.append(e.event_cost + v_obj.setup_cost)
                else:
                    cost_terms.append(e.event_cost)
                # Huge reward for locked events (redundant since constant=1)
                continue

            # Non-locked event
            act = model.NewBoolVar(f"act_{e.id}")
            active_vars[e.id] = act

            if speaker_unavailable and cancel_on_speaker_loss:
                model.Add(act == 0)
                forced_cancel_reason[e.id] = (
                    f"Speaker {spk.name} cancelled ({spk.unavailable_reason or 'unavailable'})."
                )
                continue

            # Find all hard-compatible venues
            compat_venues = [v for v in venues if _event_venue_compatible(e, v)[0]]
            if not compat_venues:
                model.Add(act == 0)
                forced_cancel_reason[e.id] = (
                    f"No available venue satisfies capacity >= {e.attendee_count}, type {e.allowed_venue_types}, and operating hours."
                )
                continue

            # Check if enough volunteers even exist across shifts to staff this event
            feasible_days_for_event = []
            for d in range(1, duration_days + 1):
                if d not in (e.allowed_days or [1, 2]):
                    continue
                if spk and spk.available and d not in (spk.available_days or [1, 2]):
                    continue
                feasible_days_for_event.append(d)

            if not feasible_days_for_event:
                model.Add(act == 0)
                forced_cancel_reason[e.id] = "No allowed day matches speaker and event constraints."
                continue

            s_var = model.NewIntVar(0, 24 - dur, f"s_{e.id}")
            en_var = model.NewIntVar(dur, 24, f"e_{e.id}")
            model.Add(en_var == s_var + dur)
            start_vars[e.id] = s_var
            end_vars[e.id] = en_var

            g_start = model.NewIntVar(0, duration_days * 24 - dur, f"gs_{e.id}")
            g_end = model.NewIntVar(dur, duration_days * 24, f"ge_{e.id}")
            model.Add(g_end == g_start + dur)
            global_start_vars[e.id] = g_start
            global_end_vars[e.id] = g_end

            # Day choice
            d_var_list = []
            for d in range(1, duration_days + 1):
                dv = model.NewBoolVar(f"d_{e.id}_{d}")
                day_vars[(e.id, d)] = dv
                if d not in feasible_days_for_event:
                    model.Add(dv == 0)
                else:
                    d_var_list.append(dv)
                    model.Add(g_start == (d - 1) * 24 + s_var).OnlyEnforceIf(dv)
                    # Speaker time window
                    if spk and spk.available:
                        model.Add(s_var >= spk.available_start_slot).OnlyEnforceIf(dv)
                        model.Add(en_var <= spk.available_end_slot).OnlyEnforceIf(dv)
            model.Add(sum(day_vars[(e.id, d)] for d in range(1, duration_days + 1)) == act)

            # Event time bounds + delay handling:
            # If delayed, event must start at or after (original_start_slot + delay_slots) on original day,
            # OR on a later day if original day cannot fit it.
            if e.delay_slots > 0:
                delayed_start = e.start_slot + e.delay_slots
                if delayed_start + dur <= e.latest_end_slot:
                    model.Add(g_start >= (e.day - 1) * 24 + delayed_start).OnlyEnforceIf(act)
                else:
                    # Must push to next day
                    model.Add(g_start >= e.day * 24).OnlyEnforceIf(act)
            else:
                model.Add(s_var >= e.earliest_start_slot).OnlyEnforceIf(act)
                model.Add(en_var <= e.latest_end_slot).OnlyEnforceIf(act)

            # Venue & (venue, day) assignment
            ev_b_list = []
            for v in compat_venues:
                xv = model.NewBoolVar(f"x_{e.id}_{v.id}")
                venue_vars[(e.id, v.id)] = xv
                cost_terms.append(xv * (e.event_cost + v.setup_cost))

                # Soft objective: venue fit (higher ratio attendee/capacity is better)
                fit_score = int(round(100 * e.attendee_count / v.capacity))
                obj_terms.append(xv * (w.venue_fit * fit_score))

                # Soft objective: stay in same venue
                if v.id == e.assigned_venue_id:
                    obj_terms.append(xv * (w.stability * 4))

                b_for_v = []
                for d in feasible_days_for_event:
                    b = model.NewBoolVar(f"b_{e.id}_{v.id}_{d}")
                    b_evd[(e.id, v.id, d)] = b
                    b_for_v.append(b)
                    ev_b_list.append(b)

                    # Link b => venue operating hours
                    model.Add(s_var >= v.open_slot).OnlyEnforceIf(b)
                    model.Add(en_var <= v.close_slot).OnlyEnforceIf(b)

                    # Optional interval for venue no-overlap
                    iv = model.NewOptionalIntervalVar(s_var, dur, en_var, b, f"iv_{e.id}_{v.id}_{d}")
                    venue_day_intervals.setdefault((v.id, d), []).append(iv)

                    # Link b <= dv
                    model.AddImplication(b, day_vars[(e.id, d)])

                model.Add(sum(b_for_v) == xv)

            model.Add(sum(venue_vars[(e.id, v.id)] for v in compat_venues) == act)

            # Speaker no-overlap intervals (per day)
            if e.speaker_id and not speaker_unavailable:
                for d in feasible_days_for_event:
                    spk_iv = model.NewOptionalIntervalVar(
                        s_var, dur, en_var, day_vars[(e.id, d)], f"spkiv_{e.id}_{d}"
                    )
                    speaker_day_intervals.setdefault((e.speaker_id, d), []).append(spk_iv)

            # Track exact slot occupancy for aggregate volunteer supply cut
            for d in feasible_days_for_event:
                dv = day_vars[(e.id, d)]
                for slot in range(24):
                    if slot < e.earliest_start_slot or slot >= e.latest_end_slot:
                        continue
                    in_slot = model.NewBoolVar(f"ins_{e.id}_{d}_{slot}")
                    s_le = model.NewBoolVar(f"sle_{e.id}_{d}_{slot}")
                    e_gt = model.NewBoolVar(f"egt_{e.id}_{d}_{slot}")
                    model.Add(s_var <= slot).OnlyEnforceIf(s_le)
                    model.Add(s_var >= slot + 1).OnlyEnforceIf(s_le.Not())
                    model.Add(en_var >= slot + 1).OnlyEnforceIf(e_gt)
                    model.Add(en_var <= slot).OnlyEnforceIf(e_gt.Not())
                    # in_slot == dv AND s_le AND e_gt
                    model.AddBoolAnd([dv, s_le, e_gt]).OnlyEnforceIf(in_slot)
                    model.AddBoolOr([dv.Not(), s_le.Not(), e_gt.Not()]).OnlyEnforceIf(in_slot.Not())
                    slot_active_vars[(e.id, d, slot)] = in_slot

            # Soft objective: event count + priority preservation
            obj_terms.append(act * (w.completed + w.priority * e.priority_score))

            # Soft objective: stability (keep same day & start slot)
            target_day = e.day
            target_slot = e.start_slot + e.delay_slots if e.delay_slots > 0 else e.start_slot
            if target_slot + dur > e.latest_end_slot and target_day < duration_days:
                target_day += 1
                target_slot = e.earliest_start_slot
            same_day = day_vars[(e.id, target_day)]
            obj_terms.append(same_day * (w.stability * 2))

            same_slot = model.NewBoolVar(f"ss_{e.id}")
            if 0 <= target_slot <= 24 - dur:
                model.Add(s_var == target_slot).OnlyEnforceIf(same_slot)
                model.Add(s_var != target_slot).OnlyEnforceIf(same_slot.Not())
                model.AddImplication(same_slot, act)
                model.AddImplication(same_slot, same_day)
                obj_terms.append(same_slot * (w.stability * 3))
            else:
                model.Add(same_slot == 0)

            # Small linear penalty for shifting away from original global start
            target_global = (target_day - 1) * 24 + min(max(0, target_slot), 24 - dur)
            shift_dev = model.NewIntVar(0, duration_days * 24, f"sh_{e.id}")
            model.AddAbsEquality(shift_dev, g_start - target_global)
            obj_terms.append(-shift_dev * max(1, w.stability // 8))

        # HARD: Venue no-overlap per day
        for ivs in venue_day_intervals.values():
            if len(ivs) > 1:
                model.AddNoOverlap(ivs)

        # HARD: Speaker no-overlap per day
        for ivs in speaker_day_intervals.values():
            if len(ivs) > 1:
                model.AddNoOverlap(ivs)

        # HARD: Event dependencies
        for e in events:
            if not e.dependency_event_id:
                continue
            dep_id = e.dependency_event_id
            if dep_id not in active_vars or e.id not in active_vars:
                continue
            if e.is_locked or e.status == "completed":
                continue
            model.AddImplication(active_vars[e.id], active_vars[dep_id])
            if dep_id in global_end_vars and e.id in global_start_vars:
                model.Add(global_start_vars[e.id] >= global_end_vars[dep_id]).OnlyEnforceIf(
                    active_vars[e.id]
                )

        # HARD: Budget constraint
        total_cost_var = model.NewIntVar(0, max(budget, 1) * 3 + 1000000, "total_cost")
        model.Add(total_cost_var == sum(cost_terms))
        model.Add(total_cost_var <= budget)

        # HARD: Aggregate volunteer capacity per (day, slot)
        for d in range(1, duration_days + 1):
            for slot in range(24):
                supply = avail_vols_by_slot.get((d, slot), 0) - locked_vol_usage.get((d, slot), 0)
                demand_terms = [
                    slot_active_vars[(e.id, d, slot)] * e.min_volunteers
                    for e in events
                    if (e.id, d, slot) in slot_active_vars
                ]
                if demand_terms:
                    model.Add(sum(demand_terms) <= max(0, supply))

        # Conflict cuts from previous Stage 2 exact volunteer failures
        for day_c, slot_c, cap_c, ev_ids_c in banned_event_slot_caps:
            cut_terms = [
                slot_active_vars[(eid, day_c, slot_c)] * event_map[eid].min_volunteers
                for eid in ev_ids_c
                if (eid, day_c, slot_c) in slot_active_vars
            ]
            if cut_terms:
                model.Add(sum(cut_terms) <= cap_c)

        for ev_ids_b in banned_simultaneous_sets:
            terms_b = [active_vars[eid] for eid in ev_ids_b if eid in active_vars and not event_map[eid].is_locked]
            if len(terms_b) > 1:
                model.Add(sum(terms_b) <= len(terms_b) - 1)

        # Soft objective: budget efficiency (scaled gently so 1 INR never beats keeping an event)
        if w.budget_efficiency > 0:
            # Remaining budget in thousands of INR * weight_budget_efficiency
            rem_k = model.NewIntVar(0, max(1, max_budget_term // 100 + 1), "rem_hundreds")
            model.AddDivisionEquality(rem_k, budget - total_cost_var, 1000)
            obj_terms.append(rem_k * w.budget_efficiency)

        model.Maximize(sum(obj_terms))

        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = time_limit_s
        solver.parameters.num_search_workers = 4
        solver.parameters.random_seed = 42
        status = solver.Solve(model)
        status_name = solver.StatusName(status)

        if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            final_status_name = status_name
            break

        # Extract Stage 1 solution
        s1_active: dict[str, bool] = {}
        s1_venue: dict[str, Optional[str]] = {}
        s1_day: dict[str, int] = {}
        s1_start: dict[str, int] = {}
        active_for_vols: list[tuple[SolverEvent, int, int]] = []
        locked_vols_map: dict[str, list[str]] = {}

        for e in events:
            if e.is_locked or e.status == "completed":
                s1_active[e.id] = True
                s1_venue[e.id] = e.assigned_venue_id
                s1_day[e.id] = e.day
                s1_start[e.id] = e.start_slot
                active_for_vols.append((e, e.day, e.start_slot))
                locked_vols_map[e.id] = list(e.existing_volunteer_ids)
                continue

            is_act = solver.Value(active_vars[e.id]) == 1
            s1_active[e.id] = is_act
            if not is_act:
                s1_venue[e.id] = None
                s1_day[e.id] = e.day
                s1_start[e.id] = e.start_slot
                continue

            v_chosen = None
            for v in venues:
                var = venue_vars.get((e.id, v.id))
                if var is not None and solver.Value(var) == 1:
                    v_chosen = v.id
                    break
            d_chosen = e.day
            for d in range(1, duration_days + 1):
                dv = day_vars.get((e.id, d))
                if dv is not None and solver.Value(dv) == 1:
                    d_chosen = d
                    break
            st_chosen = solver.Value(start_vars[e.id])
            s1_venue[e.id] = v_chosen
            s1_day[e.id] = d_chosen
            s1_start[e.id] = st_chosen
            active_for_vols.append((e, d_chosen, st_chosen))

        # Stage 2: Exact volunteer assignment verification
        vol_ok, vol_assign, conflict_ids = solve_volunteer_assignment(
            active_for_vols, volunteers, locked_vols_map
        )

        if vol_ok:
            final_status_name = status_name
            chosen_active = s1_active
            chosen_venue = s1_venue
            chosen_day = s1_day
            chosen_start = s1_start
            chosen_vols = vol_assign
            break
        else:
            # Add conflict cut to prevent repeating this unstaffable combination
            if conflict_ids:
                # Try reducing capacity at peak slot if possible
                banned_simultaneous_sets.append(conflict_ids)
            else:
                final_status_name = "INFEASIBLE"
                break
    else:
        final_status_name = "INFEASIBLE"

    runtime_ms = int((time.perf_counter() - t0) * 1000)

    if final_status_name not in ("OPTIMAL", "FEASIBLE"):
        violations.append(
            "Unable to find a schedule satisfying all hard constraints simultaneously (budget, venue capacity, speaker availability, dependencies, and exact volunteer staffing)."
        )
        suggestions.extend(
            [
                "Increase the available budget or restore a withdrawn sponsor contribution.",
                "Re-enable an unavailable venue or shift large events to an open high-capacity venue.",
                "Restore unavailable volunteer shifts or temporarily reduce non-critical staffing minimums.",
            ]
        )
        return SolverResult(
            feasible=False,
            status=final_status_name,
            runtime_ms=runtime_ms,
            total_cost=0,
            remaining_budget=budget,
            event_solutions={},
            unassigned_volunteer_ids=[vol.id for vol in volunteers if vol.available],
            constraint_violations=violations,
            venue_evaluations={},
            suggestions=suggestions,
            explanation=violations[0],
        )

    # Compute final totals, statuses, and decision explanations
    total_cost = 0
    assigned_vols_set: set[str] = set()
    event_solutions: dict[str, EventSolution] = {}
    scheduled_tuples: list[tuple[str, int, int, int]] = []

    for e in events:
        if chosen_active.get(e.id, False) and chosen_venue.get(e.id):
            scheduled_tuples.append(
                (chosen_venue[e.id] or "", chosen_day[e.id], chosen_start[e.id], chosen_start[e.id] + e.duration_slots)
            )

    for e in events:
        is_locked = e.is_locked or e.status == "completed"
        act = chosen_active.get(e.id, False)
        v_id = chosen_venue.get(e.id)
        d = chosen_day.get(e.id, e.day)
        st = chosen_start.get(e.id, e.start_slot)
        v_ids = chosen_vols.get(e.id, [])

        if is_locked:
            v_obj = venue_map.get(v_id or "")
            total_cost += e.event_cost + (v_obj.setup_cost if v_obj else 0)
            assigned_vols_set.update(v_ids)
            event_solutions[e.id] = EventSolution(
                event_id=e.id,
                active=True,
                status="completed",
                venue_id=v_id,
                day=d,
                start_slot=st,
                volunteer_ids=v_ids,
                reason="Completed event preserved unchanged (immutable lock enforced).",
                moved=False,
            )
            continue

        if not act:
            cancel_reason = forced_cancel_reason.get(e.id)
            if not cancel_reason:
                # Diagnose why CP-SAT dropped this event
                dep_id = e.dependency_event_id
                if dep_id and not chosen_active.get(dep_id, True):
                    cancel_reason = f"Cancelled because prerequisite event {dep_id} was cancelled."
                else:
                    min_venue_cost = min(
                        (v.setup_cost for v in venues if _event_venue_compatible(e, v)[0]),
                        default=0,
                    )
                    needed = e.event_cost + min_venue_cost
                    if (budget - total_cost) < needed:
                        cancel_reason = (
                            f"Cancelled to stay within {_format_inr(budget)} budget ceiling "
                            f"(lowest-priority feasible cut saving ~{_format_inr(needed)})."
                        )
                    else:
                        cancel_reason = (
                            f"Cancelled by CP-SAT optimizer (priority '{e.priority}'): could not fit within "
                            f"remaining budget, venue, or volunteer shift constraints without displacing higher-priority events."
                        )
            event_solutions[e.id] = EventSolution(
                event_id=e.id,
                active=False,
                status="cancelled",
                venue_id=None,
                day=d,
                start_slot=st,
                volunteer_ids=[],
                reason=cancel_reason,
                cancellation_reason=cancel_reason,
                moved=False,
            )
            continue

        v_obj = venue_map.get(v_id or "")
        total_cost += e.event_cost + (v_obj.setup_cost if v_obj else 0)
        assigned_vols_set.update(v_ids)

        venue_changed = v_id != e.assigned_venue_id
        time_changed = (d != e.day) or (st != e.start_slot)
        moved = venue_changed or time_changed
        spk = speaker_map.get(e.speaker_id) if e.speaker_id else None
        is_at_risk = bool(spk is not None and not spk.available and not cancel_on_speaker_loss)

        if is_at_risk:
            new_status = "at_risk"
            reason = f"Marked at-risk: assigned speaker {spk.name} cancelled. Venue and slot held pending substitute speaker."
        elif moved:
            parts = []
            if venue_changed:
                old_v = venue_map.get(e.assigned_venue_id or "")
                old_name = f"{old_v.name} ({old_v.id})" if old_v else "unassigned"
                new_name = f"{v_obj.name} ({v_obj.id}, cap {v_obj.capacity})" if v_obj else v_id
                if old_v and not old_v.available:
                    parts.append(f"reassigned from unavailable {old_name} to {new_name}")
                else:
                    parts.append(f"reassigned from {old_name} to {new_name}")
            if time_changed:
                parts.append(
                    f"rescheduled from Day {e.day} {_slot_str(e.start_slot)} to Day {d} {_slot_str(st)}"
                )
            if e.delay_slots > 0:
                parts.append(f"honoring +{e.delay_slots * 30} min delay")
            util_note = ""
            if v_obj:
                util_note = f" Capacity fit: {e.attendee_count}/{v_obj.capacity} ({round(100 * e.attendee_count / v_obj.capacity)}%)."
            reason = f"CP-SAT {final_status_name}: " + "; ".join(parts).capitalize() + "." + util_note
            new_status = "moved"
        else:
            new_status = "scheduled"
            reason = (
                f"Preserved at {v_obj.name if v_obj else v_id} on Day {d} {_slot_str(st)}–{_slot_str(st + e.duration_slots)} "
                f"with {len(v_ids)} conflict-free volunteers."
            )

        event_solutions[e.id] = EventSolution(
            event_id=e.id,
            active=True,
            status=new_status,
            venue_id=v_id,
            day=d,
            start_slot=st,
            volunteer_ids=v_ids,
            reason=reason,
            moved=moved,
        )

    # Check if any cancelled event was actually due to budget
    unassigned_volunteer_ids = [vol.id for vol in volunteers if vol.id not in assigned_vols_set]

    # Build venue evaluation traces for requested events (and any event whose original venue became unavailable)
    eval_targets = set(track_venue_eval_for or [])
    for e in events:
        orig_v = venue_map.get(e.assigned_venue_id or "")
        if orig_v and not orig_v.available:
            eval_targets.add(e.id)

    venue_evaluations: dict[str, list[dict[str, Any]]] = {}
    for eid in sorted(eval_targets):
        ev = event_map.get(eid)
        if not ev:
            continue
        orig_v = venue_map.get(ev.assigned_venue_id or "")
        orig_cost = orig_v.setup_cost if orig_v else 0
        sel_v = event_solutions[eid].venue_id if eid in event_solutions else None
        other_sched = [
            tup
            for oid, sol in event_solutions.items()
            if oid != eid and sol.active and sol.venue_id
            for tup in [(sol.venue_id, sol.day, sol.start_slot, sol.start_slot + event_map[oid].duration_slots)]
        ]
        venue_evaluations[eid] = evaluate_venues_for_event(
            ev, venues, sel_v, original_venue_cost=orig_cost, scheduled_others=other_sched
        )

    # Sanity-check hard constraints (never silently return infeasible!)
    verify_violations = verify_solution_constraints(events, venues, speakers, volunteers, event_solutions, budget)
    if verify_violations:
        return SolverResult(
            feasible=False,
            status="INFEASIBLE",
            runtime_ms=runtime_ms,
            total_cost=total_cost,
            remaining_budget=budget - total_cost,
            event_solutions=event_solutions,
            unassigned_volunteer_ids=unassigned_volunteer_ids,
            constraint_violations=verify_violations,
            venue_evaluations=venue_evaluations,
            suggestions=["Inspect reported constraint violations and relax an incompatible resource restriction."],
            explanation=verify_violations[0],
        )

    moved_count = sum(1 for s in event_solutions.values() if s.moved)
    cancelled_count = sum(1 for s in event_solutions.values() if s.status == "cancelled")
    kept_count = sum(1 for s in event_solutions.values() if s.active)

    explanation = (
        f"CP-SAT ({final_status_name}) solved in {runtime_ms} ms: "
        f"{kept_count}/{len(events)} events active, {moved_count} moved/reassigned, "
        f"{cancelled_count} cancelled. Total planned spend {_format_inr(total_cost)} "
        f"within {_format_inr(budget)} budget ({_format_inr(budget - total_cost)} remaining)."
    )

    return SolverResult(
        feasible=True,
        status=final_status_name,
        runtime_ms=runtime_ms,
        total_cost=total_cost,
        remaining_budget=budget - total_cost,
        event_solutions=event_solutions,
        unassigned_volunteer_ids=unassigned_volunteer_ids,
        constraint_violations=[],
        venue_evaluations=venue_evaluations,
        suggestions=[],
        explanation=explanation,
    )


def verify_solution_constraints(
    events: list[SolverEvent],
    venues: list[SolverVenue],
    speakers: list[SolverSpeaker],
    volunteers: list[SolverVolunteer],
    solutions: dict[str, EventSolution],
    budget: int,
) -> list[str]:
    """Independent post-solve hard-constraint verifier."""
    violations: list[str] = []
    venue_map = {v.id: v for v in venues}
    vol_map = {v.id: v for v in volunteers}
    event_map = {e.id: e for e in events}
    speaker_map = {s.id: s for s in speakers}

    total_cost = 0
    venue_busy: dict[tuple[str, int], list[tuple[int, int, str]]] = {}
    speaker_busy: dict[tuple[str, int], list[tuple[int, int, str]]] = {}
    vol_busy: dict[tuple[str, int], list[tuple[int, int, str]]] = {}

    for e in events:
        sol = solutions.get(e.id)
        if not sol:
            violations.append(f"Missing solution entry for {e.id}.")
            continue
        if (e.is_locked or e.status == "completed") and (
            not sol.active or sol.venue_id != e.assigned_venue_id or sol.day != e.day or sol.start_slot != e.start_slot
        ):
            violations.append(f"Completed event {e.id} was illegally modified.")
        if not sol.active:
            continue

        v = venue_map.get(sol.venue_id or "")
        if not v:
            violations.append(f"Event {e.id} assigned to unknown venue {sol.venue_id}.")
            continue
        is_locked = e.is_locked or e.status == "completed"
        if not is_locked and not v.available:
            violations.append(f"Event {e.id} assigned to unavailable venue {v.id}.")
        if v.capacity < e.attendee_count:
            violations.append(f"Capacity violation: {e.id} ({e.attendee_count}) > {v.id} ({v.capacity}).")

        end_slot = sol.start_slot + e.duration_slots
        if not (e.is_locked or e.status == "completed"):
            if sol.start_slot < v.open_slot or end_slot > v.close_slot:
                violations.append(f"Operating hours violation: {e.id} outside {v.id} hours.")

        total_cost += e.event_cost + v.setup_cost

        for s0, e0, other_id in venue_busy.get((v.id, sol.day), []):
            if not (end_slot <= s0 or sol.start_slot >= e0):
                violations.append(f"Venue overlap at {v.id} Day {sol.day}: {e.id} and {other_id}.")
        venue_busy.setdefault((v.id, sol.day), []).append((sol.start_slot, end_slot, e.id))

        if e.speaker_id:
            for s0, e0, other_id in speaker_busy.get((e.speaker_id, sol.day), []):
                if not (end_slot <= s0 or sol.start_slot >= e0):
                    violations.append(f"Speaker overlap for {e.speaker_id} Day {sol.day}: {e.id} and {other_id}.")
            speaker_busy.setdefault((e.speaker_id, sol.day), []).append((sol.start_slot, end_slot, e.id))

        # Dependencies
        if e.dependency_event_id and e.dependency_event_id in solutions:
            dep_sol = solutions[e.dependency_event_id]
            dep_ev = event_map[e.dependency_event_id]
            if not dep_sol.active:
                violations.append(f"Dependency violation: {e.id} active while prerequisite {dep_ev.id} is cancelled.")
            else:
                dep_end = (dep_sol.day - 1) * 24 + dep_sol.start_slot + dep_ev.duration_slots
                ev_start = (sol.day - 1) * 24 + sol.start_slot
                if ev_start < dep_end:
                    violations.append(f"Dependency order violation: {e.id} starts before {dep_ev.id} ends.")

        # Volunteers
        if not (e.is_locked or e.status == "completed"):
            if len(sol.volunteer_ids) < e.min_volunteers:
                violations.append(
                    f"Staffing violation: {e.id} has {len(sol.volunteer_ids)} < {e.min_volunteers} volunteers."
                )
        for vid in sol.volunteer_ids:
            vol = vol_map.get(vid)
            if not vol:
                violations.append(f"Unknown volunteer {vid} assigned to {e.id}.")
                continue
            if not (e.is_locked or e.status == "completed"):
                if not vol.available:
                    violations.append(f"Unavailable volunteer {vid} assigned to {e.id}.")
                if sol.start_slot < vol.shift_start_slot or end_slot > vol.shift_end_slot:
                    violations.append(f"Shift violation: {vid} assigned outside shift to {e.id}.")
            for s0, e0, other_id in vol_busy.get((vid, sol.day), []):
                if not (end_slot <= s0 or sol.start_slot >= e0):
                    violations.append(f"Volunteer double-booking: {vid} assigned to {e.id} and {other_id}.")
            vol_busy.setdefault((vid, sol.day), []).append((sol.start_slot, end_slot, e.id))

    if total_cost > budget:
        violations.append(f"Budget overflow: total cost {_format_inr(total_cost)} > budget {_format_inr(budget)}.")

    return violations
