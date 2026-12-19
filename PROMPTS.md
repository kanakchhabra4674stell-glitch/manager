# PROMPTS.md — Development Log & AI Usage Documentation

This document records the actual prompts, architectural decisions, debugging discoveries, fixes, and verification steps used while building **FestRescue**.

---

## 1. Initial Development Prompt

The project was initiated with the full product specification requesting:

- A production-quality college festival planning and crisis management platform named **FestRescue**
- Core dataset: 5,000 attendees, 50 volunteers, 10 venues, 30 events, ₹5,00,000 budget, 2-day schedule with realistic names and dependencies
- Nine pages: Command Center Dashboard, Festival Schedule (interactive timetable), Events, Venues, Volunteers, Budget (INR), Crisis Simulator (7 crisis types + BEFORE vs AFTER comparison + Reset/Undo), Change History, and Settings
- Deterministic planning engine in Python using **FastAPI** and **Google OR-Tools CP-SAT** (no LLM-based scheduling)
- Exact Required Demo Case: 30% budget drop to ₹3,50,000 + closure of the venue hosting a 200-attendee workshop, explicitly rejecting Venue A (capacity 120) and evaluating/assigning Venue B (capacity 220) while preserving completed events
- Refined light editorial/operations UI (Inter + Newsreader, warm off-white background, muted navy and forest green accents, restrained amber/crimson alerts)
- Automated test suite, README.md, and PROMPTS.md

---

## 2. Key Architectural Decisions Made During Implementation

- **Runtime selection**: Selected Python 3.13 virtual environment (`backend/.venv`) to ensure native macOS arm64 wheels for `ortools-9.15.6755`, `fastapi`, `sqlalchemy`, and `pydantic`.
- **Two-stage CP-SAT Solver (`backend/app/solver.py`)**:
  - **Stage 1**: Jointly assigns event activation (`active[e]`), day, start slot, and venue using `AddNoOverlap` for both venues and speakers, hard budget ceiling (`sum(event_cost + venue.setup_cost) <= budget`), dependency ordering (`global_start >= dep_global_end`), operating hours, and aggregate volunteer supply bounds.
  - **Stage 2**: Runs a dedicated exact CP-SAT volunteer assignment model enforcing minimum staffing, shift windows, max daily hours, and zero double-bookings while maximizing skill matches. Conflict cuts feed back into Stage 1 if a schedule cannot be staffed exactly.
  - **Independent post-solve verifier**: `verify_solution_constraints` validates every returned schedule before writing to the database so an infeasible state is never silently returned.
- **Snapshot-based Undo & Reset**: Full mutable state snapshots (`CrisisSnapshot`) guarantee exact rollback on Undo and clean re-seeding on Reset Simulation.
- **Cost Model**: Clear per-event accounting where `total_cost = event_cost + venue.setup_cost`. Moving an event to a cheaper feasible venue (e.g., `VEN-03` ₹6,500 → `VEN-05` ₹5,500) genuinely saves ₹1,000.

---

## 3. Bugs Encountered & Fixes Applied

### Issue 1: Initial seeded total expenditure exceeded ₹5,00,000
- **Discovery**: Adding up all 30 seeded events plus per-event venue setup costs initially totaled ₹5,39,000 (> ₹5,00,000 budget).
- **Fix**: Rebalanced `setup_cost` and `event_cost` across venues and events in `backend/app/seed.py` so the clean baseline totals **₹4,69,000** (leaving ₹31,000 reserve under ₹5,00,000 while still forcing genuine reprioritization when budget drops 30% to ₹3,50,000).

### Issue 2: Objective weights allowed two low-priority events to outweigh one critical event
- **Discovery**: With initial default weights (`completed=1000, priority=250`, scores `4..1`), two low-priority events (2,500 pts) outscored a critical flagship event (2,000 pts), causing `EVT-30` (Pro-Night Finale) to be dropped during the first Demo Crisis test run.
- **Fix**: Tuned defaults in `backend/app/models.py`, `backend/app/solver.py`, and `backend/app/seed.py` to `completed=500, priority=500, stability=60, venue_fit=10` and `priority_score` mapping `critical=10, high=5, medium=2, low=1`. Re-verified solver runtime stayed fast (~285 ms `OPTIMAL`) with far fewer unnecessary event moves.

### Issue 3: Completed events flagged as violating post-completion venue closures
- **Discovery**: In `test_venue_closure_and_two_venues_close`, closing `VEN-10` (Conference Suite C) failed verification because already-completed event `EVT-05` had taken place in `VEN-10` earlier that morning.
- **Fix**: Updated `verify_solution_constraints` (`backend/app/solver.py`) and live conflict detection (`backend/app/analytics.py`) to skip availability checks for locked/completed events that finished prior to the venue closure.

### Issue 4: TypeScript build errors on `import.meta.env` and `CrisisResponse.suggestions`
- **Discovery**: Running `npm --prefix frontend run build` caught missing Vite client types (`TS2339: Property 'env' does not exist on type 'ImportMeta'`) and `lastResponse.suggestions` (which lives at `lastResponse.change_log.suggestions`).
- **Fix**: Added `frontend/src/vite-env.d.ts` (`/// <reference types="vite/client" />`) and updated `CrisisSimulatorPage.tsx` to read `lastResponse.change_log.suggestions`. Rebuilt cleanly with zero errors.

---

## 4. Testing & Verification Commands

- Backend automated tests (12/12 passing):
  ```bash
  backend/.venv/bin/pytest backend/tests -v
  ```
- Frontend production type-check & build:
  ```bash
  npm --prefix frontend run build
  ```
- Direct Demo Crisis solver verification:
  - Baseline: 30 active events, 5 completed, ₹4,69,000 planned spend within ₹5,00,000, 0 conflicts.
  - Demo Crisis (`OPTIMAL`, ~285 ms): budget dropped to ₹3,50,000; `VEN-03` closed; `VEN-04` (cap 120) **REJECTED** (short by 80 seats); `VEN-05` (cap 220) **SELECTED** for `EVT-11` (91% fit, saves ₹1,000); all 5 completed events preserved; 0 conflicts; total spend <= ₹3,50,000.

---

## 5. Template for Future Session Prompts

When iterating further, append new entries here:

- **Date / Step**:
- **Prompt Summary**:
- **Changes Made**:
- **Verification Result**:
