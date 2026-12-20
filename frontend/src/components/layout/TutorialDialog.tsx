import { useEffect, useRef, useState, type RefObject } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/primitives";

const STORAGE_KEY = "festrescue-tutorial-complete";

const STEPS = [
  {
    title: "Your operations at a glance",
    description:
      "The Command Center brings together schedule health, budget, volunteer coverage, venue capacity, and current alerts.",
    to: "/",
    link: "Open Command Center",
  },
  {
    title: "Keep the festival on schedule",
    description:
      "Review the day-by-day venue timetable, filter sessions, and open an event to inspect its staffing and placement details.",
    to: "/schedule",
    link: "View Festival Schedule",
  },
  {
    title: "Manage people, places, and costs",
    description:
      "Update event details, venue availability, volunteer coverage, and budget information from their dedicated sections.",
    to: "/events",
    link: "Manage Events",
  },
  {
    title: "Prepare for the unexpected",
    description:
      "Use the Crisis Simulator to model disruptions and review how the planner adjusts assignments while respecting constraints.",
    to: "/simulator",
    link: "Explore Crisis Simulator",
  },
  {
    title: "Review decisions and tune the planner",
    description:
      "Change History records schedule revisions. Settings lets you adjust solver preferences and restore the baseline when needed.",
    to: "/history",
    link: "Review Change History",
  },
];

export function shouldShowTutorial() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "true";
  } catch {
    return true;
  }
}

export function completeTutorial() {
  try {
    window.localStorage.setItem(STORAGE_KEY, "true");
  } catch {
    // Keep the tutorial usable if browser storage is unavailable.
  }
}

export function TutorialDialog({
  open,
  onClose,
  returnFocusRef,
}: {
  open: boolean;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLButtonElement>;
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const step = STEPS[stepIndex];

  useEffect(() => {
    if (!open) return;

    setStepIndex(0);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        completeTutorial();
        onClose();
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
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
      returnFocusRef.current?.focus();
    };
  }, [open, onClose, returnFocusRef]);

  if (!open) return null;

  const finish = () => {
    completeTutorial();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/35 p-3 sm:p-6">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-title"
        aria-describedby="tutorial-description"
        className="flex max-h-[90vh] max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-panel"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-navy">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              FestRescue quick tour
            </div>
            <p className="mt-1.5 text-[12px] text-ink-muted" aria-live="polite">
              Step {stepIndex + 1} of {STEPS.length}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={finish}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40"
            aria-label="Close tutorial"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-7">
          <div className="mb-5 flex gap-1.5" aria-hidden="true">
            {STEPS.map((item, index) => (
              <span
                key={item.title}
                className={`h-1.5 flex-1 rounded-full ${index <= stepIndex ? "bg-navy" : "bg-surface-muted"}`}
              />
            ))}
          </div>
          <h2 id="tutorial-title" className="font-display text-2xl font-medium tracking-tight text-ink">
            {step.title}
          </h2>
          <p id="tutorial-description" className="mt-2 text-[14px] leading-relaxed text-ink-secondary">
            {step.description}
          </p>
          <Link
            to={step.to}
            onClick={finish}
            className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-md text-[13px] font-semibold text-navy underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40"
          >
            {step.link}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-canvas/60 px-4 py-3 sm:px-6">
          <Button variant="ghost" onClick={finish} className="min-h-10 px-3">
            Skip tour
          </Button>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setStepIndex((index) => Math.max(0, index - 1))}
              disabled={stepIndex === 0}
              className="min-h-10 px-3"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </Button>
            {stepIndex < STEPS.length - 1 ? (
              <Button
                variant="primary"
                onClick={() => setStepIndex((index) => Math.min(STEPS.length - 1, index + 1))}
                className="min-h-10 px-3"
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : (
              <Button variant="primary" onClick={finish} className="min-h-10 px-3">
                <Check className="h-4 w-4" aria-hidden="true" />
                Finish
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
