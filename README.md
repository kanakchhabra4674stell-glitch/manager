# FestRescue — Intelligent Festival Crisis Management System

FestRescue is a deterministic college festival planning and crisis operations platform built with **FastAPI**, **Google OR-Tools CP-SAT**, **SQLAlchemy**, **React + TypeScript**, **Tailwind CSS**, and **Recharts**.

It models a realistic 2-day inter-college festival (**Aarohan '26**) with **5,000 attendees**, **50 volunteers**, **10 venues**, **30 events**, and an initial **₹5,00,000** budget. When disruptions occur (budget cuts, venue closures, speaker cancellations, sponsor withdrawals, volunteer shortages, or delays), the backend optimization engine recalculates a conflict-free upcoming schedule while keeping completed events locked.

---

## Architecture

```
hackthon/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI entry point, CORS, DB seeding on startup
│   │   ├── database.py        # SQLAlchemy (SQLite local default; PostgreSQL via DATABASE_URL)
│   │   ├── models.py          # ORM entities (FestivalConfig, Venue, Speaker, Volunteer, Sponsor, Event, EventVolunteer, CrisisSnapshot, ChangeLog, AlertItem)
│   │   ├── schemas.py         # Pydantic v2 validation schemas
│   │   ├── seed.py            # Realistic Aarohan '26 dataset (30 events, 10 venues, 50 volunteers, 12 speakers, 4 sponsors)
│   │   ├── solver.py          # Two-stage Google OR-Tools CP-SAT engine + independent constraint verifier
│   │   ├── crisis_service.py  # Crisis mutation, pre-crisis snapshots, Demo Crisis, Undo & Reset
│   │   ├── analytics.py       # Live conflict detection, KPIs, budget ledger, utilization metrics
│   │   └── routers/api.py     # REST API endpoints (/api/*)
│   ├── tests/
│   │   └── test_solver_and_api.py
│   └── requirements.txt
└── frontend/
    └── src/
        ├── pages/             # 9 operational views (Command Center, Schedule, Events, Venues, Volunteers, Budget, Crisis Simulator, History, Settings)
        ├── components/        # Reusable UI primitives, sidebar/header shell, event detail side panel
        ├── lib/               # Typed API client, INR & time formatters
        └── types/             # TypeScript domain interfaces
```

## Planning Engine (OR-Tools CP-SAT)

FestRescue **does not** use an LLM for scheduling decisions. All schedule revisions run deterministically through a two-stage **Google OR-Tools CP-SAT** model (`backend/app/solver.py`):

### Hard Constraints (never violated)
- Completed/locked events remain fixed at their original venue, day, and time slot.
- Venue capacity >= event attendee requirement.
- Venue availability and allowed venue types.
- Venue operating hours (no booking outside open/close window).
- No overlapping bookings for the same venue (`AddNoOverlap`).
- No overlapping assignments for the same speaker (`AddNoOverlap`).
- Speaker availability (optionally cancels event or flags it `at_risk`).
- Event dependency ordering (prerequisite must remain active and finish before dependent starts).
- Total planned expenditure (`event_cost + venue.setup_cost`) <= `current_budget`.
- Exact volunteer staffing (Stage 2 CP-SAT): minimum staffing strictly met, volunteer availability, shift hours, max daily hours, and **zero volunteer double-bookings**.

### Soft Optimization Objective (configurable in Settings)
Weighted maximization of:
1. Total active events preserved
2. High-priority event preservation (`critical=10`, `high=5`, `medium=2`, `low=1`)
3. Schedule stability (minimum unnecessary venue/time movement)
4. Right-sized venue capacity utilization fit (e.g., 200/220 beats 200/600)
5. Budget efficiency tie-breaker

An independent post-solve verifier (`verify_solution_constraints`) checks every returned schedule before persisting it. If no feasible schedule exists (for example, completed commitments exceed a reduced budget), the solver explicitly reports `INFEASIBLE` with exact deficit details and suggested remedies.

---

## Required Demo Crisis Scenario

Clicking **Run Demo Crisis** (on the Command Center or Crisis Simulator) executes `POST /api/crises/demo` against the live OR-Tools CP-SAT engine:

1. Starts from clean baseline: 5,000 attendees, 50 volunteers, 10 venues, 30 events, **₹5,00,000** budget.
2. Reduces budget by **30%** to **₹3,50,000**.
3. Closes **Innovation Hall (`VEN-03`, cap 240)** — causing **`EVT-11` (Applied AI & Systems Workshop, 200 attendees)** to lose its venue.
4. Evaluates all replacement venues including:
   - **Venue A (`VEN-04`, Seminar Room A, cap 120)** → **REJECTED** (short by 80 seats)
   - **Venue B (`VEN-05`, Lecture Theatre B, cap 220)** → **SELECTED** (91% capacity fit, saves ₹1,000 in setup fee, open at original slot)
5. Preserves all **5 completed events** unchanged, cancels only the lowest-utility upcoming events needed to stay <= ₹3,50,000, verifies 0 conflicts, and records the complete venue evaluation trace and event-level change log.

---

## Local Setup

### Prerequisites
- Python **3.11–3.13** (3.13 recommended for pre-built OR-Tools wheels on macOS arm64)
- Node.js **18+** and npm

### 1. Backend
```bash
cd backend
python3.13 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
API docs are available at `http://localhost:8000/docs`. The SQLite database (`backend/festrescue.db`) initializes and seeds automatically on startup.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api` requests to `http://127.0.0.1:8000`.

### 3. Automated Tests
```bash
backend/.venv/bin/pytest backend/tests -v
```
Frontend tutorial regression test and production build:
```bash
cd frontend
npm test
npm run build
```
Tests cover:
- Baseline seed integrity (5,000 attendees, 10 venues, 50 volunteers, 30 events, ₹5,00,000, 0 conflicts)
- Venue capacity violation rejection
- Time overlap / conflicting venue booking rejection
- Completed event immutability (API + solver)
- Exact Demo Crisis case (budget -> ₹3,50,000, Venue A rejected, Venue B selected)
- Speaker cancellation
- Single and dual venue closures
- Sponsor withdrawal
- Volunteer double-booking prevention
- Volunteer team unavailability
- Honest `INFEASIBLE` reporting on budget overflow
- Event delay + Undo + Reset simulation

The frontend opens a quick tour for first-time visitors; use **Tour** in the header to replay it later.

---

## Key API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/dashboard` | KPIs, timeline, alerts, charts, conflict summary |
| `GET` / `POST` / `PATCH` | `/api/events` | List, filter, create (validated), and update events |
| `GET` / `PATCH` | `/api/venues` | Venue inventory, utilization, compatibility, availability |
| `GET` / `PATCH` | `/api/volunteers` | 50 volunteer profiles, shifts, conflict status |
| `GET` | `/api/volunteers/analytics` | Team utilization & skill coverage |
| `GET` | `/api/budget` | INR budget position, sponsors, event costs, crisis impacts |
| `POST` | `/api/crises/simulate` | Apply any of 7 crisis types and re-solve with CP-SAT |
| `POST` | `/api/crises/demo` | Execute exact required Demo Crisis scenario |
| `POST` | `/api/crises/undo` | Revert latest applied crisis via snapshot |
| `POST` | `/api/crises/reset` | Reset festival to clean ₹5,00,000 baseline |
| `GET` | `/api/history` | Full audit trail & decision explanations |
| `GET` / `PUT` | `/api/config/weights` | Inspect or tune CP-SAT soft objective weights |

---

## Deployment

### Deploy the frontend and backend together (Render)
The repository includes a Render Blueprint that creates both the FastAPI backend and the React frontend in one setup:

1. In the [Render Dashboard](https://dashboard.render.com), choose **New → Blueprint**.
2. Connect this repository (or your fork) and select `render.yaml`.
3. Choose **Apply** to create `festrescue-api` and `festrescue-web`.

The Blueprint builds the frontend with the backend's public URL, configures the API health check and client-side routes, and allows the frontend's `onrender.com` origin through the backend CORS policy. Later pushes to the connected branch deploy the services through the same Blueprint.

### Database
The Blueprint does not create a database. The backend defaults to SQLite (`backend/festrescue.db`), which is not durable across Render instance replacements. For persistent production data, set `DATABASE_URL` to a PostgreSQL or Supabase connection string (both `postgres://` and `postgresql://` are supported).

### Separate deployments
If you prefer separate hosting providers, configure the backend and frontend individually:

#### Backend (Render / Railway)
- Root directory: `backend`
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Optional env vars: `DATABASE_URL`, `CORS_ORIGINS`

#### Frontend (Vercel / Netlify)
- Root directory: `frontend`
- Build command: `npm run build`
- Output directory: `dist`
- Env var: `VITE_API_URL=https://<your-backend-url>`
- Includes `frontend/vercel.json` for SPA client-side routing.

---

## Design Notes

FestRescue uses a refined light operations palette: warm off-white canvas (`#F7F6F2`), crisp white surfaces, thin warm borders (`#E2DFD7`), deep charcoal typography (`#181B1F`), muted navy (`#1E324A`) primary actions, forest green (`#1F5740`) completion/feasibility states, and restrained amber/crimson alerts. Typography pairs **Inter** (with tabular numerals for KPIs and INR ledgers) with **Newsreader** for titles and **JetBrains Mono** for identifiers and time slots.
