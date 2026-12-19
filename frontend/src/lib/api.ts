import type {
  AlertItem,
  BudgetData,
  ChangeLog,
  CrisisResponse,
  DashboardData,
  FestivalConfig,
  FestivalEvent,
  Speaker,
  Venue,
  Volunteer,
  VolunteerAnalytics,
} from "@/types/festival";

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
    ...options,
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      detail = data.detail || data.message || detail;
    } catch {
      // ignore parse failure
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getDashboard: () => request<DashboardData>("/api/dashboard"),
  getConfig: () => request<FestivalConfig>("/api/config"),
  updateWeights: (weights: {
    weight_completed: number;
    weight_priority: number;
    weight_stability: number;
    weight_venue_fit: number;
    weight_budget_efficiency: number;
  }) =>
    request<FestivalConfig>("/api/config/weights", {
      method: "PUT",
      body: JSON.stringify(weights),
    }),

  getEvents: (params?: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== "" && v !== "all") q.set(k, String(v));
      });
    }
    const qs = q.toString();
    return request<FestivalEvent[]>(`/api/events${qs ? `?${qs}` : ""}`);
  },
  getEvent: (id: string) => request<FestivalEvent>(`/api/events/${id}`),
  createEvent: (payload: Partial<FestivalEvent>) =>
    request<FestivalEvent>("/api/events", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateEvent: (id: string, payload: Partial<FestivalEvent>) =>
    request<FestivalEvent>(`/api/events/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getVenues: () => request<Venue[]>("/api/venues"),
  updateVenue: (id: string, payload: Partial<Venue>) =>
    request<Venue>(`/api/venues/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getSpeakers: () => request<Speaker[]>("/api/speakers"),

  getVolunteers: (params?: { team?: string; skill?: string; available?: boolean }) => {
    const q = new URLSearchParams();
    if (params?.team && params.team !== "all") q.set("team", params.team);
    if (params?.skill && params.skill !== "all") q.set("skill", params.skill);
    if (params?.available !== undefined) q.set("available", String(params.available));
    const qs = q.toString();
    return request<Volunteer[]>(`/api/volunteers${qs ? `?${qs}` : ""}`);
  },
  getVolunteerAnalytics: () => request<VolunteerAnalytics>("/api/volunteers/analytics"),
  updateVolunteer: (id: string, payload: { available?: boolean; unavailable_reason?: string | null }) =>
    request<Volunteer>(`/api/volunteers/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getBudget: () => request<BudgetData>("/api/budget"),
  getHistory: () => request<ChangeLog[]>("/api/history"),
  getAlerts: () => request<AlertItem[]>("/api/alerts"),
  resolveAlert: (id: number) => request<{ id: number; resolved: boolean }>(`/api/alerts/${id}/resolve`, { method: "POST" }),

  simulateCrisis: (payload: Record<string, any>) =>
    request<CrisisResponse>("/api/crises/simulate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  runDemoCrisis: () => request<CrisisResponse>("/api/crises/demo", { method: "POST" }),
  undoCrisis: () => request<{ reverted_crisis_id: string; reverted_title: string; config: FestivalConfig }>("/api/crises/undo", { method: "POST" }),
  resetSimulation: () => request<{ message: string; config: FestivalConfig }>("/api/crises/reset", { method: "POST" }),
  reoptimize: () =>
    request<{
      feasible: boolean;
      status: string;
      runtime_ms: number;
      total_cost: number;
      remaining_budget: number;
      explanation: string;
    }>("/api/solver/reoptimize", { method: "POST" }),
};
