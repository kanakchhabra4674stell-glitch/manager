export interface FestivalConfig {
  name: string;
  tagline: string;
  institution: string;
  total_attendees: number;
  duration_days: number;
  day_labels: string[];
  slot_minutes: number;
  day_start_hour: number;
  day_end_hour: number;
  initial_budget: number;
  current_budget: number;
  college_grant: number;
  simulation_state: "baseline" | "modified" | "infeasible" | string;
  active_crisis_count: number;
  last_solver_status: string;
  last_solver_runtime_ms: number;
  weight_completed: number;
  weight_priority: number;
  weight_stability: number;
  weight_venue_fit: number;
  weight_budget_efficiency: number;
  updated_at: string;
}

export interface EventVolunteerRef {
  id: string;
  name: string;
  team: string;
  skills: string[];
  assigned_role: string;
}

export type EventStatus = "scheduled" | "completed" | "at_risk" | "moved" | "cancelled";
export type EventPriority = "critical" | "high" | "medium" | "low";

export interface FestivalEvent {
  id: string;
  name: string;
  category: string;
  description: string;
  priority: EventPriority;
  priority_score: number;
  status: EventStatus;
  day: number;
  start_slot: number;
  duration_slots: number;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  attendee_count: number;
  required_skills: string[];
  allowed_venue_types: string[];
  min_volunteers: number;
  assigned_volunteer_count: number;
  event_cost: number;
  venue_setup_cost: number;
  total_cost: number;
  speaker_id: string | null;
  speaker_name: string | null;
  speaker_org: string | null;
  speaker_available: boolean;
  dependency_event_id: string | null;
  dependency_event_name: string | null;
  allowed_days: number[];
  earliest_start_slot: number;
  latest_end_slot: number;
  assigned_venue_id: string | null;
  assigned_venue_name: string | null;
  assigned_venue_capacity: number | null;
  is_locked: boolean;
  is_demo_target: boolean;
  delay_slots: number;
  original_venue_id: string | null;
  original_venue_name: string | null;
  original_day: number;
  original_start_slot: number;
  original_start_time: string;
  original_status: string;
  decision_reason: string;
  cancellation_reason: string | null;
  volunteers: EventVolunteerRef[];
  has_conflict: boolean;
  conflict_reasons: string[];
}

export interface Venue {
  id: string;
  name: string;
  building: string;
  floor: string;
  venue_type: string;
  capacity: number;
  open_slot: number;
  close_slot: number;
  open_time: string;
  close_time: string;
  available: boolean;
  unavailable_reason: string | null;
  setup_cost: number;
  min_venue_staff: number;
  restrictions: string[];
  amenities: string[];
  utilization_pct: number;
  assigned_event_count: number;
  assigned_events: Array<{
    id: string;
    name: string;
    day: number;
    start_time: string;
    end_time: string;
    attendee_count: number;
    status: string;
  }>;
  incompatible_event_ids: string[];
}

export interface Speaker {
  id: string;
  name: string;
  title: string;
  organization: string;
  email: string;
  available: boolean;
  unavailable_reason: string | null;
  available_days: number[];
  available_start_slot: number;
  available_end_slot: number;
}

export interface Volunteer {
  id: string;
  name: string;
  department: string;
  year: string;
  phone: string;
  skills: string[];
  team: string;
  available: boolean;
  unavailable_reason: string | null;
  available_days: number[];
  shift_start_slot: number;
  shift_end_slot: number;
  shift_label: string;
  max_hours_per_day: number;
  assigned_event_count: number;
  assigned_hours: number;
  assigned_events: Array<{
    id: string;
    name: string;
    day: number;
    start_time: string;
    end_time: string;
    role: string;
    status: string;
  }>;
  has_conflict: boolean;
}

export interface VolunteerAnalytics {
  total: number;
  available: number;
  assigned: number;
  unassigned: number;
  utilization_pct: number;
  double_bookings: number;
  staffing_shortages: number;
  teams: Array<{
    team: string;
    total: number;
    available: number;
    assigned: number;
    hours: number;
  }>;
  skills: Array<{ skill: string; count: number }>;
}

export interface Sponsor {
  id: string;
  name: string;
  tier: string;
  contribution: number;
  status: "confirmed" | "withdrawn" | string;
  withdrawn_reason: string | null;
  contact_person: string;
  sponsored_track: string;
}

export interface AlertItem {
  id: number;
  severity: "critical" | "warning" | "info" | string;
  title: string;
  message: string;
  entity_type: string | null;
  entity_id: string | null;
  resolved: boolean;
  created_at: string;
}

export interface VenueEvaluation {
  venue_id: string;
  venue_name: string;
  capacity: number;
  setup_cost: number;
  available: boolean;
  capacity_ok: boolean;
  type_ok: boolean;
  cost_delta: number;
  verdict: "REJECTED" | "SELECTED" | "FEASIBLE_ALT" | "UNAVAILABLE" | string;
  reason: string;
}

export interface ChangeEntry {
  event_id: string;
  event_name: string;
  priority: string;
  attendee_count: number;
  change_type: "moved" | "cancelled" | "at_risk" | string;
  previous_assignment: string;
  new_assignment: string;
  reason: string;
  budget_impact: number;
  status: string;
}

export interface ChangeLog {
  id: number;
  crisis_id: string;
  crisis_type: string;
  crisis_title: string;
  crisis_description: string;
  timestamp: string;
  status: "applied" | "infeasible" | "reverted" | string;
  solver_status: string;
  solver_runtime_ms: number;
  affected_event_ids: string[];
  changes: ChangeEntry[];
  venue_evaluations: VenueEvaluation[];
  before_metrics: Record<string, any>;
  after_metrics: Record<string, any>;
  total_budget_impact: number;
  explanation: string;
  suggestions: string[];
  can_undo: boolean;
}

export interface CrisisComparison {
  events_saved: number;
  upcoming_preserved: number;
  events_moved: number;
  events_cancelled: number;
  events_at_risk: number;
  completed_preserved: number;
  budget_before: number;
  budget_after: number;
  spend_before: number;
  spend_after: number;
  budget_impact: number;
  remaining_before: number;
  remaining_after: number;
  newly_unassigned_volunteers: number;
  unassigned_before: number;
  unassigned_after: number;
  venue_utilization_before: number;
  venue_utilization_after: number;
  venue_utilization_changes: Record<string, { before: number; after: number; delta: number }>;
  conflicts_before: number;
  conflicts_after: number;
  conflicts_resolved: number;
}

export interface CrisisResponse {
  change_log: ChangeLog;
  comparison: CrisisComparison;
  config: FestivalConfig;
  constraint_violations: string[];
  solver_status: string;
  feasible: boolean;
  message: string;
}

export interface DashboardData {
  config: FestivalConfig;
  kpis: {
    total_events: number;
    active_events: number;
    scheduled_events: number;
    completed_events: number;
    moved_events: number;
    at_risk_events: number;
    cancelled_events: number;
    completion_pct: number;
    initial_budget: number;
    current_budget: number;
    planned_spend: number;
    actual_spend: number;
    remaining_budget: number;
    total_volunteers: number;
    available_volunteers: number;
    assigned_volunteers: number;
    unassigned_volunteers: number;
    volunteer_utilization_pct: number;
    venue_utilization_pct: number;
    open_venues: number;
    total_venues: number;
    total_conflicts: number;
  };
  upcoming_timeline: FestivalEvent[];
  alerts: AlertItem[];
  recent_crises: ChangeLog[];
  budget_chart: Array<{ name: string; amount: number }>;
  venue_utilization_chart: Array<{
    id: string;
    name: string;
    utilization: number;
    events: number;
    capacity: number;
    available: boolean;
  }>;
  category_breakdown: Array<{ category: string; planned: number; actual: number; count: number }>;
  conflicts: {
    total_conflicts: number;
    venue_overlaps: any[];
    speaker_overlaps: any[];
    volunteer_overlaps: any[];
    capacity_violations: any[];
    staffing_shortages: any[];
    venue_unavailable_issues: any[];
    budget_overflow: number;
  };
}

export interface BudgetData {
  initial_budget: number;
  current_budget: number;
  college_grant: number;
  sponsor_total_confirmed: number;
  sponsor_total_withdrawn: number;
  planned_event_costs: number;
  planned_venue_costs: number;
  total_planned_expenditure: number;
  actual_expenditure: number;
  remaining_funds: number;
  utilization_pct: number;
  is_over_budget: boolean;
  sponsors: Sponsor[];
  event_costs: Array<{
    id: string;
    name: string;
    category: string;
    priority: string;
    status: string;
    venue_id: string | null;
    venue_name: string;
    event_cost: number;
    venue_cost: number;
    planned_total: number;
  }>;
  crisis_impacts: Array<{
    crisis_id: string;
    title: string;
    crisis_type: string;
    timestamp: string;
    budget_before: number;
    budget_after: number;
    spend_before: number;
    spend_after: number;
    budget_impact: number;
    status: string;
  }>;
  category_spend: Array<{
    category: string;
    event_cost: number;
    venue_cost: number;
    total: number;
  }>;
}
