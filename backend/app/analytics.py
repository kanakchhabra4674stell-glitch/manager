"""Analytics, serialization, and live conflict-detection helpers."""

from __future__ import annotations

from collections import defaultdict
from typing import Any

from sqlalchemy.orm import Session

from app.models import (
    AlertItem,
    ChangeLog,
    Event,
    EventVolunteer,
    FestivalConfig,
    Speaker,
    Sponsor,
    Venue,
    Volunteer,
)
from app.seed import slot_to_time


def format_inr(amount: int) -> str:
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


def serialize_config(config: FestivalConfig) -> dict[str, Any]:
    return {
        "name": config.name,
        "tagline": config.tagline,
        "institution": config.institution,
        "total_attendees": config.total_attendees,
        "duration_days": config.duration_days,
        "day_labels": config.day_labels or ["Day 1 · Sat, Nov 14", "Day 2 · Sun, Nov 15"],
        "slot_minutes": config.slot_minutes,
        "day_start_hour": config.day_start_hour,
        "day_end_hour": config.day_end_hour,
        "initial_budget": config.initial_budget,
        "current_budget": config.current_budget,
        "college_grant": config.college_grant,
        "simulation_state": config.simulation_state,
        "active_crisis_count": config.active_crisis_count,
        "last_solver_status": config.last_solver_status,
        "last_solver_runtime_ms": config.last_solver_runtime_ms,
        "weight_completed": config.weight_completed,
        "weight_priority": config.weight_priority,
        "weight_stability": config.weight_stability,
        "weight_venue_fit": config.weight_venue_fit,
        "weight_budget_efficiency": config.weight_budget_efficiency,
        "updated_at": config.updated_at,
    }


def compute_conflicts(db: Session) -> dict[str, Any]:
    """Inspect current database state and return all detected hard-constraint conflicts."""
    config = db.query(FestivalConfig).first()
    events = db.query(Event).all()
    venues = {v.id: v for v in db.query(Venue).all()}
    speakers = {s.id: s for s in db.query(Speaker).all()}
    volunteers = {v.id: v for v in db.query(Volunteer).all()}
    ev_vols = db.query(EventVolunteer).all()

    event_vol_map: dict[str, list[str]] = defaultdict(list)
    for row in ev_vols:
        event_vol_map[row.event_id].append(row.volunteer_id)

    venue_overlaps: list[dict[str, Any]] = []
    speaker_overlaps: list[dict[str, Any]] = []
    volunteer_overlaps: list[dict[str, Any]] = []
    capacity_violations: list[dict[str, Any]] = []
    staffing_shortages: list[dict[str, Any]] = []
    venue_unavailable_issues: list[dict[str, Any]] = []
    event_conflict_reasons: dict[str, list[str]] = defaultdict(list)

    active_events = [e for e in events if e.status != "cancelled"]

    # Check venue capacity & availability & staffing
    total_cost = 0
    for e in active_events:
        v = venues.get(e.assigned_venue_id or "")
        total_cost += e.event_cost + (v.setup_cost if v else 0)
        if not v:
            msg = "No venue assigned."
            event_conflict_reasons[e.id].append(msg)
            venue_unavailable_issues.append({"event_id": e.id, "event_name": e.name, "reason": msg})
        else:
            if not v.available and e.status != "completed":
                msg = f"Assigned venue {v.name} ({v.id}) is unavailable."
                event_conflict_reasons[e.id].append(msg)
                venue_unavailable_issues.append({"event_id": e.id, "venue_id": v.id, "reason": msg})
            if v.capacity < e.attendee_count:
                msg = f"Capacity shortfall at {v.name}: {v.capacity} < {e.attendee_count}."
                event_conflict_reasons[e.id].append(msg)
                capacity_violations.append(
                    {"event_id": e.id, "venue_id": v.id, "capacity": v.capacity, "required": e.attendee_count}
                )
        assigned_count = len(event_vol_map.get(e.id, []))
        if e.status != "completed" and assigned_count < e.min_volunteers:
            msg = f"Understaffed: {assigned_count}/{e.min_volunteers} volunteers assigned."
            event_conflict_reasons[e.id].append(msg)
            staffing_shortages.append(
                {"event_id": e.id, "assigned": assigned_count, "required": e.min_volunteers}
            )

    # Pairwise overlaps
    n = len(active_events)
    for i in range(n):
        ei = active_events[i]
        si, endi = ei.start_slot, ei.start_slot + ei.duration_slots
        for j in range(i + 1, n):
            ej = active_events[j]
            if ei.day != ej.day:
                continue
            sj, endj = ej.start_slot, ej.start_slot + ej.duration_slots
            if endi <= sj or si >= endj:
                continue

            # Same venue overlap
            if ei.assigned_venue_id and ei.assigned_venue_id == ej.assigned_venue_id:
                vname = venues[ei.assigned_venue_id].name if ei.assigned_venue_id in venues else ei.assigned_venue_id
                venue_overlaps.append(
                    {
                        "venue_id": ei.assigned_venue_id,
                        "venue_name": vname,
                        "day": ei.day,
                        "event_a": ei.id,
                        "event_b": ej.id,
                    }
                )
                event_conflict_reasons[ei.id].append(f"Venue conflict with {ej.id} at {vname}.")
                event_conflict_reasons[ej.id].append(f"Venue conflict with {ei.id} at {vname}.")

            # Same speaker overlap
            if ei.speaker_id and ei.speaker_id == ej.speaker_id:
                sname = speakers[ei.speaker_id].name if ei.speaker_id in speakers else ei.speaker_id
                speaker_overlaps.append(
                    {
                        "speaker_id": ei.speaker_id,
                        "speaker_name": sname,
                        "day": ei.day,
                        "event_a": ei.id,
                        "event_b": ej.id,
                    }
                )
                event_conflict_reasons[ei.id].append(f"Speaker overlap ({sname}) with {ej.id}.")
                event_conflict_reasons[ej.id].append(f"Speaker overlap ({sname}) with {ei.id}.")

            # Shared volunteer double-booking
            shared = set(event_vol_map.get(ei.id, [])).intersection(set(event_vol_map.get(ej.id, [])))
            for vid in sorted(shared):
                vname = volunteers[vid].name if vid in volunteers else vid
                volunteer_overlaps.append(
                    {
                        "volunteer_id": vid,
                        "volunteer_name": vname,
                        "day": ei.day,
                        "event_a": ei.id,
                        "event_b": ej.id,
                    }
                )
                event_conflict_reasons[ei.id].append(f"Volunteer {vname} double-booked with {ej.id}.")
                event_conflict_reasons[ej.id].append(f"Volunteer {vname} double-booked with {ei.id}.")

    budget_overflow = max(0, total_cost - (config.current_budget if config else 500000))
    total_conflicts = (
        len(venue_overlaps)
        + len(speaker_overlaps)
        + len(volunteer_overlaps)
        + len(capacity_violations)
        + len(staffing_shortages)
        + len(venue_unavailable_issues)
        + (1 if budget_overflow > 0 else 0)
    )

    return {
        "total_conflicts": total_conflicts,
        "venue_overlaps": venue_overlaps,
        "speaker_overlaps": speaker_overlaps,
        "volunteer_overlaps": volunteer_overlaps,
        "capacity_violations": capacity_violations,
        "staffing_shortages": staffing_shortages,
        "venue_unavailable_issues": venue_unavailable_issues,
        "budget_overflow": budget_overflow,
        "event_conflict_reasons": dict(event_conflict_reasons),
    }


def serialize_events(db: Session, conflict_reasons: dict[str, list[str]] | None = None) -> list[dict[str, Any]]:
    config = db.query(FestivalConfig).first()
    d_start = config.day_start_hour if config else 9
    s_min = config.slot_minutes if config else 30

    events = db.query(Event).order_by(Event.day, Event.start_slot, Event.id).all()
    venues = {v.id: v for v in db.query(Venue).all()}
    speakers = {s.id: s for s in db.query(Speaker).all()}
    volunteers = {v.id: v for v in db.query(Volunteer).all()}
    ev_map_name = {e.id: e.name for e in events}
    ev_vols_by_event: dict[str, list[EventVolunteer]] = defaultdict(list)
    for row in db.query(EventVolunteer).all():
        ev_vols_by_event[row.event_id].append(row)

    reasons_map = conflict_reasons if conflict_reasons is not None else compute_conflicts(db)["event_conflict_reasons"]

    out = []
    for e in events:
        v = venues.get(e.assigned_venue_id or "")
        orig_v = venues.get(e.original_venue_id or "")
        spk = speakers.get(e.speaker_id or "")
        vol_refs = []
        for row in sorted(ev_vols_by_event.get(e.id, []), key=lambda r: r.volunteer_id):
            vol = volunteers.get(row.volunteer_id)
            if vol:
                vol_refs.append(
                    {
                        "id": vol.id,
                        "name": vol.name,
                        "team": vol.team,
                        "skills": vol.skills or [],
                        "assigned_role": row.assigned_role,
                    }
                )
        v_cost = v.setup_cost if (v and e.status != "cancelled") else 0
        e_cost = e.event_cost if e.status != "cancelled" else 0
        c_reasons = reasons_map.get(e.id, [])
        out.append(
            {
                "id": e.id,
                "name": e.name,
                "category": e.category,
                "description": e.description,
                "priority": e.priority,
                "priority_score": e.priority_score,
                "status": e.status,
                "day": e.day,
                "start_slot": e.start_slot,
                "duration_slots": e.duration_slots,
                "start_time": slot_to_time(e.start_slot, d_start, s_min),
                "end_time": slot_to_time(e.start_slot + e.duration_slots, d_start, s_min),
                "duration_minutes": e.duration_slots * s_min,
                "attendee_count": e.attendee_count,
                "required_skills": e.required_skills or [],
                "allowed_venue_types": e.allowed_venue_types or [],
                "min_volunteers": e.min_volunteers,
                "assigned_volunteer_count": len(vol_refs),
                "event_cost": e.event_cost,
                "venue_setup_cost": v.setup_cost if v else 0,
                "total_cost": e_cost + v_cost,
                "speaker_id": e.speaker_id,
                "speaker_name": spk.name if spk else None,
                "speaker_org": spk.organization if spk else None,
                "speaker_available": spk.available if spk else True,
                "dependency_event_id": e.dependency_event_id,
                "dependency_event_name": ev_map_name.get(e.dependency_event_id or ""),
                "allowed_days": e.allowed_days or [1, 2],
                "earliest_start_slot": e.earliest_start_slot,
                "latest_end_slot": e.latest_end_slot,
                "assigned_venue_id": e.assigned_venue_id,
                "assigned_venue_name": v.name if v else None,
                "assigned_venue_capacity": v.capacity if v else None,
                "is_locked": e.is_locked,
                "is_demo_target": e.is_demo_target,
                "delay_slots": e.delay_slots,
                "original_venue_id": e.original_venue_id,
                "original_venue_name": orig_v.name if orig_v else None,
                "original_day": e.original_day,
                "original_start_slot": e.original_start_slot,
                "original_start_time": slot_to_time(e.original_start_slot, d_start, s_min),
                "original_status": e.original_status,
                "decision_reason": e.decision_reason,
                "cancellation_reason": e.cancellation_reason,
                "volunteers": vol_refs,
                "has_conflict": len(c_reasons) > 0,
                "conflict_reasons": c_reasons,
            }
        )
    return out


def serialize_venues(db: Session) -> list[dict[str, Any]]:
    config = db.query(FestivalConfig).first()
    d_start = config.day_start_hour if config else 9
    s_min = config.slot_minutes if config else 30
    duration_days = config.duration_days if config else 2

    venues = db.query(Venue).order_by(Venue.id).all()
    events = db.query(Event).all()
    active_events = [e for e in events if e.status != "cancelled"]

    out = []
    for v in venues:
        assigned = [e for e in active_events if e.assigned_venue_id == v.id]
        used_slots = sum(e.duration_slots for e in assigned)
        available_slots = max(1, (v.close_slot - v.open_slot) * duration_days)
        util_pct = round(min(100.0, (used_slots / available_slots) * 100), 1)
        incompatible = [
            e.id
            for e in events
            if e.attendee_count > v.capacity or (e.allowed_venue_types and v.venue_type not in e.allowed_venue_types)
        ]
        out.append(
            {
                "id": v.id,
                "name": v.name,
                "building": v.building,
                "floor": v.floor,
                "venue_type": v.venue_type,
                "capacity": v.capacity,
                "open_slot": v.open_slot,
                "close_slot": v.close_slot,
                "open_time": slot_to_time(v.open_slot, d_start, s_min),
                "close_time": slot_to_time(v.close_slot, d_start, s_min),
                "available": v.available,
                "unavailable_reason": v.unavailable_reason,
                "setup_cost": v.setup_cost,
                "min_venue_staff": v.min_venue_staff,
                "restrictions": v.restrictions or [],
                "amenities": v.amenities or [],
                "utilization_pct": util_pct,
                "assigned_event_count": len(assigned),
                "assigned_events": [
                    {
                        "id": e.id,
                        "name": e.name,
                        "day": e.day,
                        "start_time": slot_to_time(e.start_slot, d_start, s_min),
                        "end_time": slot_to_time(e.start_slot + e.duration_slots, d_start, s_min),
                        "attendee_count": e.attendee_count,
                        "status": e.status,
                    }
                    for e in sorted(assigned, key=lambda x: (x.day, x.start_slot))
                ],
                "incompatible_event_ids": incompatible,
            }
        )
    return out


def serialize_volunteers(db: Session) -> list[dict[str, Any]]:
    config = db.query(FestivalConfig).first()
    d_start = config.day_start_hour if config else 9
    s_min = config.slot_minutes if config else 30

    volunteers = db.query(Volunteer).order_by(Volunteer.id).all()
    events = {e.id: e for e in db.query(Event).all()}
    ev_vols = db.query(EventVolunteer).all()
    by_vol: dict[str, list[tuple[Event, str]]] = defaultdict(list)
    for row in ev_vols:
        ev = events.get(row.event_id)
        if ev and ev.status != "cancelled":
            by_vol[row.volunteer_id].append((ev, row.assigned_role))

    out = []
    for vol in volunteers:
        assigned = sorted(by_vol.get(vol.id, []), key=lambda pair: (pair[0].day, pair[0].start_slot))
        total_slots = sum(ev.duration_slots for ev, _ in assigned)
        has_conflict = False
        for i in range(len(assigned)):
            ei = assigned[i][0]
            for j in range(i + 1, len(assigned)):
                ej = assigned[j][0]
                if ei.day == ej.day and not (
                    ei.start_slot + ei.duration_slots <= ej.start_slot
                    or ei.start_slot >= ej.start_slot + ej.duration_slots
                ):
                    has_conflict = True
                    break
        out.append(
            {
                "id": vol.id,
                "name": vol.name,
                "department": vol.department,
                "year": vol.year,
                "phone": vol.phone,
                "skills": vol.skills or [],
                "team": vol.team,
                "available": vol.available,
                "unavailable_reason": vol.unavailable_reason,
                "available_days": vol.available_days or [1, 2],
                "shift_start_slot": vol.shift_start_slot,
                "shift_end_slot": vol.shift_end_slot,
                "shift_label": vol.shift_label,
                "max_hours_per_day": vol.max_hours_per_day,
                "assigned_event_count": len(assigned),
                "assigned_hours": round(total_slots * (s_min / 60.0), 1),
                "assigned_events": [
                    {
                        "id": ev.id,
                        "name": ev.name,
                        "day": ev.day,
                        "start_time": slot_to_time(ev.start_slot, d_start, s_min),
                        "end_time": slot_to_time(ev.start_slot + ev.duration_slots, d_start, s_min),
                        "role": role,
                        "status": ev.status,
                    }
                    for ev, role in assigned
                ],
                "has_conflict": has_conflict,
            }
        )
    return out


def serialize_changelog(log: ChangeLog, can_undo: bool = False) -> dict[str, Any]:
    return {
        "id": log.id,
        "crisis_id": log.crisis_id,
        "crisis_type": log.crisis_type,
        "crisis_title": log.crisis_title,
        "crisis_description": log.crisis_description,
        "timestamp": log.timestamp,
        "status": log.status,
        "solver_status": log.solver_status,
        "solver_runtime_ms": log.solver_runtime_ms,
        "affected_event_ids": log.affected_event_ids or [],
        "changes": log.changes or [],
        "venue_evaluations": log.venue_evaluations or [],
        "before_metrics": log.before_metrics or {},
        "after_metrics": log.after_metrics or {},
        "total_budget_impact": log.total_budget_impact,
        "explanation": log.explanation,
        "suggestions": log.suggestions or [],
        "can_undo": can_undo,
    }


def compute_metrics_snapshot(db: Session) -> dict[str, Any]:
    """Compact festival KPI summary used for before/after crisis comparisons."""
    config = db.query(FestivalConfig).first()
    events = db.query(Event).all()
    venues = {v.id: v for v in db.query(Venue).all()}
    volunteers = db.query(Volunteer).all()
    ev_vols = db.query(EventVolunteer).all()
    conflicts = compute_conflicts(db)

    active_events = [e for e in events if e.status != "cancelled"]
    completed_events = [e for e in events if e.status == "completed"]
    moved_events = [e for e in events if e.status == "moved"]
    at_risk_events = [e for e in events if e.status == "at_risk"]
    cancelled_events = [e for e in events if e.status == "cancelled"]

    planned_spend = 0
    actual_spend = 0
    for e in active_events:
        v = venues.get(e.assigned_venue_id or "")
        cost = e.event_cost + (v.setup_cost if v else 0)
        planned_spend += cost
        if e.status == "completed":
            actual_spend += cost

    assigned_vol_ids = {
        row.volunteer_id
        for row in ev_vols
        if any(e.id == row.event_id for e in active_events)
    }
    available_vols = [v for v in volunteers if v.available]
    unassigned_vols = len([v for v in volunteers if v.id not in assigned_vol_ids])
    vol_util = round((len(assigned_vol_ids) / max(1, len(available_vols))) * 100, 1)

    total_venue_slots = sum((v.close_slot - v.open_slot) * (config.duration_days if config else 2) for v in venues.values() if v.available)
    used_venue_slots = sum(e.duration_slots for e in active_events)
    venue_util = round(min(100.0, (used_venue_slots / max(1, total_venue_slots)) * 100), 1)

    # Individual venue utilization map for diffing
    venue_util_by_id = {}
    for v in venues.values():
        cap_slots = max(1, (v.close_slot - v.open_slot) * (config.duration_days if config else 2))
        used = sum(e.duration_slots for e in active_events if e.assigned_venue_id == v.id)
        venue_util_by_id[v.id] = round(min(100.0, (used / cap_slots) * 100), 1)

    current_budget = config.current_budget if config else 500000
    initial_budget = config.initial_budget if config else 500000

    return {
        "total_events": len(events),
        "active_events": len(active_events),
        "scheduled_events": len([e for e in events if e.status == "scheduled"]),
        "completed_events": len(completed_events),
        "moved_events": len(moved_events),
        "at_risk_events": len(at_risk_events),
        "cancelled_events": len(cancelled_events),
        "completion_pct": round((len(completed_events) / max(1, len(active_events))) * 100, 1),
        "initial_budget": initial_budget,
        "current_budget": current_budget,
        "planned_spend": planned_spend,
        "actual_spend": actual_spend,
        "remaining_budget": current_budget - planned_spend,
        "total_volunteers": len(volunteers),
        "available_volunteers": len(available_vols),
        "assigned_volunteers": len(assigned_vol_ids),
        "unassigned_volunteers": unassigned_vols,
        "volunteer_utilization_pct": vol_util,
        "venue_utilization_pct": venue_util,
        "venue_utilization_by_id": venue_util_by_id,
        "open_venues": len([v for v in venues.values() if v.available]),
        "total_venues": len(venues),
        "total_conflicts": conflicts["total_conflicts"],
    }


def compute_dashboard(db: Session) -> dict[str, Any]:
    config = db.query(FestivalConfig).first()
    conflicts = compute_conflicts(db)
    events = serialize_events(db, conflicts["event_conflict_reasons"])
    venues = serialize_venues(db)
    metrics = compute_metrics_snapshot(db)
    alerts = db.query(AlertItem).filter(AlertItem.resolved == False).order_by(AlertItem.id.desc()).limit(10).all()
    logs = db.query(ChangeLog).order_by(ChangeLog.id.desc()).limit(6).all()
    latest_applied = db.query(ChangeLog).filter(ChangeLog.status == "applied").order_by(ChangeLog.id.desc()).first()

    # Upcoming timeline: next 10 active non-completed events sorted chronologically
    upcoming = [e for e in events if e["status"] in ("scheduled", "moved", "at_risk")][:10]

    # Budget chart: spend by event category (planned vs actual)
    cat_map: dict[str, dict[str, Any]] = defaultdict(lambda: {"category": "", "planned": 0, "actual": 0, "count": 0})
    for e in events:
        cat = e["category"]
        cat_map[cat]["category"] = cat
        if e["status"] != "cancelled":
            cat_map[cat]["planned"] += e["total_cost"]
            cat_map[cat]["count"] += 1
            if e["status"] == "completed":
                cat_map[cat]["actual"] += e["total_cost"]

    budget_chart = [
        {"name": "Budget Cap", "amount": metrics["current_budget"]},
        {"name": "Planned Spend", "amount": metrics["planned_spend"]},
        {"name": "Actual Spent", "amount": metrics["actual_spend"]},
        {"name": "Remaining", "amount": max(0, metrics["remaining_budget"])},
    ]

    venue_chart = [
        {
            "id": v["id"],
            "name": v["name"].replace("Open Air ", "").replace(" & Makers Lab", " Lab"),
            "utilization": v["utilization_pct"],
            "events": v["assigned_event_count"],
            "capacity": v["capacity"],
            "available": v["available"],
        }
        for v in venues
    ]

    return {
        "config": serialize_config(config),
        "kpis": metrics,
        "upcoming_timeline": upcoming,
        "alerts": [
            {
                "id": a.id,
                "severity": a.severity,
                "title": a.title,
                "message": a.message,
                "entity_type": a.entity_type,
                "entity_id": a.entity_id,
                "resolved": a.resolved,
                "created_at": a.created_at,
            }
            for a in alerts
        ],
        "recent_crises": [
            serialize_changelog(log, can_undo=bool(latest_applied and log.id == latest_applied.id))
            for log in logs
        ],
        "budget_chart": budget_chart,
        "venue_utilization_chart": venue_chart,
        "category_breakdown": sorted(cat_map.values(), key=lambda x: -x["planned"]),
        "conflicts": {k: v for k, v in conflicts.items() if k != "event_conflict_reasons"},
    }


def compute_budget(db: Session) -> dict[str, Any]:
    config = db.query(FestivalConfig).first()
    events = db.query(Event).order_by(Event.priority_score.desc(), Event.id).all()
    venues = {v.id: v for v in db.query(Venue).all()}
    sponsors = db.query(Sponsor).order_by(Sponsor.contribution.desc()).all()
    logs = db.query(ChangeLog).order_by(ChangeLog.id.desc()).all()

    planned_event_costs = 0
    planned_venue_costs = 0
    actual_spend = 0
    cat_spend: dict[str, dict[str, Any]] = defaultdict(lambda: {"category": "", "event_cost": 0, "venue_cost": 0, "total": 0})
    event_cost_rows = []

    for e in events:
        v = venues.get(e.assigned_venue_id or "")
        v_cost = v.setup_cost if (v and e.status != "cancelled") else 0
        e_cost = e.event_cost if e.status != "cancelled" else 0
        total = e_cost + v_cost
        if e.status != "cancelled":
            planned_event_costs += e_cost
            planned_venue_costs += v_cost
            cat_spend[e.category]["category"] = e.category
            cat_spend[e.category]["event_cost"] += e_cost
            cat_spend[e.category]["venue_cost"] += v_cost
            cat_spend[e.category]["total"] += total
            if e.status == "completed":
                actual_spend += total

        event_cost_rows.append(
            {
                "id": e.id,
                "name": e.name,
                "category": e.category,
                "priority": e.priority,
                "status": e.status,
                "venue_id": e.assigned_venue_id,
                "venue_name": v.name if v else "—",
                "event_cost": e.event_cost,
                "venue_cost": v.setup_cost if v else 0,
                "planned_total": total,
            }
        )

    total_planned = planned_event_costs + planned_venue_costs
    current_budget = config.current_budget if config else 500000
    initial_budget = config.initial_budget if config else 500000
    confirmed_sponsors = sum(s.contribution for s in sponsors if s.status == "confirmed")
    withdrawn_sponsors = sum(s.contribution for s in sponsors if s.status == "withdrawn")

    return {
        "initial_budget": initial_budget,
        "current_budget": current_budget,
        "college_grant": config.college_grant if config else 150000,
        "sponsor_total_confirmed": confirmed_sponsors,
        "sponsor_total_withdrawn": withdrawn_sponsors,
        "planned_event_costs": planned_event_costs,
        "planned_venue_costs": planned_venue_costs,
        "total_planned_expenditure": total_planned,
        "actual_expenditure": actual_spend,
        "remaining_funds": current_budget - total_planned,
        "utilization_pct": round((total_planned / max(1, current_budget)) * 100, 1),
        "is_over_budget": total_planned > current_budget,
        "sponsors": [
            {
                "id": s.id,
                "name": s.name,
                "tier": s.tier,
                "contribution": s.contribution,
                "status": s.status,
                "withdrawn_reason": s.withdrawn_reason,
                "contact_person": s.contact_person,
                "sponsored_track": s.sponsored_track,
            }
            for s in sponsors
        ],
        "event_costs": event_cost_rows,
        "crisis_impacts": [
            {
                "crisis_id": l.crisis_id,
                "title": l.crisis_title,
                "crisis_type": l.crisis_type,
                "timestamp": l.timestamp.isoformat(),
                "budget_before": (l.before_metrics or {}).get("current_budget", initial_budget),
                "budget_after": (l.after_metrics or {}).get("current_budget", current_budget),
                "spend_before": (l.before_metrics or {}).get("planned_spend", 0),
                "spend_after": (l.after_metrics or {}).get("planned_spend", 0),
                "budget_impact": l.total_budget_impact,
                "status": l.status,
            }
            for l in logs
        ],
        "category_spend": sorted(cat_spend.values(), key=lambda x: -x["total"]),
    }
