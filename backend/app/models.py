"""SQLAlchemy ORM models for FestRescue."""

from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class FestivalConfig(Base):
    __tablename__ = "festival_config"

    id = Column(Integer, primary_key=True, default=1)
    name = Column(String(120), nullable=False, default="Aarohan '26")
    tagline = Column(String(200), nullable=False, default="Annual Inter-College Tech & Cultural Festival")
    institution = Column(String(160), nullable=False, default="National Institute of Engineering & Design")
    total_attendees = Column(Integer, nullable=False, default=5000)
    duration_days = Column(Integer, nullable=False, default=2)
    day_labels = Column(JSON, nullable=False, default=lambda: ["Day 1 · Sat, Nov 14", "Day 2 · Sun, Nov 15"])
    slot_minutes = Column(Integer, nullable=False, default=30)
    day_start_hour = Column(Integer, nullable=False, default=9)
    day_end_hour = Column(Integer, nullable=False, default=21)
    initial_budget = Column(Integer, nullable=False, default=500000)
    current_budget = Column(Integer, nullable=False, default=500000)
    college_grant = Column(Integer, nullable=False, default=150000)
    simulation_state = Column(String(40), nullable=False, default="baseline")
    active_crisis_count = Column(Integer, nullable=False, default=0)
    last_solver_status = Column(String(40), nullable=False, default="OPTIMAL")
    last_solver_runtime_ms = Column(Integer, nullable=False, default=0)
    # Soft objective weights (configurable in Settings)
    # Default tuned so 1 critical event (2300) outweighs 2 low-priority events (1900)
    weight_completed = Column(Integer, nullable=False, default=500)
    weight_priority = Column(Integer, nullable=False, default=500)
    weight_stability = Column(Integer, nullable=False, default=60)
    weight_venue_fit = Column(Integer, nullable=False, default=10)
    weight_budget_efficiency = Column(Integer, nullable=False, default=1)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Venue(Base):
    __tablename__ = "venues"

    id = Column(String(20), primary_key=True)
    name = Column(String(120), nullable=False)
    building = Column(String(100), nullable=False)
    floor = Column(String(40), nullable=False, default="Ground")
    venue_type = Column(String(60), nullable=False)
    capacity = Column(Integer, nullable=False)
    open_slot = Column(Integer, nullable=False, default=0)   # 0 = 09:00
    close_slot = Column(Integer, nullable=False, default=24) # 24 = 21:00
    available = Column(Boolean, nullable=False, default=True)
    unavailable_reason = Column(Text, nullable=True)
    setup_cost = Column(Integer, nullable=False, default=0)
    min_venue_staff = Column(Integer, nullable=False, default=1)
    restrictions = Column(JSON, nullable=False, default=list)
    amenities = Column(JSON, nullable=False, default=list)

    events = relationship("Event", back_populates="venue", foreign_keys="Event.assigned_venue_id")


class Speaker(Base):
    __tablename__ = "speakers"

    id = Column(String(20), primary_key=True)
    name = Column(String(120), nullable=False)
    title = Column(String(140), nullable=False)
    organization = Column(String(140), nullable=False)
    email = Column(String(140), nullable=False)
    available = Column(Boolean, nullable=False, default=True)
    unavailable_reason = Column(Text, nullable=True)
    available_days = Column(JSON, nullable=False, default=lambda: [1, 2])
    available_start_slot = Column(Integer, nullable=False, default=0)
    available_end_slot = Column(Integer, nullable=False, default=24)

    events = relationship("Event", back_populates="speaker")


class Volunteer(Base):
    __tablename__ = "volunteers"

    id = Column(String(20), primary_key=True)
    name = Column(String(120), nullable=False)
    department = Column(String(80), nullable=False)
    year = Column(String(20), nullable=False)
    phone = Column(String(30), nullable=False)
    skills = Column(JSON, nullable=False, default=list)
    team = Column(String(60), nullable=False)
    available = Column(Boolean, nullable=False, default=True)
    unavailable_reason = Column(Text, nullable=True)
    available_days = Column(JSON, nullable=False, default=lambda: [1, 2])
    shift_start_slot = Column(Integer, nullable=False, default=0)
    shift_end_slot = Column(Integer, nullable=False, default=24)
    shift_label = Column(String(40), nullable=False, default="Full Day")
    max_hours_per_day = Column(Integer, nullable=False, default=10)

    assignments = relationship("EventVolunteer", back_populates="volunteer", cascade="all, delete-orphan")


class Sponsor(Base):
    __tablename__ = "sponsors"

    id = Column(String(20), primary_key=True)
    name = Column(String(120), nullable=False)
    tier = Column(String(40), nullable=False)
    contribution = Column(Integer, nullable=False)
    status = Column(String(30), nullable=False, default="confirmed")
    withdrawn_reason = Column(Text, nullable=True)
    contact_person = Column(String(120), nullable=False)
    sponsored_track = Column(String(80), nullable=False)


class Event(Base):
    __tablename__ = "events"

    id = Column(String(20), primary_key=True)
    name = Column(String(160), nullable=False)
    category = Column(String(60), nullable=False)
    description = Column(Text, nullable=False, default="")
    priority = Column(String(20), nullable=False)  # critical, high, medium, low
    priority_score = Column(Integer, nullable=False)  # 4, 3, 2, 1
    status = Column(String(30), nullable=False, default="scheduled")  # scheduled, completed, at_risk, moved, cancelled
    day = Column(Integer, nullable=False, default=1)
    start_slot = Column(Integer, nullable=False, default=0)
    duration_slots = Column(Integer, nullable=False, default=2)
    attendee_count = Column(Integer, nullable=False, default=50)
    required_skills = Column(JSON, nullable=False, default=list)
    allowed_venue_types = Column(JSON, nullable=False, default=list)
    min_volunteers = Column(Integer, nullable=False, default=2)
    event_cost = Column(Integer, nullable=False, default=0)
    speaker_id = Column(String(20), ForeignKey("speakers.id"), nullable=True)
    dependency_event_id = Column(String(20), ForeignKey("events.id"), nullable=True)
    allowed_days = Column(JSON, nullable=False, default=lambda: [1, 2])
    earliest_start_slot = Column(Integer, nullable=False, default=0)
    latest_end_slot = Column(Integer, nullable=False, default=24)
    assigned_venue_id = Column(String(20), ForeignKey("venues.id"), nullable=True)
    is_locked = Column(Boolean, nullable=False, default=False)
    is_demo_target = Column(Boolean, nullable=False, default=False)
    delay_slots = Column(Integer, nullable=False, default=0)

    # Baseline originals for diffing and stability objective
    original_venue_id = Column(String(20), nullable=True)
    original_day = Column(Integer, nullable=False, default=1)
    original_start_slot = Column(Integer, nullable=False, default=0)
    original_status = Column(String(30), nullable=False, default="scheduled")

    # Explanations
    decision_reason = Column(Text, nullable=False, default="Initial baseline assignment verified by CP-SAT solver.")
    cancellation_reason = Column(Text, nullable=True)

    venue = relationship("Venue", back_populates="events", foreign_keys=[assigned_venue_id])
    speaker = relationship("Speaker", back_populates="events")
    volunteer_assignments = relationship("EventVolunteer", back_populates="event", cascade="all, delete-orphan")


class EventVolunteer(Base):
    __tablename__ = "event_volunteers"
    __table_args__ = (UniqueConstraint("event_id", "volunteer_id", name="uq_event_volunteer"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    event_id = Column(String(20), ForeignKey("events.id", ondelete="CASCADE"), nullable=False)
    volunteer_id = Column(String(20), ForeignKey("volunteers.id", ondelete="CASCADE"), nullable=False)
    assigned_role = Column(String(60), nullable=False, default="General Support")

    event = relationship("Event", back_populates="volunteer_assignments")
    volunteer = relationship("Volunteer", back_populates="assignments")


class CrisisSnapshot(Base):
    __tablename__ = "crisis_snapshots"

    id = Column(Integer, primary_key=True, autoincrement=True)
    label = Column(String(160), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    is_baseline = Column(Boolean, nullable=False, default=False)
    state_json = Column(JSON, nullable=False)


class ChangeLog(Base):
    __tablename__ = "change_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    crisis_id = Column(String(40), nullable=False, index=True)
    crisis_type = Column(String(50), nullable=False)
    crisis_title = Column(String(160), nullable=False)
    crisis_description = Column(Text, nullable=False)
    timestamp = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    status = Column(String(30), nullable=False, default="applied")  # applied, infeasible, reverted
    solver_status = Column(String(40), nullable=False, default="OPTIMAL")
    solver_runtime_ms = Column(Integer, nullable=False, default=0)
    affected_event_ids = Column(JSON, nullable=False, default=list)
    changes = Column(JSON, nullable=False, default=list)
    venue_evaluations = Column(JSON, nullable=False, default=list)
    before_metrics = Column(JSON, nullable=False, default=dict)
    after_metrics = Column(JSON, nullable=False, default=dict)
    total_budget_impact = Column(Integer, nullable=False, default=0)
    explanation = Column(Text, nullable=False, default="")
    suggestions = Column(JSON, nullable=False, default=list)
    snapshot_before_id = Column(Integer, ForeignKey("crisis_snapshots.id"), nullable=True)


class AlertItem(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, autoincrement=True)
    severity = Column(String(20), nullable=False)  # critical, warning, info
    title = Column(String(160), nullable=False)
    message = Column(Text, nullable=False)
    entity_type = Column(String(40), nullable=True)
    entity_id = Column(String(40), nullable=True)
    resolved = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
