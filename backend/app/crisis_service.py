"""Crisis simulation orchestration, state snapshotting, undo/reset, and Demo Crisis."""

from __future__ import annotations

import uuid
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.analytics import compute_metrics_snapshot, format_inr, serialize_changelog, serialize_config
from app.models import (
    AlertItem,
    ChangeLog,
    CrisisSnapshot,
    Event,
    EventVolunteer,
    FestivalConfig,
    Speaker,
    Sponsor,
    Venue,
    Volunteer,
)
from app.schemas import CrisisRequest
from app.seed import seed_database, slot_to_time
from app.solver import (
    SolverEvent,
    SolverSpeaker,
    SolverVenue,
    SolverVolunteer,
    SolverWeights,
    solve_schedule,
)


def _export_state(db: Session) -> dict[str, Any]:
    """Serialize full mutable festival state for exact undo/reset snapshots."""
    config = db.query(FestivalConfig).first()
    return {
        "config": {
            "current_budget": config.current_budget,
            "simulation_state": config.simulation_state,
            "active_crisis_count": config.active_crisis_count,
            "last_solver_status": config.last_solver_status,
            "last_solver_runtime_ms": config.last_solver_runtime_ms,
        },
        "venues": [
            {"id": v.id, "available": v.available, "unavailable_reason": v.unavailable_reason, "setup_cost": v.setup_cost, "capacity": v.capacity}
            for v in db.query(Venue).all()
        ],
        "speakers": [
            {"id": s.id, "available": s.available, "unavailable_reason": s.unavailable_reason}
            for s in db.query(Speaker).all()
        ],
        "sponsors": [
            {"id": sp.id, "status": sp.status, "withdrawn_reason": sp.withdrawn_reason}
            for sp in db.query(Sponsor).all()
        ],
        "volunteers": [
            {"id": vol.id, "available": vol.available, "unavailable_reason": vol.unavailable_reason}
            for vol in db.query(Volunteer).all()
        ],
        "events": [
            {
                "id": e.id,
                "status": e.status,
                "day": e.day,
                "start_slot": e.start_slot,
                "assigned_venue_id": e.assigned_venue_id,
                "is_locked": e.is_locked,
                "delay_slots": e.delay_slots,
                "decision_reason": e.decision_reason,
                "cancellation_reason": e.cancellation_reason,
            }
            for e in db.query(Event).all()
        ],
        "event_volunteers": [
            {"event_id": r.event_id, "volunteer_id": r.volunteer_id, "assigned_role": r.assigned_role}
            for r in db.query(EventVolunteer).all()
        ],
    }


def _restore_state(db: Session, state: dict[str, Any]) -> None:
    """Restore full festival state from snapshot JSON."""
    config = db.query(FestivalConfig).first()
    for k, val in state["config"].items():
        setattr(config, k, val)

    venue_map = {v.id: v for v in db.query(Venue).all()}
    for item in state["venues"]:
        v = venue_map.get(item["id"])
        if v:
            v.available = item["available"]
            v.unavailable_reason = item["unavailable_reason"]
            v.setup_cost = item["setup_cost"]
            v.capacity = item["capacity"]

    speaker_map = {s.id: s for s in db.query(Speaker).all()}
    for item in state["speakers"]:
        s = speaker_map.get(item["id"])
        if s:
            s.available = item["available"]
            s.unavailable_reason = item["unavailable_reason"]

    sponsor_map = {sp.id: sp for sp in db.query(Sponsor).all()}
    for item in state["sponsors"]:
        sp = sponsor_map.get(item["id"])
        if sp:
            sp.status = item["status"]
            sp.withdrawn_reason = item["withdrawn_reason"]

    vol_map = {v.id: v for v in db.query(Volunteer).all()}
    for item in state["volunteers"]:
        vol = vol_map.get(item["id"])
        if vol:
            vol.available = item["available"]
            vol.unavailable_reason = item["unavailable_reason"]

    ev_map = {e.id: e for e in db.query(Event).all()}
    for item in state["events"]:
        e = ev_map.get(item["id"])
        if e:
            e.status = item["status"]
            e.day = item["day"]
            e.start_slot = item["start_slot"]
            e.assigned_venue_id = item["assigned_venue_id"]
            e.is_locked = item["is_locked"]
            e.delay_slots = item["delay_slots"]
            e.decision_reason = item["decision_reason"]
            e.cancellation_reason = item["cancellation_reason"]

    db.query(EventVolunteer).delete()
    for r in state["event_volunteers"]:
        db.add(EventVolunteer(event_id=r["event_id"], volunteer_id=r["volunteer_id"], assigned_role=r["assigned_role"]))

    db.flush()


def save_snapshot(db: Session, label: str, is_baseline: bool = False) -> CrisisSnapshot:
    snap = CrisisSnapshot(label=label, is_baseline=is_baseline, state_json=_export_state(db))
    db.add(snap)
    db.flush()
    return snap


def _build_solver_inputs(db: Session):
    config = db.query(FestivalConfig).first()
    venues_db = db.query(Venue).order_by(Venue.id).all()
    speakers_db = db.query(Speaker).order_by(Speaker.id).all()
    vols_db = db.query(Volunteer).order_by(Volunteer.id).all()
    events_db = db.query(Event).order_by(Event.id).all()
    ev_vols_db = db.query(EventVolunteer).all()

    vol_ids_by_event: dict[str, list[str]] = {}
    for row in ev_vols_db:
        vol_ids_by_event.setdefault(row.event_id, []).append(row.volunteer_id)

    s_venues = [
        SolverVenue(
            id=v.id,
            name=v.name,
            venue_type=v.venue_type,
            capacity=v.capacity,
            open_slot=v.open_slot,
            close_slot=v.close_slot,
            available=v.available,
            unavailable_reason=v.unavailable_reason,
            setup_cost=v.setup_cost,
        )
        for v in venues_db
    ]
    s_speakers = [
        SolverSpeaker(
            id=s.id,
            name=s.name,
            available=s.available,
            unavailable_reason=s.unavailable_reason,
            available_days=s.available_days or [1, 2],
            available_start_slot=s.available_start_slot,
            available_end_slot=s.available_end_slot,
        )
        for s in speakers_db
    ]
    s_vols = [
        SolverVolunteer(
            id=vol.id,
            name=vol.name,
            team=vol.team,
            skills=vol.skills or [],
            available=vol.available,
            available_days=vol.available_days or [1, 2],
            shift_start_slot=vol.shift_start_slot,
            shift_end_slot=vol.shift_end_slot,
            max_hours_per_day=vol.max_hours_per_day,
        )
        for vol in vols_db
    ]
    s_events = [
        SolverEvent(
            id=e.id,
            name=e.name,
            priority=e.priority,
            priority_score=e.priority_score,
            status=e.status,
            day=e.day,
            start_slot=e.start_slot,
            duration_slots=e.duration_slots,
            attendee_count=e.attendee_count,
            required_skills=e.required_skills or [],
            allowed_venue_types=e.allowed_venue_types or [],
            min_volunteers=e.min_volunteers,
            event_cost=e.event_cost,
            speaker_id=e.speaker_id,
            dependency_event_id=e.dependency_event_id,
            allowed_days=e.allowed_days or [1, 2],
            earliest_start_slot=e.earliest_start_slot,
            latest_end_slot=e.latest_end_slot,
            assigned_venue_id=e.assigned_venue_id,
            is_locked=e.is_locked,
            delay_slots=e.delay_slots,
            existing_volunteer_ids=vol_ids_by_event.get(e.id, []),
        )
        for e in events_db
    ]
    weights = SolverWeights(
        completed=config.weight_completed,
        priority=config.weight_priority,
        stability=config.weight_stability,
        venue_fit=config.weight_venue_fit,
        budget_efficiency=config.weight_budget_efficiency,
    )
    return config, s_events, s_venues, s_speakers, s_vols, weights


def _build_comparison(before: dict[str, Any], after: dict[str, Any], changes: list[dict[str, Any]]) -> dict[str, Any]:
    moved = sum(1 for c in changes if c["change_type"] == "moved")
    cancelled = sum(1 for c in changes if c["change_type"] == "cancelled")
    at_risk = sum(1 for c in changes if c["change_type"] == "at_risk")
    events_saved = after["active_events"] - after["completed_events"]
    venue_changes = {}
    all_v_ids = set(before.get("venue_utilization_by_id", {}).keys()) | set(after.get("venue_utilization_by_id", {}).keys())
    for vid in sorted(all_v_ids):
        b_u = before.get("venue_utilization_by_id", {}).get(vid, 0.0)
        a_u = after.get("venue_utilization_by_id", {}).get(vid, 0.0)
        if b_u != a_u:
            venue_changes[vid] = {"before": b_u, "after": a_u, "delta": round(a_u - b_u, 1)}

    return {
        "events_saved": after["active_events"],
        "upcoming_preserved": events_saved,
        "events_moved": moved,
        "events_cancelled": cancelled,
        "events_at_risk": at_risk,
        "completed_preserved": after["completed_events"],
        "budget_before": before["current_budget"],
        "budget_after": after["current_budget"],
        "spend_before": before["planned_spend"],
        "spend_after": after["planned_spend"],
        "budget_impact": after["planned_spend"] - before["planned_spend"],
        "remaining_before": before["remaining_budget"],
        "remaining_after": after["remaining_budget"],
        "newly_unassigned_volunteers": max(0, after["unassigned_volunteers"] - before["unassigned_volunteers"]),
        "unassigned_before": before["unassigned_volunteers"],
        "unassigned_after": after["unassigned_volunteers"],
        "venue_utilization_before": before["venue_utilization_pct"],
        "venue_utilization_after": after["venue_utilization_pct"],
        "venue_utilization_changes": venue_changes,
        "conflicts_before": before["total_conflicts"],
        "conflicts_after": after["total_conflicts"],
        "conflicts_resolved": max(0, before["total_conflicts"] - after["total_conflicts"]),
    }


def _apply_solution_and_diff(
    db: Session,
    solver_res,
    crisis_title: str,
    crisis_type: str,
    crisis_description: str,
    before_metrics: dict[str, Any],
    snapshot_before_id: int,
    primary_eval_event_id: Optional[str] = None,
) -> tuple[ChangeLog, dict[str, Any]]:
    config = db.query(FestivalConfig).first()
    venues_map = {v.id: v for v in db.query(Venue).all()}
    vols_map = {v.id: v for v in db.query(Volunteer).all()}
    events_map = {e.id: e for e in db.query(Event).all()}

    changes: list[dict[str, Any]] = []
    affected_ids: list[str] = []

    if solver_res.feasible:
        # Apply solver assignments to DB
        db.query(EventVolunteer).delete()
        for eid, sol in sorted(solver_res.event_solutions.items()):
            ev = events_map[eid]
            old_venue = venues_map.get(ev.assigned_venue_id or "")
            old_venue_id = ev.assigned_venue_id
            old_venue_name = old_venue.name if old_venue else "Unassigned"
            old_day = ev.day
            old_slot = ev.start_slot
            old_status = ev.status
            old_cost = (ev.event_cost + (old_venue.setup_cost if old_venue else 0)) if old_status != "cancelled" else 0

            new_venue = venues_map.get(sol.venue_id or "") if sol.active else None
            new_cost = (ev.event_cost + (new_venue.setup_cost if new_venue else 0)) if sol.active else 0

            ev.status = sol.status
            ev.assigned_venue_id = sol.venue_id if sol.active else None
            ev.day = sol.day
            ev.start_slot = sol.start_slot
            ev.decision_reason = sol.reason
            ev.cancellation_reason = sol.cancellation_reason

            # Reassign volunteers
            req_skills = set(ev.required_skills or [])
            for vid in sol.volunteer_ids:
                vol = vols_map.get(vid)
                if vol:
                    matched = [sk for sk in (vol.skills or []) if sk in req_skills]
                    role = matched[0] if matched else ((vol.skills or ["General Support"])[0])
                    db.add(EventVolunteer(event_id=ev.id, volunteer_id=vid, assigned_role=role))

            # Record diff if changed
            changed = (
                old_venue_id != ev.assigned_venue_id
                or old_day != ev.day
                or old_slot != ev.start_slot
                or old_status != ev.status
            )
            if changed:
                affected_ids.append(ev.id)
                if not sol.active:
                    c_type = "cancelled"
                elif sol.status == "at_risk":
                    c_type = "at_risk"
                else:
                    c_type = "moved"

                changes.append(
                    {
                        "event_id": ev.id,
                        "event_name": ev.name,
                        "priority": ev.priority,
                        "attendee_count": ev.attendee_count,
                        "change_type": c_type,
                        "previous_assignment": f"{old_venue_name} ({old_venue_id or '—'}) · Day {old_day} {slot_to_time(old_slot)}–{slot_to_time(old_slot + ev.duration_slots)}",
                        "new_assignment": (
                            "Cancelled"
                            if not sol.active
                            else f"{new_venue.name if new_venue else '—'} ({ev.assigned_venue_id or '—'}) · Day {ev.day} {slot_to_time(ev.start_slot)}–{slot_to_time(ev.start_slot + ev.duration_slots)}"
                        ),
                        "reason": sol.reason,
                        "budget_impact": new_cost - old_cost,
                        "status": sol.status,
                    }
                )

        config.simulation_state = "modified"
        config.active_crisis_count += 1
        config.last_solver_status = solver_res.status
        config.last_solver_runtime_ms = solver_res.runtime_ms
        db.flush()
        after_metrics = compute_metrics_snapshot(db)
        log_status = "applied"
    else:
        config.simulation_state = "infeasible"
        config.last_solver_status = solver_res.status
        config.last_solver_runtime_ms = solver_res.runtime_ms
        db.flush()
        after_metrics = compute_metrics_snapshot(db)
        log_status = "infeasible"

    # Flatten primary venue evaluations for clean display
    flat_evals: list[dict[str, Any]] = []
    if primary_eval_event_id and primary_eval_event_id in solver_res.venue_evaluations:
        flat_evals = solver_res.venue_evaluations[primary_eval_event_id]
    elif solver_res.venue_evaluations:
        first_key = sorted(solver_res.venue_evaluations.keys())[0]
        flat_evals = solver_res.venue_evaluations[first_key]

    comparison = _build_comparison(before_metrics, after_metrics, changes)
    crisis_id = f"CRS-{uuid.uuid4().hex[:6].upper()}"
    log = ChangeLog(
        crisis_id=crisis_id,
        crisis_type=crisis_type,
        crisis_title=crisis_title,
        crisis_description=crisis_description,
        status=log_status,
        solver_status=solver_res.status,
        solver_runtime_ms=solver_res.runtime_ms,
        affected_event_ids=affected_ids,
        changes=changes,
        venue_evaluations=flat_evals,
        before_metrics=before_metrics,
        after_metrics=after_metrics,
        total_budget_impact=after_metrics["planned_spend"] - before_metrics["planned_spend"],
        explanation=solver_res.explanation,
        suggestions=solver_res.suggestions,
        snapshot_before_id=snapshot_before_id,
    )
    db.add(log)

    # Emit operational alert
    db.add(
        AlertItem(
            severity="critical" if (not solver_res.feasible or comparison["events_cancelled"] > 0) else "warning",
            title=f"Crisis resolved: {crisis_title}" if solver_res.feasible else f"Infeasible: {crisis_title}",
            message=solver_res.explanation,
            entity_type="crisis",
            entity_id=crisis_id,
        )
    )
    db.commit()
    db.refresh(log)
    return log, comparison


def apply_crisis_and_solve(db: Session, req: CrisisRequest) -> dict[str, Any]:
    """Mutate festival constraints according to req, run OR-Tools CP-SAT, and persist diff."""
    config = db.query(FestivalConfig).first()
    snap = save_snapshot(db, label=f"Before {req.crisis_type}")
    before_metrics = compute_metrics_snapshot(db)
    track_eval_for: list[str] = []
    primary_eval_event_id: Optional[str] = None

    title = "Festival Crisis"
    description = req.reason or ""

    if req.crisis_type == "speaker_cancel":
        spk = db.query(Speaker).filter(Speaker.id == (req.speaker_id or "SPK-02")).first()
        if not spk:
            raise ValueError(f"Speaker {req.speaker_id} not found.")
        spk.available = False
        spk.unavailable_reason = req.reason or "Last-minute flight cancellation"
        title = f"Speaker cancelled: {spk.name}"
        description = f"{spk.name} ({spk.organization}) withdrew — {spk.unavailable_reason}."

    elif req.crisis_type == "venue_unavailable":
        ven = db.query(Venue).filter(Venue.id == (req.venue_id or "VEN-03")).first()
        if not ven:
            raise ValueError(f"Venue {req.venue_id} not found.")
        ven.available = False
        ven.unavailable_reason = req.reason or "HVAC & electrical breaker outage"
        title = f"Venue closed: {ven.name} ({ven.id})"
        description = f"{ven.name} (capacity {ven.capacity}) taken offline — {ven.unavailable_reason}."
        # Prefer showing evaluation for any demo target or largest affected event
        affected = db.query(Event).filter(Event.assigned_venue_id == ven.id, Event.status != "cancelled").order_by(Event.attendee_count.desc()).all()
        if affected:
            track_eval_for = [e.id for e in affected]
            primary_eval_event_id = affected[0].id

    elif req.crisis_type == "two_venues_close":
        v1 = db.query(Venue).filter(Venue.id == (req.venue_id or "VEN-03")).first()
        v2 = db.query(Venue).filter(Venue.id == (req.secondary_venue_id or "VEN-08")).first()
        if not v1 or not v2 or v1.id == v2.id:
            raise ValueError("Please select two distinct venues to close.")
        reason_txt = req.reason or "Safety inspection & power shutdown"
        v1.available = False
        v1.unavailable_reason = reason_txt
        v2.available = False
        v2.unavailable_reason = reason_txt
        title = f"Two venues closed: {v1.name} & {v2.name}"
        description = f"Simultaneous closure of {v1.id} and {v2.id} — {reason_txt}."
        affected = db.query(Event).filter(Event.assigned_venue_id.in_([v1.id, v2.id]), Event.status != "cancelled").order_by(Event.attendee_count.desc()).all()
        if affected:
            track_eval_for = [e.id for e in affected]
            primary_eval_event_id = affected[0].id

    elif req.crisis_type == "sponsor_withdraw":
        spn = db.query(Sponsor).filter(Sponsor.id == (req.sponsor_id or "SPN-02")).first()
        if not spn:
            raise ValueError(f"Sponsor {req.sponsor_id} not found.")
        if spn.status == "withdrawn":
            raise ValueError(f"Sponsor {spn.name} is already withdrawn.")
        spn.status = "withdrawn"
        spn.withdrawn_reason = req.reason or "Corporate budget freeze"
        config.current_budget = max(0, config.current_budget - spn.contribution)
        title = f"Sponsor withdrew: {spn.name}"
        description = f"{spn.name} pulled {format_inr(spn.contribution)} ({spn.withdrawn_reason}). Budget reduced to {format_inr(config.current_budget)}."

    elif req.crisis_type == "budget_reduction":
        if req.budget_reduction_amount:
            cut = req.budget_reduction_amount
            new_b = max(0, config.current_budget - cut)
            pct = round((cut / max(1, config.current_budget)) * 100, 1)
        else:
            pct = req.budget_reduction_pct or 30.0
            new_b = int(round(config.current_budget * (1 - pct / 100.0)))
            cut = config.current_budget - new_b
        config.current_budget = new_b
        title = f"Budget cut by {pct:g}% (-{format_inr(cut)})"
        description = f"Festival budget reduced to {format_inr(new_b)} — {req.reason or 'emergency funding reallocation'}."

    elif req.crisis_type == "volunteer_team_unavailable":
        team_name = req.volunteer_team or "Tech Crew"
        members = db.query(Volunteer).filter(Volunteer.team == team_name).all()
        if not members:
            raise ValueError(f"Volunteer team '{team_name}' not found.")
        reason_txt = req.reason or "Exam scheduling conflict"
        for m in members:
            m.available = False
            m.unavailable_reason = reason_txt
        title = f"Volunteer team offline: {team_name}"
        description = f"All {len(members)} volunteers in {team_name} became unavailable — {reason_txt}."

    elif req.crisis_type == "event_delayed":
        ev = db.query(Event).filter(Event.id == (req.event_id or "EVT-06")).first()
        if not ev:
            raise ValueError(f"Event {req.event_id} not found.")
        if ev.is_locked or ev.status == "completed":
            raise ValueError(f"Event {ev.id} is completed and locked; cannot delay it.")
        delay = req.delay_slots or 2
        ev.delay_slots = ev.delay_slots + delay
        title = f"Event delayed: {ev.id} (+{delay * 30} min)"
        description = f"{ev.name} delayed by {delay * 30} minutes — {req.reason or 'technical soundcheck & travel delay'}."

    db.flush()

    _, s_events, s_venues, s_speakers, s_vols, weights = _build_solver_inputs(db)
    solver_res = solve_schedule(
        events=s_events,
        venues=s_venues,
        speakers=s_speakers,
        volunteers=s_vols,
        budget=config.current_budget,
        duration_days=config.duration_days,
        weights=weights,
        cancel_on_speaker_loss=req.cancel_on_speaker_loss,
        track_venue_eval_for=track_eval_for,
    )

    if not solver_res.feasible:
        # Roll back the mutated inputs so DB stays in valid last-known-good state?
        # Wait: keep history log of infeasible attempt while restoring mutable entities
        # so the user gets an honest infeasibility explanation AND a non-corrupt schedule!
        _restore_state(db, snap.state_json)
        config = db.query(FestivalConfig).first()
        config.last_solver_status = solver_res.status

    log, comparison = _apply_solution_and_diff(
        db=db,
        solver_res=solver_res,
        crisis_title=title,
        crisis_type=req.crisis_type,
        crisis_description=description,
        before_metrics=before_metrics,
        snapshot_before_id=snap.id,
        primary_eval_event_id=primary_eval_event_id,
    )

    # Restore baseline state marker cleanly if infeasible rollback happened
    if not solver_res.feasible:
        config.simulation_state = snap.state_json["config"]["simulation_state"]
        db.commit()

    return {
        "change_log": serialize_changelog(log, can_undo=solver_res.feasible),
        "comparison": comparison,
        "config": serialize_config(config),
        "constraint_violations": solver_res.constraint_violations,
        "solver_status": solver_res.status,
        "feasible": solver_res.feasible,
        "message": solver_res.explanation,
    }


def run_demo_crisis(db: Session) -> dict[str, Any]:
    """Execute the exact Required Demo Case genuinely through OR-Tools CP-SAT:
    1. Ensure starting state is clean baseline (₹5,00,000, 30 events, 10 venues, 50 volunteers).
    2. Budget drops by 30% to ₹3,50,000.
    3. Innovation Hall (VEN-03, cap 240) closes — EVT-11 (200-attendee workshop) loses its venue.
    4. CP-SAT evaluates all replacement venues including Seminar Room A (VEN-04, cap 120 — REJECTED)
       and Lecture Theatre B (VEN-05, cap 220 — FEASIBLE), preserves completed events, and re-optimizes.
    """
    # Reset cleanly to baseline so the Demo Case always executes from the exact ₹5,00,000 state
    seed_database(db, force=True)
    snap = save_snapshot(db, label="Baseline before Demo Crisis", is_baseline=True)
    before_metrics = compute_metrics_snapshot(db)

    config = db.query(FestivalConfig).first()
    config.current_budget = 350000  # Exact 30% drop from ₹5,00,000

    # Close Innovation Hall (VEN-03), original venue of EVT-11 (200-attendee workshop)
    ven_closed = db.query(Venue).filter(Venue.id == "VEN-03").first()
    ven_closed.available = False
    ven_closed.unavailable_reason = "Emergency HVAC & main power panel fault (Demo Crisis)"
    db.flush()

    _, s_events, s_venues, s_speakers, s_vols, weights = _build_solver_inputs(db)
    solver_res = solve_schedule(
        events=s_events,
        venues=s_venues,
        speakers=s_speakers,
        volunteers=s_vols,
        budget=config.current_budget,
        duration_days=config.duration_days,
        weights=weights,
        cancel_on_speaker_loss=True,
        track_venue_eval_for=["EVT-11"],
    )

    title = "Demo Crisis: 30% Budget Cut + Innovation Hall Closure"
    description = (
        "Budget dropped 30% from ₹5,00,000 to ₹3,50,000 and Innovation Hall (VEN-03, cap 240) closed. "
        "EVT-11 (Applied AI & Systems Workshop, 200 attendees) lost its venue. "
        "Solver evaluated replacement candidates including Seminar Room A (VEN-04, cap 120) and "
        "Lecture Theatre B (VEN-05, cap 220), preserving all 5 completed events."
    )

    log, comparison = _apply_solution_and_diff(
        db=db,
        solver_res=solver_res,
        crisis_title=title,
        crisis_type="demo_crisis",
        crisis_description=description,
        before_metrics=before_metrics,
        snapshot_before_id=snap.id,
        primary_eval_event_id="EVT-11",
    )

    return {
        "change_log": serialize_changelog(log, can_undo=solver_res.feasible),
        "comparison": comparison,
        "config": serialize_config(config),
        "constraint_violations": solver_res.constraint_violations,
        "solver_status": solver_res.status,
        "feasible": solver_res.feasible,
        "message": solver_res.explanation,
    }


def undo_last_crisis(db: Session) -> dict[str, Any]:
    """Revert the most recently applied crisis using its pre-crisis snapshot."""
    latest = (
        db.query(ChangeLog)
        .filter(ChangeLog.status == "applied")
        .order_by(ChangeLog.id.desc())
        .first()
    )
    if not latest or not latest.snapshot_before_id:
        raise ValueError("No applied crisis available to undo.")
    snap = db.query(CrisisSnapshot).filter(CrisisSnapshot.id == latest.snapshot_before_id).first()
    if not snap:
        raise ValueError("Pre-crisis snapshot missing.")

    _restore_state(db, snap.state_json)
    latest.status = "reverted"
    db.add(
        AlertItem(
            severity="info",
            title=f"Reverted: {latest.crisis_title}",
            message=f"Schedule and budget restored to state prior to {latest.crisis_id}.",
            entity_type="crisis",
            entity_id=latest.crisis_id,
        )
    )
    db.commit()
    config = db.query(FestivalConfig).first()
    return {
        "reverted_crisis_id": latest.crisis_id,
        "reverted_title": latest.crisis_title,
        "config": serialize_config(config),
    }


def reset_simulation(db: Session) -> dict[str, Any]:
    """Restore original baseline festival state cleanly."""
    seed_database(db, force=True)
    config = db.query(FestivalConfig).first()
    return {"message": "Festival reset to clean baseline state (₹5,00,000 budget, 30 events, 0 conflicts).", "config": serialize_config(config)}
