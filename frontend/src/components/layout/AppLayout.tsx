import React, { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Bell,
  BookOpen,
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
import { shouldShowTutorial, TutorialDialog } from "@/components/layout/TutorialDialog";
import { AlertBanner, Button } from "@/components/ui/primitives";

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
  chromeError,
  onRetryChrome,
  onResolveAlert,
  children,
}: {
  config: FestivalConfig | null;
  alerts: AlertItem[];
  chromeError: string | null;
  onRetryChrome: () => void;
  onResolveAlert: (id: number) => void;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const location = useLocation();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const tutorialButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (shouldShowTutorial()) setTutorialOpen(true);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    mobileCloseRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        menuButtonRef.current?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      const drawer = document.querySelector<HTMLElement>('[aria-label="Primary navigation"]');
      const focusable = drawer?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen]);

  const closeTutorial = useCallback(() => {
    setTutorialOpen(false);
  }, []);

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
            ref={isMobile ? mobileCloseRef : undefined}
            type="button"
            onClick={() => {
              setMobileOpen(false);
              menuButtonRef.current?.focus();
            }}
            className="flex h-10 w-10 items-center justify-center rounded text-ink-muted hover:bg-surface hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden h-10 w-10 items-center justify-center rounded text-ink-muted hover:bg-surface hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40 lg:flex"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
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
              onClick={() => {
                if (isMobile) {
                  setMobileOpen(false);
                  menuButtonRef.current?.focus();
                }
              }}
              className={cn(
                "group flex min-h-10 items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40",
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
          <div
            className="fixed inset-0 bg-ink/30"
            aria-hidden="true"
            onClick={() => {
              setMobileOpen(false);
              menuButtonRef.current?.focus();
            }}
          />
          <aside id="primary-navigation" role="dialog" aria-modal="true" aria-label="Primary navigation" className="relative z-10 h-full w-[84vw] max-w-[280px]">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Operational Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur-sm lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded text-ink-secondary hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40 lg:hidden"
              aria-label="Open menu"
              aria-expanded={mobileOpen}
              aria-controls={mobileOpen ? "primary-navigation" : undefined}
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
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

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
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

            <button
              ref={tutorialButtonRef}
              type="button"
              onClick={() => setTutorialOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-border bg-surface px-2 text-[12px] font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40 sm:px-2.5"
              aria-label="Open FestRescue tutorial"
              aria-haspopup="dialog"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Tour</span>
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40"
                aria-label="Operational alerts"
                aria-expanded={notifOpen}
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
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
        <main className="mx-auto w-full max-w-[1440px] min-w-0 flex-1 px-3 py-4 sm:px-4 sm:py-5 lg:px-6">
          {chromeError && (
            <AlertBanner
              tone="error"
              title="Unable to refresh festival status"
              className="mb-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{chromeError}</span>
                <Button variant="outline" size="sm" onClick={onRetryChrome}>
                  Retry
                </Button>
              </div>
            </AlertBanner>
          )}
          {children}
        </main>
      </div>
      <TutorialDialog
        open={tutorialOpen}
        onClose={closeTutorial}
        returnFocusRef={tutorialButtonRef}
      />
    </div>
  );
}
