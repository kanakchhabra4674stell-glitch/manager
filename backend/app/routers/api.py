"""Core API routes for FestRescue."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.analytics import (
    compute_budget,
    compute_conflicts,
    compute_dashboard,
    serialize_changelog,
    serialize_config,
    serialize_events,
    serialize_venues,
    serialize_volunteers,
)
from app.crisis_service import (
    _build_solver_inputs,
    apply_crisis_and_solve,
    reset_simulation,
    run_demo_crisis,
    undo_last_crisis,
)
from app.database import get_db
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
from app.schemas import (
    CrisisRequest,
    EventCreate,
    EventUpdate,
    SolverWeightsUpdate,
    VenueUpdate,
    VolunteerUpdate,
)
from app.seed import PRIORITY_SCORES
from app.solver import solve_schedule

router = APIRouter(prefix="/api")


@router.get("/health")
def health():
    return {"status": "ok", "service": "FestRescue API", "solver": "OR-Tools CP-SAT"}


@router.get("/dashboard")
def get_dashboard(db: Session = Depends(get_db)):
    return compute_dashboard(db)


@router.get("/config")
def get_config(db: Session = Depends(get_db)):
    config = db.query(FestivalConfig).first()
    return serialize_config(config)


@router.put("/config/weights")
def update_solver_weights(payload: SolverWeightsUpdate, db: Session = Depends(get_db)):
    config = db.query(FestivalConfig).first()
    config.weight_completed = payload.weight_completed
    config.weight_priority = payload.weight_priority
    config.weight_stability = payload.weight_stability
    config.weight_venue_fit = payload.weight_venue_fit
    config.weight_budget_efficiency = payload.weight_budget_efficiency
    db.commit()
    db.refresh(config)
    return serialize_config(config)


# --- Events ---
@router.get("/events")
def list_events(
    day: int | None = Query(None, ge=1, le=2),
    priority: str | None = None,
    status: str | None = None,
    venue_id: str | None = None,
    category: str | None = None,
    search: str | None = None,
    db: Session = Depends(get_db),
):
    events = serialize_events(db)
    if day is not None:
        events = [e for e in events if e["day"] == day]
    if priority:
        events = [e for e in events if e["priority"] == priority]
    if status:
        events = [e for e in events if e["status"] == status]
    if venue_id:
        events = [e for e in events if e["assigned_venue_id"] == venue_id]
    if category:
        events = [e for e in events if e["category"].lower() == category.lower()]
    if search:
        q = search.lower()
        events = [
            e
            for e in events
            if q in e["name"].lower()
            or q in e["id"].lower()
            or (e["speaker_name"] and q in e["speaker_name"].lower())
            or (e["assigned_venue_name"] and q in e["assigned_venue_name"].lower())
        ]
    return events


@router.get("/events/{event_id}")
def get_event(event_id: str, db: Session = Depends(get_db)):
    events = serialize_events(db)
    for e in events:
        if e["id"] == event_id:
            return e
    raise HTTPException(status_code=404, detail=f"Event {event_id} not found.")


@router.post("/events", status_code=201)
def create_event(payload: EventCreate, db: Session = Depends(get_db)):
    existing_ids = {e.id for e in db.query(Event.id).all()}
    new_id = payload.id
    if not new_id:
        idx = len(existing_ids) + 1
        while f"EVT-{idx:02d}" in existing_ids:
            idx += 1
        new_id = f"EVT-{idx:02d}"
    elif new_id in existing_ids:
        raise HTTPException(status_code=409, detail=f"Event {new_id} already exists.")

    if payload.start_slot + payload.duration_slots > 24:
        raise HTTPException(status_code=400, detail="Event exceeds 21:00 operating end time.")

    if payload.assigned_venue_id:
        ven = db.query(Venue).filter(Venue.id == payload.assigned_venue_id).first()
        if not ven:
            raise HTTPException(status_code=404, detail="Assigned venue not found.")
        if ven.capacity < payload.attendee_count:
            raise HTTPException(
                status_code=400,
                detail=f"Venue {ven.name} capacity ({ven.capacity}) cannot accommodate {payload.attendee_count} attendees.",
            )
        # Prevent conflicting venue booking
        overlaps = (
            db.query(Event)
            .filter(
                Event.assigned_venue_id == ven.id,
                Event.day == payload.day,
                Event.status != "cancelled",
            )
            .all()
        )
        for ov in overlaps:
            if not (payload.start_slot + payload.duration_slots <= ov.start_slot or payload.start_slot >= ov.start_slot + ov.duration_slots):
                raise HTTPException(
                    status_code=409,
                    detail=f"Venue {ven.name} already booked by {ov.id} ({ov.name}) during that slot.",
                )

    ev = Event(
        id=new_id,
        name=payload.name,
        category=payload.category,
        description=payload.description,
        priority=payload.priority,
        priority_score=PRIORITY_SCORES[payload.priority],
        status="scheduled",
        day=payload.day,
        start_slot=payload.start_slot,
        duration_slots=payload.duration_slots,
        attendee_count=payload.attendee_count,
        required_skills=payload.required_skills,
        allowed_venue_types=payload.allowed_venue_types,
        min_volunteers=payload.min_volunteers,
        event_cost=payload.event_cost,
        speaker_id=payload.speaker_id,
        dependency_event_id=payload.dependency_event_id,
        assigned_venue_id=payload.assigned_venue_id,
        original_venue_id=payload.assigned_venue_id,
        original_day=payload.day,
        original_start_slot=payload.start_slot,
        original_status="scheduled",
        is_locked=False,
        decision_reason="Added manually by organizer.",
    )
    db.add(ev)
    db.commit()
    return get_event(new_id, db)


@router.patch("/events/{event_id}")
def update_event(event_id: str, payload: EventUpdate, db: Session = Depends(get_db)):
    ev = db.query(Event).filter(Event.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail=f"Event {event_id} not found.")

    if ev.is_locked and payload.status != "completed" and (
        payload.day is not None or payload.start_slot is not None or payload.assigned_venue_id is not None
    ):
        raise HTTPException(status_code=400, detail=f"Completed event {event_id} is locked and cannot be moved.")

    new_venue_id = payload.assigned_venue_id if payload.assigned_venue_id is not None else ev.assigned_venue_id
    new_day = payload.day if payload.day is not None else ev.day
    new_start = payload.start_slot if payload.start_slot is not None else ev.start_slot
    new_dur = payload.duration_slots if payload.duration_slots is not None else ev.duration_slots
    new_att = payload.attendee_count if payload.attendee_count is not None else ev.attendee_count

    if new_start + new_dur > 24:
        raise HTTPException(status_code=400, detail="Event exceeds 21:00 operating end time.")

    if payload.status != "cancelled" and new_venue_id:
        ven = db.query(Venue).filter(Venue.id == new_venue_id).first()
        if not ven:
            raise HTTPException(status_code=404, detail="Venue not found.")
        if ven.capacity < new_att:
            raise HTTPException(
                status_code=400,
                detail=f"Capacity conflict: {ven.name} holds {ven.capacity}, event needs {new_att}.",
            )
        overlaps = (
            db.query(Event)
            .filter(
                Event.id != ev.id,
                Event.assigned_venue_id == new_venue_id,
                Event.day == new_day,
                Event.status != "cancelled",
            )
            .all()
        )
        for ov in overlaps:
            if not (new_start + new_dur <= ov.start_slot or new_start >= ov.start_slot + ov.duration_slots):
                raise HTTPException(
                    status_code=409,
                    detail=f"Venue conflict: {ven.name} is already booked by {ov.id} ({ov.name}).",
                )

    if payload.name is not None:
        ev.name = payload.name
    if payload.priority is not None:
        ev.priority = payload.priority
        ev.priority_score = PRIORITY_SCORES[payload.priority]
    if payload.status is not None:
        ev.status = payload.status
        if payload.status == "completed":
            ev.is_locked = True
        elif payload.status == "cancelled":
            ev.assigned_venue_id = None
            db.query(EventVolunteer).filter(EventVolunteer.event_id == ev.id).delete()
    if payload.is_locked is not None:
        ev.is_locked = payload.is_locked
    if payload.day is not None:
        ev.day = payload.day
    if payload.start_slot is not None:
        ev.start_slot = payload.start_slot
    if payload.duration_slots is not None:
        ev.duration_slots = payload.duration_slots
    if payload.attendee_count is not None:
        ev.attendee_count = payload.attendee_count
    if payload.min_volunteers is not None:
        ev.min_volunteers = payload.min_volunteers
    if payload.event_cost is not None:
        ev.event_cost = payload.event_cost
    if payload.assigned_venue_id is not None and payload.status != "cancelled":
        ev.assigned_venue_id = payload.assigned_venue_id

    db.commit()
    return get_event(event_id, db)


# --- Venues ---
@router.get("/venues")
def list_venues(db: Session = Depends(get_db)):
    return serialize_venues(db)


@router.patch("/venues/{venue_id}")
def update_venue(venue_id: str, payload: VenueUpdate, db: Session = Depends(get_db)):
    v = db.query(Venue).filter(Venue.id == venue_id).first()
    if not v:
        raise HTTPException(status_code=404, detail=f"Venue {venue_id} not found.")
    if payload.available is not None:
        v.available = payload.available
        if payload.available:
            v.unavailable_reason = None
    if payload.unavailable_reason is not None:
        v.unavailable_reason = payload.unavailable_reason
    if payload.setup_cost is not None:
        v.setup_cost = payload.setup_cost
    if payload.capacity is not None:
        v.capacity = payload.capacity
    db.commit()
    return next(item for item in serialize_venues(db) if item["id"] == venue_id)


# --- Speakers ---
@router.get("/speakers")
def list_speakers(db: Session = Depends(get_db)):
    return [
        {
            "id": s.id,
            "name": s.name,
            "title": s.title,
            "organization": s.organization,
            "email": s.email,
            "available": s.available,
            "unavailable_reason": s.unavailable_reason,
            "available_days": s.available_days or [1, 2],
            "available_start_slot": s.available_start_slot,
            "available_end_slot": s.available_end_slot,
        }
        for s in db.query(Speaker).order_by(Speaker.id).all()
    ]


# --- Volunteers ---
@router.get("/volunteers")
def list_volunteers(
    team: str | None = None,
    skill: str | None = None,
    available: bool | None = None,
    db: Session = Depends(get_db),
):
    vols = serialize_volunteers(db)
    if team:
        vols = [v for v in vols if v["team"] == team]
    if skill:
        vols = [v for v in vols if skill in v["skills"]]
    if available is not None:
        vols = [v for v in vols if v["available"] == available]
    return vols


@router.get("/volunteers/analytics")
def volunteer_analytics(db: Session = Depends(get_db)):
    vols = serialize_volunteers(db)
    teams: dict[str, dict] = {}
    skills: dict[str, int] = {}
    for v in vols:
        t = teams.setdefault(v["team"], {"team": v["team"], "total": 0, "available": 0, "assigned": 0, "hours": 0.0})
        t["total"] += 1
        if v["available"]:
            t["available"] += 1
        if v["assigned_event_count"] > 0:
            t["assigned"] += 1
        t["hours"] = round(t["hours"] + v["assigned_hours"], 1)
        for sk in v["skills"]:
            skills[sk] = skills.get(sk, 0) + 1
    conflicts = compute_conflicts(db)
    unassigned = [v for v in vols if v["assigned_event_count"] == 0]
    return {
        "total": len(vols),
        "available": sum(1 for v in vols if v["available"]),
        "assigned": sum(1 for v in vols if v["assigned_event_count"] > 0),
        "unassigned": len(unassigned),
        "utilization_pct": round((sum(1 for v in vols if v["assigned_event_count"] > 0) / max(1, sum(1 for v in vols if v["available"]))) * 100, 1),
        "double_bookings": len(conflicts["volunteer_overlaps"]),
        "staffing_shortages": len(conflicts["staffing_shortages"]),
        "teams": sorted(teams.values(), key=lambda x: x["team"]),
        "skills": [{"skill": k, "count": v} for k, v in sorted(skills.items())],
    }


@router.patch("/volunteers/{volunteer_id}")
def update_volunteer(volunteer_id: str, payload: VolunteerUpdate, db: Session = Depends(get_db)):
    vol = db.query(Volunteer).filter(Volunteer.id == volunteer_id).first()
    if not vol:
        raise HTTPException(status_code=404, detail=f"Volunteer {volunteer_id} not found.")
    if payload.available is not None:
        vol.available = payload.available
        if payload.available:
            vol.unavailable_reason = None
    if payload.unavailable_reason is not None:
        vol.unavailable_reason = payload.unavailable_reason
    db.commit()
    return next(item for item in serialize_volunteers(db) if item["id"] == volunteer_id)


# --- Budget ---
@router.get("/budget")
def get_budget(db: Session = Depends(get_db)):
    return compute_budget(db)


# --- Conflicts & Optimization ---
@router.get("/conflicts")
def get_conflicts(db: Session = Depends(get_db)):
    return compute_conflicts(db)


@router.post("/solver/reoptimize")
def reoptimize_current(db: Session = Depends(get_db)):
    """Re-run OR-Tools CP-SAT on current state without adding a crisis."""
    config, s_events, s_venues, s_speakers, s_vols, weights = _build_solver_inputs(db)
    res = solve_schedule(
        events=s_events,
        venues=s_venues,
        speakers=s_speakers,
        volunteers=s_vols,
        budget=config.current_budget,
        duration_days=config.duration_days,
        weights=weights,
    )
    return {
        "feasible": res.feasible,
        "status": res.status,
        "runtime_ms": res.runtime_ms,
        "total_cost": res.total_cost,
        "remaining_budget": res.remaining_budget,
        "constraint_violations": res.constraint_violations,
        "explanation": res.explanation,
        "suggestions": res.suggestions,
    }


# --- Crisis Simulator ---
@router.post("/crises/simulate")
def simulate_crisis(payload: CrisisRequest, db: Session = Depends(get_db)):
    try:
        return apply_crisis_and_solve(db, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/crises/demo")
def trigger_demo_crisis(db: Session = Depends(get_db)):
    return run_demo_crisis(db)


@router.post("/crises/undo")
def undo_crisis(db: Session = Depends(get_db)):
    try:
        return undo_last_crisis(db)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/crises/reset")
def reset_all(db: Session = Depends(get_db)):
    return reset_simulation(db)


# --- History & Alerts ---
@router.get("/history")
def list_history(db: Session = Depends(get_db)):
    logs = db.query(ChangeLog).order_by(ChangeLog.id.desc()).all()
    latest_applied = db.query(ChangeLog).filter(ChangeLog.status == "applied").order_by(ChangeLog.id.desc()).first()
    return [
        serialize_changelog(log, can_undo=bool(latest_applied and log.id == latest_applied.id))
        for log in logs
    ]


@router.get("/alerts")
def list_alerts(db: Session = Depends(get_db)):
    alerts = db.query(AlertItem).order_by(AlertItem.id.desc()).limit(20).all()
    return [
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
    ]


@router.post("/alerts/{alert_id}/resolve")
def resolve_alert(alert_id: int, db: Session = Depends(get_db)):
    a = db.query(AlertItem).filter(AlertItem.id == alert_id).first()
    if not a:
        raise HTTPException(status_code=404, detail="Alert not found.")
    a.resolved = True
    db.commit()
    return {"id": a.id, "resolved": True}
