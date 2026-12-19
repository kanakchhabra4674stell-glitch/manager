import React, { useEffect, useState } from "react";
import { ArrowRight, History, RotateCcw, Undo2 } from "lucide-react";
import { api } from "@/lib/api";
import type { ChangeLog } from "@/types/festival";
import { formatINR, formatTimestamp } from "@/lib/format";
import {
  AlertBanner,
  Badge,
  Button,
  EmptyState,
  LoadingState,
  PageHeader,
  Panel,
  StatusBadge,
} from "@/components/ui/primitives";

export function HistoryPage({ onGlobalChange }: { onGlobalChange: () => void }) {
  const [logs, setLogs] = useState<ChangeLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setError(null);
      setLogs(await api.getHistory());
    } catch (e: any) {
      setError(e.message || "Failed to load change history.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleUndo = async () => {
    setBusy(true);
    try {
      await api.undoCrisis();
      await load();
      onGlobalChange();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      await api.resetSimulation();
      await load();
      onGlobalChange();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingState label="Loading change audit log…" />;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Audit Trail & Decision Explanations"
        title="Change History"
        description="Chronological log of every crisis simulation, affected events, previous vs new assignments, solver runtime, and budget impact."
        actions={
          logs.length > 0 && (
            <Button variant="outline" loading={busy} onClick={handleReset}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset to Baseline
            </Button>
          )
        }
      />

      {error && <AlertBanner tone="error">{error}</AlertBanner>}

      {logs.length === 0 ? (
        <Panel>
          <EmptyState
            icon={History}
            title="No schedule revisions logged yet"
            description="Run the Demo Crisis or trigger a scenario from the Crisis Simulator to build an auditable decision log."
          />
        </Panel>
      ) : (
        <div className="space-y-4">
          {logs.map((log) => (
            <Panel key={log.id} className="overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-canvas/55 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11.5px] font-semibold text-navy">{log.crisis_id}</span>
                    <Badge
                      tone={
                        log.status === "applied"
                          ? "forest"
                          : log.status === "reverted"
                          ? "neutral"
                          : "crimson"
                      }
                    >
                      {log.status}
                    </Badge>
                    <Badge tone="neutral">
                      {log.solver_status} · {log.solver_runtime_ms} ms
                    </Badge>
                    <span className="font-mono text-[11px] text-ink-muted">
                      {formatTimestamp(log.timestamp)}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-[14.5px] font-semibold text-ink">{log.crisis_title}</h3>
                  <p className="mt-0.5 text-[12.5px] text-ink-secondary">{log.crisis_description}</p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="text-right">
                    <p className="text-[10.5px] uppercase tracking-wider text-ink-muted">Spend Impact</p>
                    <p
                      className={`font-mono text-[13px] font-semibold tabular-nums ${
                        log.total_budget_impact < 0
                          ? "text-forest"
                          : log.total_budget_impact > 0
                          ? "text-crimson"
                          : "text-ink-muted"
                      }`}
                    >
                      {log.total_budget_impact > 0 ? "+" : ""}
                      {formatINR(log.total_budget_impact)}
                    </p>
                  </div>
                  {log.can_undo && (
                    <Button variant="outline" size="sm" loading={busy} onClick={handleUndo}>
                      <Undo2 className="h-3.5 w-3.5" /> Undo
                    </Button>
                  )}
                </div>
              </div>

              <div className="px-4 py-2.5 text-[12px] text-ink-secondary border-b border-border bg-surface">
                {log.explanation}
              </div>

              {log.changes.length > 0 && (
                <div className="divide-y divide-border">
                  {log.changes.map((c) => (
                    <div
                      key={`${log.id}-${c.event_id}`}
                      className="grid grid-cols-1 gap-2 px-4 py-2.5 text-[12px] md:grid-cols-12 md:items-center"
                    >
                      <div className="md:col-span-3">
                        <span className="font-mono text-[11px] text-ink-muted mr-1.5">{c.event_id}</span>
                        <span className="font-medium text-ink">{c.event_name}</span>
                      </div>
                      <div className="md:col-span-4 text-ink-secondary">
                        <span>{c.previous_assignment}</span>
                        <ArrowRight className="mx-1.5 inline h-3 w-3 text-ink-muted" />
                        <span className="font-medium text-ink">{c.new_assignment}</span>
                      </div>
                      <div className="md:col-span-4 text-ink-muted">{c.reason}</div>
                      <div className="flex items-center justify-between md:col-span-1 md:justify-end">
                        <StatusBadge status={c.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
