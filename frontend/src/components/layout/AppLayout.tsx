import React, { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Bell,
  Building2,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  History,
  IndianRupee,
  LayoutDashboard,
  ListChecks,
  Menu,
  Settings,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import type { AlertItem, FestivalConfig } from "@/types/festival";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/primitives";
import { formatTimestamp } from "@/lib/format";

const NAV_ITEMS = [
  { to: "/", label: "Command Center", icon: LayoutDashboard },
  { to: "/schedule", label: "Festival Schedule", icon: CalendarClock },
  { to: "/events", label: "Events", icon: ListChecks },
  { to: "/venues", label: "Venues", icon: Building2 },
  { to: "/volunteers", label: "Volunteers", icon: Users },
  { to: "/budget", label: "Budget", icon: IndianRupee },
  { to: "/simulator", label: "Crisis Simulator", icon: ShieldAlert, highlight: true },
  { to: "/history", label: "Change History", icon: History },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function AppLayout({
  config,
  alerts,
  onResolveAlert,
  children,
}: {
  config: FestivalConfig | null;
  alerts: AlertItem[];
  onResolveAlert: (id: number) => void;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const location = useLocation();

  const unresolved = alerts.filter((a) => !a.resolved);
  const simState = config?.simulation_state || "baseline";

  const sidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[#F1EFE9] border-r border-border">
      {/* Brand */}
      <div className="flex h-14 items-center justify-between border-b border-border px-3.5">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-navy text-white">
            <ShieldAlert className="h-4 w-4" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 leading-none">
              <span className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">
                FestRescue
              </span>
              <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.08em] text-ink-muted">
                Operations Console
              </p>
            </div>
          )}
        </div>
        {isMobile ? (
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded p-1 text-ink-muted hover:bg-surface hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden rounded p-1 text-ink-muted hover:bg-surface hover:text-ink lg:block"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>

      {/* Nav links */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
        {NAV_ITEMS.map(({ to, label, icon: Icon, highlight }) => {
          const isActive = to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);
          return (
            <NavLink
              key={to}
              to={to}
              onClick={() => isMobile && setMobileOpen(false)}
              className={cn(
                "group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors",
                isActive
                  ? "bg-surface text-ink shadow-subtle border border-border"
                  : "text-ink-secondary hover:bg-surface/65 hover:text-ink border border-transparent",
                highlight && !isActive && "text-crimson hover:text-crimson"
              )}
              title={collapsed && !isMobile ? label : undefined}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0",
                  isActive
                    ? highlight
                      ? "text-crimson"
                      : "text-navy"
                    : highlight
                    ? "text-crimson/80"
                    : "text-ink-muted group-hover:text-ink"
                )}
              />
              {(!collapsed || isMobile) && <span className="truncate">{label}</span>}
              {(!collapsed || isMobile) && highlight && config && config.active_crisis_count > 0 && (
                <span className="ml-auto rounded bg-crimson-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-crimson">
                  {config.active_crisis_count}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Solver Status Footer */}
      {(!collapsed || isMobile) && (
        <div className="border-t border-border p-3 text-[11.5px]">
          <div className="flex items-center justify-between text-ink-muted">
            <span>Planning Engine</span>
            <span className="font-mono text-[10.5px] font-medium text-forest">
              {config?.last_solver_status || "OPTIMAL"}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            OR-Tools CP-SAT · {config?.last_solver_runtime_ms || 0} ms
          </p>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-canvas">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden shrink-0 transition-all duration-200 lg:block sticky top-0 h-screen",
          collapsed ? "w-[60px]" : "w-[228px]"
        )}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-ink/30" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-full w-[248px]">{sidebarContent(true)}</aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Operational Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur-sm lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded p-1.5 text-ink-secondary hover:bg-surface-muted lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-[14px] font-semibold text-ink">
                  {config?.name || "Aarohan '26"}
                </span>
                <span className="hidden text-border-strong sm:inline">|</span>
                <span className="hidden truncate text-[12px] text-ink-muted sm:inline">
                  {config?.institution || "National Institute of Engineering & Design"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Festival Status & Simulation State */}
            <div className="hidden items-center gap-1.5 md:flex">
              <Badge tone="forest">
                <span className="h-1.5 w-1.5 rounded-full bg-forest" />
                Live Operations
              </Badge>
              {simState === "baseline" ? (
                <Badge tone="neutral">Baseline Plan</Badge>
              ) : simState === "infeasible" ? (
                <Badge tone="crimson">Infeasible Attempt</Badge>
              ) : (
                <Badge tone="amber">
                  Simulated · {config?.active_crisis_count || 0}{" "}
                  {config?.active_crisis_count === 1 ? "crisis" : "crises"}
                </Badge>
              )}
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="relative flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink"
                aria-label="Operational alerts"
              >
                <Bell className="h-4 w-4" />
                {unresolved.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-crimson px-1 font-mono text-[9.5px] font-semibold text-white">
                    {unresolved.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 z-30 mt-2 w-[340px] max-w-[90vw] rounded-lg border border-border bg-surface shadow-panel">
                    <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
                      <span className="text-[12.5px] font-semibold text-ink">
                        Alerts ({unresolved.length})
                      </span>
                      <button
                        onClick={() => setNotifOpen(false)}
                        className="text-[11.5px] text-ink-muted hover:text-ink"
                      >
                        Close
                      </button>
                    </div>
                    <div className="max-h-[340px] divide-y divide-border overflow-y-auto">
                      {unresolved.length === 0 ? (
                        <p className="px-4 py-6 text-center text-[12px] text-ink-muted">
                          All operational alerts resolved.
                        </p>
                      ) : (
                        unresolved.map((a) => (
                          <div key={a.id} className="px-3.5 py-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <Badge
                                tone={
                                  a.severity === "critical"
                                    ? "crimson"
                                    : a.severity === "warning"
                                    ? "amber"
                                    : "navy"
                                }
                              >
                                {a.severity}
                              </Badge>
                              <button
                                onClick={() => onResolveAlert(a.id)}
                                className="flex items-center gap-0.5 text-[11px] text-ink-muted hover:text-forest"
                                title="Mark resolved"
                              >
                                <Check className="h-3 w-3" /> Dismiss
                              </button>
                            </div>
                            <p className="mt-1.5 text-[12.5px] font-medium text-ink">{a.title}</p>
                            <p className="mt-0.5 text-[11.5px] leading-snug text-ink-secondary">
                              {a.message}
                            </p>
                            <p className="mt-1 font-mono text-[10px] text-ink-muted">
                              {formatTimestamp(a.created_at)}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* User profile */}
            <div className="flex items-center gap-2 border-l border-border pl-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-navy-soft text-[11px] font-semibold text-navy">
                RD
              </div>
              <div className="hidden leading-tight sm:block">
                <p className="text-[12px] font-medium text-ink">R. Deshpande</p>
                <p className="text-[10.5px] text-ink-muted">Ops Director</p>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 lg:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}
