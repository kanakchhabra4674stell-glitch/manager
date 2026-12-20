import React, { useEffect, useState } from "react";
import { RotateCcw, Save } from "lucide-react";
import { api } from "@/lib/api";
import type { FestivalConfig } from "@/types/festival";
import { formatINR } from "@/lib/format";
import {
  AlertBanner,
  Button,
  Input,
  LoadingState,
  PageHeader,
  Panel,
  PanelHeader,
} from "@/components/ui/primitives";

export function SettingsPage({ onGlobalChange }: { onGlobalChange: () => void }) {
  const [config, setConfig] = useState<FestivalConfig | null>(null);
  const [weights, setWeights] = useState({
    weight_completed: 500,
    weight_priority: 500,
    weight_stability: 60,
    weight_venue_fit: 10,
    weight_budget_efficiency: 1,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);

  const loadConfig = async () => {
    setLoading(true);
    try {
      const c = await api.getConfig();
      setConfig(c);
      setWeights({
        weight_completed: c.weight_completed,
        weight_priority: c.weight_priority,
        weight_stability: c.weight_stability,
        weight_venue_fit: c.weight_venue_fit,
        weight_budget_efficiency: c.weight_budget_efficiency,
      });
      setMsg(null);
    } catch (error) {
      setMsg({
        tone: "error",
        text: error instanceof Error ? error.message : "Failed to load settings.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const saveWeights = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const updated = await api.updateWeights(weights);
      setConfig(updated);
      setMsg({ tone: "success", text: "OR-Tools CP-SAT objective weights saved. Future crisis runs will use these weights." });
      onGlobalChange();
    } catch (err: any) {
      setMsg({ tone: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await api.resetSimulation();
      setConfig(res.config);
      setWeights({
        weight_completed: res.config.weight_completed,
        weight_priority: res.config.weight_priority,
        weight_stability: res.config.weight_stability,
        weight_venue_fit: res.config.weight_venue_fit,
        weight_budget_efficiency: res.config.weight_budget_efficiency,
      });
      setMsg({ tone: "info", text: res.message });
      onGlobalChange();
    } catch (err: any) {
      setMsg({ tone: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Loading settings…" />;
  if (!config) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Engine Configuration" title="Settings" />
        <AlertBanner tone="error">{msg?.text || "Settings could not be loaded."}</AlertBanner>
        <Button variant="outline" onClick={loadConfig}>Try again</Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Engine Configuration"
        title="Settings"
        description="Tune soft optimization weights for the OR-Tools CP-SAT planning engine and manage local festival state."
      />

      {msg && <AlertBanner tone={msg.tone}>{msg.text}</AlertBanner>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Panel className="lg:col-span-7">
          <PanelHeader
            title="CP-SAT Soft Objective Weights"
            description="Hard constraints (capacity, budget ceiling, no overlaps, completed lock) are never relaxed regardless of these weights."
          />
          <form onSubmit={saveWeights} className="space-y-3.5 p-4 text-[13px]">
            {[
              {
                key: "weight_completed",
                label: "Completed / Active Event Preservation",
                hint: "Base reward per active event kept on the schedule.",
                min: 100,
                max: 10000,
              },
              {
                key: "weight_priority",
                label: "Priority Multiplier",
                hint: "Multiplies priority score (critical=10, high=5, medium=2, low=1).",
                min: 10,
                max: 5000,
              },
              {
                key: "weight_stability",
                label: "Schedule Stability",
                hint: "Penalizes unnecessary venue changes or time shifts.",
                min: 0,
                max: 1000,
              },
              {
                key: "weight_venue_fit",
                label: "Venue Capacity Utilization Fit",
                hint: "Prefers right-sized rooms (e.g. 200/220) over oversized halls (200/600).",
                min: 0,
                max: 500,
              },
              {
                key: "weight_budget_efficiency",
                label: "Budget Efficiency Tie-Breaker",
                hint: "Small reward per ₹1,000 remaining headroom.",
                min: 0,
                max: 100,
              },
            ].map((item) => (
              <div key={item.key} className="grid grid-cols-1 gap-1.5 sm:grid-cols-12 sm:items-center">
                <div className="sm:col-span-8">
                  <label className="font-medium text-ink">{item.label}</label>
                  <p className="text-[11.5px] text-ink-muted">{item.hint}</p>
                </div>
                <div className="sm:col-span-4">
                  <Input
                    type="number"
                    min={item.min}
                    max={item.max}
                    value={(weights as any)[item.key]}
                    onChange={(e) =>
                      setWeights({ ...weights, [item.key]: Number(e.target.value) })
                    }
                  />
                </div>
              </div>
            ))}
            <div className="flex justify-end pt-2">
              <Button type="submit" variant="primary" loading={saving}>
                <Save className="h-3.5 w-3.5" /> Save Solver Weights
              </Button>
            </div>
          </form>
        </Panel>

        <div className="space-y-4 lg:col-span-5">
          <Panel>
            <PanelHeader title="Festival Metadata" />
            <div className="divide-y divide-border text-[12.5px]">
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-ink-muted">Festival</span>
                <span className="min-w-0 break-words text-right font-medium text-ink">{config.name}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-ink-muted">Institution</span>
                <span className="min-w-0 break-words text-right font-medium text-ink">{config.institution}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-ink-muted">Attendees</span>
                <span className="tabular-nums font-medium text-ink">{config.total_attendees.toLocaleString("en-IN")}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-ink-muted">Initial Budget</span>
                <span className="tabular-nums font-medium text-ink">{formatINR(config.initial_budget)}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-ink-muted">Active Budget</span>
                <span className="tabular-nums font-medium text-ink">{formatINR(config.current_budget)}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-ink-muted">Slot Granularity</span>
                <span className="tabular-nums font-medium text-ink">{config.slot_minutes} minutes</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-ink-muted">Solver Engine</span>
                <span className="font-mono text-[11.5px] font-medium text-forest">OR-Tools CP-SAT</span>
              </div>
            </div>
          </Panel>

          <Panel className="p-4">
            <h3 className="text-[13.5px] font-semibold text-ink">Reset Local Festival State</h3>
            <p className="mt-1 text-[12px] text-ink-secondary">
              Clears all simulated crises, restores ₹5,00,000 budget, reopens all 10 venues, restores all 50
              volunteers, and re-seeds the 30-event conflict-free baseline.
            </p>
            <Button variant="danger" className="mt-3" loading={saving} onClick={handleReset}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset All Festival Data
            </Button>
          </Panel>
        </div>
      </div>
    </div>
  );
}
