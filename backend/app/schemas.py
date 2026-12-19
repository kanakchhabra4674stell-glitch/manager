"""Pydantic schemas for FestRescue API validation."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


class VenueOut(BaseModel):
    id: str
    name: str
    building: str
    floor: str
    venue_type: str
    capacity: int
    open_slot: int
    close_slot: int
    open_time: str
    close_time: str
    available: bool
    unavailable_reason: Optional[str] = None
    setup_cost: int
    min_venue_staff: int
    restrictions: list[str]
    amenities: list[str]
    utilization_pct: float = 0.0
    assigned_event_count: int = 0
    assigned_events: list[dict[str, Any]] = Field(default_factory=list)
    incompatible_event_ids: list[str] = Field(default_factory=list)


class SpeakerOut(BaseModel):
    id: str
    name: str
    title: str
    organization: str
    email: str
    available: bool
    unavailable_reason: Optional[str] = None
    available_days: list[int]
    available_start_slot: int
    available_end_slot: int


class VolunteerOut(BaseModel):
    id: str
    name: str
    department: str
    year: str
    phone: str
    skills: list[str]
    team: str
    available: bool
    unavailable_reason: Optional[str] = None
    available_days: list[int]
    shift_start_slot: int
    shift_end_slot: int
    shift_label: str
    max_hours_per_day: int
    assigned_event_count: int = 0
    assigned_hours: float = 0.0
    assigned_events: list[dict[str, Any]] = Field(default_factory=list)
    has_conflict: bool = False


class SponsorOut(BaseModel):
    id: str
    name: str
    tier: str
    contribution: int
    status: str
    withdrawn_reason: Optional[str] = None
    contact_person: str
    sponsored_track: str


class EventVolunteerRef(BaseModel):
    id: str
    name: str
    team: str
    skills: list[str]
    assigned_role: str


class EventOut(BaseModel):
    id: str
    name: str
    category: str
    description: str
    priority: str
    priority_score: int
    status: str
    day: int
    start_slot: int
    duration_slots: int
    start_time: str
    end_time: str
    duration_minutes: int
    attendee_count: int
    required_skills: list[str]
    allowed_venue_types: list[str]
    min_volunteers: int
    assigned_volunteer_count: int
    event_cost: int
    venue_setup_cost: int
    total_cost: int
    speaker_id: Optional[str] = None
    speaker_name: Optional[str] = None
    speaker_org: Optional[str] = None
    speaker_available: bool = True
    dependency_event_id: Optional[str] = None
    dependency_event_name: Optional[str] = None
    allowed_days: list[int]
    earliest_start_slot: int
    latest_end_slot: int
    assigned_venue_id: Optional[str] = None
    assigned_venue_name: Optional[str] = None
    assigned_venue_capacity: Optional[int] = None
    is_locked: bool
    is_demo_target: bool
    delay_slots: int
    original_venue_id: Optional[str] = None
    original_venue_name: Optional[str] = None
    original_day: int
    original_start_slot: int
    original_start_time: str
    original_status: str
    decision_reason: str
    cancellation_reason: Optional[str] = None
    volunteers: list[EventVolunteerRef] = Field(default_factory=list)
    has_conflict: bool = False
    conflict_reasons: list[str] = Field(default_factory=list)


class EventCreate(BaseModel):
    id: Optional[str] = None
    name: str = Field(..., min_length=3, max_length=160)
    category: str = Field(..., min_length=2, max_length=60)
    description: str = ""
    priority: Literal["critical", "high", "medium", "low"] = "medium"
    day: Literal[1, 2] = 1
    start_slot: int = Field(..., ge=0, le=22)
    duration_slots: int = Field(..., ge=1, le=12)
    attendee_count: int = Field(..., ge=10, le=2000)
    required_skills: list[str] = Field(default_factory=list)
    allowed_venue_types: list[str] = Field(default_factory=list)
    min_volunteers: int = Field(2, ge=1, le=15)
    event_cost: int = Field(5000, ge=0, le=500000)
    speaker_id: Optional[str] = None
    dependency_event_id: Optional[str] = None
    assigned_venue_id: Optional[str] = None


class EventUpdate(BaseModel):
    name: Optional[str] = None
    priority: Optional[Literal["critical", "high", "medium", "low"]] = None
    status: Optional[Literal["scheduled", "completed", "at_risk", "moved", "cancelled"]] = None
    day: Optional[Literal[1, 2]] = None
    start_slot: Optional[int] = Field(None, ge=0, le=23)
    duration_slots: Optional[int] = Field(None, ge=1, le=12)
    attendee_count: Optional[int] = Field(None, ge=10, le=2000)
    min_volunteers: Optional[int] = Field(None, ge=1, le=15)
    event_cost: Optional[int] = Field(None, ge=0, le=500000)
    assigned_venue_id: Optional[str] = None
    is_locked: Optional[bool] = None


class VenueUpdate(BaseModel):
    available: Optional[bool] = None
    unavailable_reason: Optional[str] = None
    setup_cost: Optional[int] = Field(None, ge=0)
    capacity: Optional[int] = Field(None, ge=10)


class VolunteerUpdate(BaseModel):
    available: Optional[bool] = None
    unavailable_reason: Optional[str] = None


class AlertOut(BaseModel):
    id: int
    severity: str
    title: str
    message: str
    entity_type: Optional[str] = None
    entity_id: Optional[str] = None
    resolved: bool
    created_at: datetime


class FestivalConfigOut(BaseModel):
    name: str
    tagline: str
    institution: str
    total_attendees: int
    duration_days: int
    day_labels: list[str]
    slot_minutes: int
    day_start_hour: int
    day_end_hour: int
    initial_budget: int
    current_budget: int
    college_grant: int
    simulation_state: str
    active_crisis_count: int
    last_solver_status: str
    last_solver_runtime_ms: int
    weight_completed: int
    weight_priority: int
    weight_stability: int
    weight_venue_fit: int
    weight_budget_efficiency: int
    updated_at: datetime


class SolverWeightsUpdate(BaseModel):
    weight_completed: int = Field(..., ge=100, le=10000)
    weight_priority: int = Field(..., ge=10, le=5000)
    weight_stability: int = Field(..., ge=0, le=1000)
    weight_venue_fit: int = Field(..., ge=0, le=500)
    weight_budget_efficiency: int = Field(..., ge=0, le=100)


class CrisisRequest(BaseModel):
    crisis_type: Literal[
        "speaker_cancel",
        "venue_unavailable",
        "two_venues_close",
        "sponsor_withdraw",
        "budget_reduction",
        "volunteer_team_unavailable",
        "event_delayed",
    ]
    speaker_id: Optional[str] = None
    venue_id: Optional[str] = None
    secondary_venue_id: Optional[str] = None
    sponsor_id: Optional[str] = None
    budget_reduction_pct: Optional[float] = Field(None, gt=0, lt=100)
    budget_reduction_amount: Optional[int] = Field(None, gt=0)
    volunteer_team: Optional[str] = None
    event_id: Optional[str] = None
    delay_slots: Optional[int] = Field(None, ge=1, le=12)
    reason: Optional[str] = None
    # Optional policy: cancel events whose speaker cancelled, or mark at-risk/allow substitute
    cancel_on_speaker_loss: bool = True


class VenueEvaluationItem(BaseModel):
    venue_id: str
    venue_name: str
    capacity: int
    setup_cost: int
    available: bool
    capacity_ok: bool
    type_ok: bool
    cost_delta: int
    verdict: str  # "REJECTED" | "SELECTED" | "FEASIBLE_ALT" | "UNAVAILABLE"
    reason: str


class ChangeLogOut(BaseModel):
    id: int
    crisis_id: str
    crisis_type: str
    crisis_title: str
    crisis_description: str
    timestamp: datetime
    status: str
    solver_status: str
    solver_runtime_ms: int
    affected_event_ids: list[str]
    changes: list[dict[str, Any]]
    venue_evaluations: list[dict[str, Any]]
    before_metrics: dict[str, Any]
    after_metrics: dict[str, Any]
    total_budget_impact: int
    explanation: str
    suggestions: list[str]
    can_undo: bool = False


class CrisisSimulationResponse(BaseModel):
    change_log: ChangeLogOut
    comparison: dict[str, Any]
    config: FestivalConfigOut
    constraint_violations: list[str]
    solver_status: str
    feasible: bool
    message: str


class DashboardOut(BaseModel):
    config: FestivalConfigOut
    kpis: dict[str, Any]
    upcoming_timeline: list[EventOut]
    alerts: list[AlertOut]
    recent_crises: list[ChangeLogOut]
    budget_chart: list[dict[str, Any]]
    venue_utilization_chart: list[dict[str, Any]]
    category_breakdown: list[dict[str, Any]]
    conflicts: dict[str, Any]


class BudgetOut(BaseModel):
    initial_budget: int
    current_budget: int
    college_grant: int
    sponsor_total_confirmed: int
    sponsor_total_withdrawn: int
    planned_event_costs: int
    planned_venue_costs: int
    total_planned_expenditure: int
    actual_expenditure: int
    remaining_funds: int
    utilization_pct: float
    is_over_budget: bool
    sponsors: list[SponsorOut]
    event_costs: list[dict[str, Any]]
    crisis_impacts: list[dict[str, Any]]
    category_spend: list[dict[str, Any]]
