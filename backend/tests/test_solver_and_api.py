"""Automated constraint, solver, and API tests for FestRescue."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.analytics import compute_conflicts  # noqa: E402
from app.crisis_service import _build_solver_inputs  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Event, Venue  # noqa: E402
from app.seed import seed_database  # noqa: E402
from app.solver import (  # noqa: E402
    SolverEvent,
    SolverSpeaker,
    SolverVenue,
    SolverVolunteer,
    solve_schedule,
    verify_solution_constraints,
)


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db, force=True)
    finally:
        db.close()
    yield


@pytest.fixture
def client():
    return TestClient(app)


def test_baseline_seed_integrity(client):
    dash = client.get("/api/dashboard")
    assert dash.status_code == 200
    data = dash.json()
    kpis = data["kpis"]
    assert data["config"]["total_attendees"] == 5000
    assert kpis["total_venues"] == 10
    assert kpis["total_volunteers"] == 50
    assert kpis["total_events"] == 30
    assert kpis["completed_events"] == 5
    assert kpis["current_budget"] == 500000
    assert kpis["planned_spend"] <= 500000
    assert kpis["total_conflicts"] == 0


def test_venue_capacity_violation_rejected_by_api(client):
    # Try booking 200-attendee event into VEN-04 (Seminar Room A, capacity 120)
    resp = client.post(
        "/api/events",
        json={
            "name": "Oversized Test Workshop",
            "category": "Workshop",
            "priority": "high",
            "day": 1,
            "start_slot": 16,
            "duration_slots": 2,
            "attendee_count": 200,
            "min_volunteers": 2,
            "event_cost": 5000,
            "assigned_venue_id": "VEN-04",
        },
    )
    assert resp.status_code == 400
    assert "capacity" in resp.json()["detail"].lower()


def test_time_conflict_rejected_by_api(client):
    # EVT-06 occupies VEN-01 on Day 1 slots 3..5 (10:30-11:30)
    resp = client.post(
        "/api/events",
        json={
            "name": "Conflicting Hall Booking",
            "category": "Keynote",
            "priority": "medium",
            "day": 1,
            "start_slot": 4,
            "duration_slots": 2,
            "attendee_count": 100,
            "min_volunteers": 2,
            "event_cost": 4000,
            "assigned_venue_id": "VEN-01",
        },
    )
    assert resp.status_code == 409
    assert "booked" in resp.json()["detail"].lower()


def test_completed_event_immutability_api_and_solver(client):
    # Direct move attempt on locked completed event EVT-01 must fail
    resp = client.patch("/api/events/EVT-01", json={"start_slot": 6, "day": 2})
    assert resp.status_code == 400
    assert "locked" in resp.json()["detail"].lower()

    # Even under severe crisis (demo crisis), all 5 completed events remain untouched
    before_completed = {
        e["id"]: (e["assigned_venue_id"], e["day"], e["start_slot"], e["status"])
        for e in client.get("/api/events").json()
        if e["status"] == "completed"
    }
    assert len(before_completed) == 5

    demo = client.post("/api/crises/demo")
    assert demo.status_code == 200
    after_completed = {
        e["id"]: (e["assigned_venue_id"], e["day"], e["start_slot"], e["status"])
        for e in client.get("/api/events").json()
        if e["id"] in before_completed
    }
    assert after_completed == before_completed


def test_demo_crisis_exact_scenario(client):
    """Exact Required Demo Case:
    Budget drops 30% to ₹3,50,000; VEN-03 closes; EVT-11 (200 attendees) must
    reject Venue A (VEN-04, cap 120) and genuinely evaluate/assign Venue B (VEN-05, cap 220).
    """
    resp = client.post("/api/crises/demo")
    assert resp.status_code == 200
    data = resp.json()
    assert data["feasible"] is True
    assert data["solver_status"] in ("OPTIMAL", "FEASIBLE")
    assert data["constraint_violations"] == []

    # Budget dropped to exactly ₹3,50,000 and spend does not exceed it
    assert data["config"]["current_budget"] == 350000
    after = data["change_log"]["after_metrics"]
    assert after["planned_spend"] <= 350000
    assert after["total_conflicts"] == 0
    assert after["completed_events"] == 5

    # Check venue evaluation trace for EVT-11
    evals = {item["venue_id"]: item for item in data["change_log"]["venue_evaluations"]}
    assert "VEN-04" in evals
    assert evals["VEN-04"]["verdict"] == "REJECTED"
    assert evals["VEN-04"]["capacity"] == 120
    assert "120" in evals["VEN-04"]["reason"] and "200" in evals["VEN-04"]["reason"]

    assert "VEN-05" in evals
    assert evals["VEN-05"]["capacity"] == 220
    assert evals["VEN-05"]["verdict"] == "SELECTED"

    # Confirm EVT-11 was actually moved to VEN-05 (or another >=200 open venue)
    evt11 = client.get("/api/events/EVT-11").json()
    assert evt11["status"] == "moved"
    assert evt11["assigned_venue_id"] == "VEN-05"
    assert evt11["assigned_venue_capacity"] >= 200
    assert evt11["assigned_volunteer_count"] >= evt11["min_volunteers"]


def test_speaker_cancellation(client):
    resp = client.post(
        "/api/crises/simulate",
        json={
            "crisis_type": "speaker_cancel",
            "speaker_id": "SPK-02",
            "reason": "Flight diverted",
            "cancel_on_speaker_loss": True,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["feasible"] is True
    assert data["constraint_violations"] == []
    evt06 = client.get("/api/events/EVT-06").json()
    assert evt06["status"] == "cancelled"
    assert "Rohan Kulkarni" in (evt06["cancellation_reason"] or "")


def test_venue_closure_and_two_venues_close(client):
    r1 = client.post(
        "/api/crises/simulate",
        json={"crisis_type": "venue_unavailable", "venue_id": "VEN-03"},
    )
    assert r1.status_code == 200
    assert r1.json()["feasible"] is True
    assert r1.json()["change_log"]["after_metrics"]["total_conflicts"] == 0

    r2 = client.post(
        "/api/crises/simulate",
        json={"crisis_type": "two_venues_close", "venue_id": "VEN-08", "secondary_venue_id": "VEN-10"},
    )
    assert r2.status_code == 200
    assert r2.json()["feasible"] is True
    assert r2.json()["change_log"]["after_metrics"]["total_conflicts"] == 0


def test_sponsor_withdrawal(client):
    resp = client.post(
        "/api/crises/simulate",
        json={"crisis_type": "sponsor_withdraw", "sponsor_id": "SPN-02"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["feasible"] is True
    # Initial ₹5,00,000 - Infosys ₹90,000 = ₹4,10,000
    assert data["config"]["current_budget"] == 410000
    assert data["change_log"]["after_metrics"]["planned_spend"] <= 410000
    assert data["change_log"]["after_metrics"]["total_conflicts"] == 0


def test_volunteer_double_booking_prevented_in_solver():
    """Verify solver never assigns the same volunteer to two overlapping events."""
    venues = [
        SolverVenue("V1", "Hall 1", "hall", 100, 0, 24, True, None, 1000),
        SolverVenue("V2", "Hall 2", "hall", 100, 0, 24, True, None, 1000),
    ]
    volunteers = [
        SolverVolunteer("VOL-A", "A", "Core", ["Tech"], True, [1], 0, 24, 10),
    ]
    events = [
        SolverEvent("E1", "E1", "critical", 10, "scheduled", 1, 0, 4, 50, ["Tech"], ["hall"], 1, 1000, None, None, [1], 0, 4, "V1", False),
        SolverEvent("E2", "E2", "high", 5, "scheduled", 1, 0, 4, 50, ["Tech"], ["hall"], 1, 1000, None, None, [1], 0, 4, "V2", False),
    ]
    # Only 1 volunteer exists, so both events CANNOT run simultaneously in slot 0..4!
    res = solve_schedule(events, venues, [], volunteers, budget=10000, duration_days=1)
    assert res.feasible is True
    assert res.constraint_violations == []
    active_count = sum(1 for s in res.event_solutions.values() if s.active)
    assert active_count == 1
    assert res.event_solutions["E1"].active is True
    assert res.event_solutions["E2"].active is False


def test_budget_overflow_reports_honest_infeasible():
    """When locked completed events exceed budget, solver must return INFEASIBLE honestly."""
    venues = [SolverVenue("V1", "Hall 1", "hall", 200, 0, 24, True, None, 20000)]
    volunteers = [SolverVolunteer("VOL-1", "V", "Core", ["AV"], True, [1], 0, 24, 10)]
    events = [
        SolverEvent("E1", "Locked Keynote", "critical", 10, "completed", 1, 0, 2, 100, ["AV"], ["hall"], 1, 50000, None, None, [1], 0, 24, "V1", True, 0, ["VOL-1"]),
    ]
    res = solve_schedule(events, venues, [], volunteers, budget=40000, duration_days=1)
    assert res.feasible is False
    assert res.status == "INFEASIBLE"
    assert len(res.constraint_violations) >= 1
    assert len(res.suggestions) >= 1


def test_event_delayed_and_undo_reset(client):
    resp = client.post(
        "/api/crises/simulate",
        json={"crisis_type": "event_delayed", "event_id": "EVT-06", "delay_slots": 2},
    )
    assert resp.status_code == 200
    assert resp.json()["feasible"] is True
    evt06 = client.get("/api/events/EVT-06").json()
    assert evt06["start_slot"] >= 5  # originally 3 + delay 2 = 5

    # Undo restores EVT-06 to original slot 3
    u = client.post("/api/crises/undo")
    assert u.status_code == 200
    evt06_restored = client.get("/api/events/EVT-06").json()
    assert evt06_restored["start_slot"] == 3

    # Demo + Reset restores ₹5,00,000 baseline
    client.post("/api/crises/demo")
    assert client.get("/api/config").json()["current_budget"] == 350000
    client.post("/api/crises/reset")
    cfg = client.get("/api/config").json()
    assert cfg["current_budget"] == 500000
    assert cfg["simulation_state"] == "baseline"
    assert client.get("/api/history").json() == []


def test_volunteer_team_unavailable(client):
    resp = client.post(
        "/api/crises/simulate",
        json={"crisis_type": "volunteer_team_unavailable", "volunteer_team": "Media & Comms"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["feasible"] is True
    assert data["constraint_violations"] == []
    assert data["change_log"]["after_metrics"]["total_conflicts"] == 0
