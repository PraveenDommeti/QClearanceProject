# QClearance Phase-II Backend API & Architecture Guide

> **Scope disclaimer:** This software is an **academic/research simulation and decision-support prototype**. It is **not** an operational air-traffic control (ATC) system, certified safety system, or automatic aircraft-control system. All default parameters and generated values are synthetic.

## Quick Start

### 1. Run Backend (FastAPI + SQLite)

```bash
uvicorn backend.app:app --reload --port 8000
```

Interactive OpenAPI documentation is served at `http://localhost:8000/docs`.

### 2. Run Backend Tests (47 tests: 12 Phase-I + 35 Phase-II)

```bash
python -m unittest discover -s backend/tests -v
```

### 3. Run Frontend Connected to Backend

```bash
npm run dev
```

Vite proxies `/api/*` to `http://127.0.0.1:8000` (configured in `vite.config.ts`). Override with `VITE_API_BASE_URL` when deploying separately. Open `/research/phase2` for the live Phase-II Workbench.

---

## Architecture Separation

- **Phase-I (`backend/modules/scenario_generator.py`, `fuzzy_priority.py`, `topsis.py`, `pipeline.py`, `evaluation.py`)**:
  Operates strictly on the six operating-condition templates `S1`–`S6` (`risk`, `complexity`, `time_criticality`, `training_value`). These are **not** individual aircraft.
- **Phase-I Placeholder (`backend/modules/future_sequencing.py`)**:
  Retained for Phase-I backward-compatibility tests (`NotImplementedError`).
- **Phase-II (`backend/modules/runway/`)**:
  Aircraft-level runway sequencing subsystem using `AircraftInput`, `RunwayConfig`, and `TrafficInstance`:
  - Criteria: `fuel_urgency` (0.30), `weather_impact` (0.20), `delay_urgency` (0.20), `emergency_severity` (0.30) — all benefit-oriented on `[0, 10]`. `training_value` is excluded.
  - Priority policy:
    - Default `topsis_only`: `priority_score = topsis_score` in `[0, 1]`, `priority_weight = 1 + 9 * priority_score` in `[1, 10]`. Fuzzy output (`fuzzy_score`, `fuzzy_label`, `triggered_rules`) is retained strictly as explanatory urgency output.
    - Optional `blended`: `priority_score = alpha * (fuzzy_score / 10) + (1 - alpha) * topsis_score` (explicitly exposes `blend_alpha` and warns about potential double-counting).
  - Independent execution: One immutable `TrafficInstance` + one `PriorityConfig` -> `FCFS`, `GREEDY` (`priority_first` and/or `incremental_cost`), `GA` (OX1 permutation GA), and `QUBO` (time-indexed QUBO solved by custom classical simulated annealing) run independently with deep-copied inputs.
  - Shared hard-constraint validator (`feasibility.py`) and common metric evaluator (`metrics.py`).
  - SQLite persistence (`backend/data/qclearance_runs.db`, configurable via `QCLEARANCE_DB_PATH`).

---

## Configuration Files (`backend/data/`)

| File | Purpose |
| :--- | :--- |
| `scenarios.json` | Phase-I `S1`–`S6` operating-condition templates and Phase-II traffic generation profiles (`S6` defaults to full runway closure). |
| `fuzzy_config.json` | Phase-I scenario-level Mamdani fuzzy rules. |
| `topsis_config.json` | Phase-I scenario-level TOPSIS weights. |
| `aircraft_fuzzy_config.json` | Phase-II aircraft-level Mamdani rules (`Low`, `Medium`, `High`, `Critical`). |
| `aircraft_topsis_config.json` | Phase-II aircraft-level weights (`0.30/0.20/0.20/0.30`), `priority_mode`, `blend_alpha`, `emergency_threshold`. |
| `runway_config.json` | Default runway horizon, uniform symmetric separation, GA params, QUBO adaptive/fixed (`A=B=50`) params, and solver labels. |

---

## API Routes

### Health & Methodology
- `GET /api/health`
- `GET /api/methodology`

### Phase-I Preserved Routes (S1–S6 Operating-Condition Templates Only)
- `GET /api/scenarios`
- `POST /api/scenarios/generate`
- `POST /api/fuzzy/evaluate`
- `POST /api/topsis/rank`
- `GET /api/phase1/results`
- `POST /api/phase1/run`
- `GET /api/phase1/export.csv`
- `GET /api/phase1/export.json`

### Phase-II Aircraft-Level Runway Sequencing Routes
- `GET /api/runway/config` — runway, algorithm, priority, and fuzzy defaults.
- `GET /api/runway/algorithms` — available families, Greedy strategies, and solver notes.
- `POST /api/runway/traffic/generate` — generate `N` individual aircraft for `S1`–`S6` or `CUSTOM`.
- `POST /api/runway/traffic/validate` — validate aircraft inputs, horizon, and open slot capacity.
- `POST /api/runway/priority/calculate` — compute per-aircraft fuzzy explanations, TOPSIS rank, and shared `priority_score`/`priority_weight`.
- `POST /api/runway/sequencing/compare` — run selected methods independently (`greedy_strategy`: `"priority_first"`, `"incremental_cost"`, or `"both"` for the 5-method paper comparison), validate, evaluate, recommend, and save to SQLite.
- `POST /api/runway/sequencing/{algorithm}` — run a single algorithm (`fcfs`, `greedy`, `ga`, `qubo`) for debugging.
- `POST /api/runway/sequencing/validate` — independently validate and score any supplied schedule.
- `GET /api/runway/experiments` — list persisted runs.
- `GET /api/runway/experiments/{run_id}` — retrieve full reproducible snapshot.
- `GET /api/runway/experiments/{run_id}/export.csv` — export method summary + assignments + recommendation.
- `GET /api/runway/experiments/{run_id}/export.json` — export full JSON snapshot.
- `POST /api/runway/experiments/{run_id}/review` — submit `APPROVE`, `REJECT`, or `MODIFY` (revalidates edits; blocks approving infeasible schedules).
- `GET /api/runway/experiments/{run_id}/review` — retrieve review status and full audit history.

---

## Known Limitations & Design Boundaries

- **Solver backend:** Uses a pure-Python **custom classical Simulated Annealing** solver (`custom_classical_sa`). It does **not** claim D-Wave Ocean or quantum hardware execution. Optional `dimod`/`dwave-samplers` lines are commented in `requirements.txt`.
- **Single-runway arrivals-only:** Default model uses uniform symmetric separation (`minimum_separation_min`). An optional configurable synthetic `separation_matrix` is supported in schema/validator/algorithms, but default values are synthetic and not certified wake-vortex standards.
- **Delay terminology:** `waiting_delay_min = landing_time_min - readiness_time_min` measures wait after earliest readiness (distinct from target tardiness `total_tardiness_min` when `target_landing_time_min` is supplied).
- **No fabricated fallback:** If QUBO's raw lowest-energy state is infeasible, `raw_state_feasible=false` is always reported distinctly from any retained `best_feasible_sa` state. No FCFS schedule is ever substituted as a QUBO result.
- **Authentication:** Review records store the supplied `reviewer` name; production authentication/RBAC is outside this research prototype backend.
- **Paper reproduction:** Historical paper numbers are never hardcoded or returned by the live API. Fixed penalties (`A=B=50`) are available via `penalty_mode: "fixed"`.
