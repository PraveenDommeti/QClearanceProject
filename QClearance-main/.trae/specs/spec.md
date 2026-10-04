# Airport Runway Sequencing Framework - Product Requirements Document

## Overview
- **Summary**: Transform the existing QClearance ATC clearance prototype into an academic research framework for **Airport Runway Sequencing Under Uncertainty**. Implement the complete pipeline: scenario generation with uncertainty → fuzzy prioritization → TOPSIS ranking → baseline sequencing (FCFS/Greedy) → optimization (GA/QUBO) → human-in-the-loop review → multi-metric evaluation. This implementation targets Phases 0-3 (Foundation, Scenario Engine, Fuzzy Prioritization, TOPSIS Ranking) covering the first 40% of project completion.
- **Purpose**: Deliver an integrated scenario-to-ranking research prototype enabling the study of how fuzzy prioritization and TOPSIS behave under uncertain operating conditions. All algorithm outputs must be genuine computed results, not static mocks.
- **Target Users**: Academic researchers, instructors, and students demonstrating runway sequencing decision-support workflows.

## Goals
- Extend the existing common data model to support the 7-module research pipeline.
- Implement a fully functional Scenario Generator with 6 labeled scenarios (S1-S6), configurable uncertainty levels (LOW/MEDIUM/HIGH), and ETA interval modeling.
- Implement a real Fuzzy Logic engine with membership functions, a configurable rule base, Mamdani inference, and centroid defuzzification.
- Implement a correct mathematical TOPSIS implementation with configurable weights, benefit/cost criterion types, and reproducible rankings.
- Wire all modules together via a shared React context so data flows through the pipeline without silent failures.
- Build a clean, research-oriented UI navigation (Dashboard, Scenario Generator, Fuzzy Analysis, TOPSIS Ranking, plus placeholders for future modules) preserving the existing design language.
- Provide transparent explainability panels showing step-by-step calculations.

## Non-Goals
- No backend/FastAPI or database integration in this phase — all logic runs client-side via TypeScript services with localStorage persistence.
- No Genetic Algorithm, QUBO, Human-in-the-Loop, or Evaluation modules yet (reserved for Phases 4-9).
- No claims of operational safety or real-world ATC suitability. All values are synthetic and clearly labeled.
- No quantum hardware dependency. Existing quantum-themed UI components are retained as-is but not part of the research algorithms.

## Background & Context
The current repository is a Vite + React + TypeScript + Tailwind + shadcn/ui ATC dashboard (`QClearance`) with tabs: Live Queue, Slot Requests, Agent Analysis, Quantum Check, Decisions, Audit Log. Types (`Flight`, `Clearance`) are clearance-operation centric. Contexts provide `FlightDataContext`, `AnalysisContext`, and `AuthContext`. Mock data drives every view. The `updateplan.md` mandates a restructuring into 7 research modules, built incrementally phase-by-phase, with real math, configuration files, no hard-coded algorithm outputs, reproducibility via seeds, and explainability panels.

## Functional Requirements

### Foundation (Phase 0)
- **FR-01**: Preserve existing login, auth, layouts, design tokens, and shadcn/ui component library. Do not regress existing clearance workflow.
- **FR-02**: Introduce a new research navigation sidebar/header exposing the module pipeline (Dashboard → Scenarios → Fuzzy → TOPSIS → Sequencing → Optimization → Review → Evaluation → Methodology → Settings). Future modules render as placeholder cards.
- **FR-03**: Create configuration files under `src/config/`: `settings.json`, `criteria.json`, `fuzzy_rules.json` with sensible defaults.
- **FR-04**: Extend `src/types/` with `aircraft.ts`, `scenario.ts`, `fuzzy.ts`, `topsis.ts`, `sequencing.ts`. Do not break existing `Flight`/`Clearance` types.

### Module 1 - Scenario Generation & Uncertainty (Phase 1)
- **FR-11**: Implement a deterministic `ScenarioGenerator` service accepting `{ scenarioType, aircraftCount, uncertaintyLevel, seed }` and producing `Scenario` with `aircraft[]`, `runway[]`, and metadata.
- **FR-12**: Define 6 scenario presets: S1 (Normal), S2 (Weather Degradation), S3 (High Traffic), S4 (Fuel-Critical), S5 (Mixed Emergency), S6 (High Uncertainty). Each preset biases parameter distributions.
- **FR-13**: Model ETA uncertainty as `{ arrival_estimate, arrival_lower, arrival_upper }`; enforce `lower ≤ nominal ≤ upper`. Scale interval widths by `uncertaintyLevel ∈ { LOW, MEDIUM, HIGH }`.
- **FR-14**: Aircraft attributes include `aircraft_id, flight_number, aircraft_type, fuel_remaining, fuel_criticality, passenger_priority, emergency_level, weather_condition, weather_severity, runway_occupancy_time, required_separation, training_value, risk, complexity`. All values stay within documented ranges (e.g. 0-10 for severity/priority).
- **FR-15**: Add a Scenario Generator UI page: controls (scenario type, count, uncertainty, seed, generate/reset, export JSON/CSV), summary KPI cards, aircraft data table with ETA intervals and risk/complexity chips.
- **FR-16**: Persist generated scenarios to localStorage and list them on a Saved Scenarios panel.
- **FR-17**: Validate outputs: unique IDs, non-negative uncertainty, range checks for risk/complexity/fuel, positive occupancy/separation, exact count match.

### Module 2 - Fuzzy Prioritization (Phase 2)
- **FR-21**: Implement `FuzzyEngine` service with triangular/trapezoidal membership functions for 5 inputs (Risk, FuelCriticality, EmergencyLevel, Complexity, WeatherSeverity). Breakpoints live in `fuzzy_rules.json`.
- **FR-22**: Linguistic labels: `Low, Medium, High, Very High` (Normal/Elevated/Critical for emergency). Return per-input membership values.
- **FR-23**: Build a rule base of ~10-15 rules loaded from config (AND-conjunctive antecedents, single-consequent). Rule evaluation uses Mamdani min-inference.
- **FR-24**: Aggregate activated rule consequents, apply centroid defuzzification to produce `priority_score ∈ [0,10]` and a `priority_label`.
- **FR-25**: Fuzzy Analysis page: scenario selector, aircraft picker, membership bar charts, activated rule list with strengths, output aggregated-fuzzy graph, "Explain Calculation" step-by-step panel, final score badge.
- **FR-26**: Batch-run fuzzy on all aircraft in a scenario and display a ranked table.

### Module 3 - TOPSIS Ranking (Phase 3)
- **FR-31**: Implement `TOPSISService` with the canonical 9-step algorithm (decision matrix → vector normalization → weighted matrix → A+/A- ideals → S+/S- distances → closeness Ci → sort descending). Use the correct formulas from the spec.
- **FR-32**: Default criteria from `criteria.json`: Risk (0.20, benefit), FuelCriticality (0.25, benefit), EmergencyLevel (0.20, benefit), Complexity (0.10, benefit), WeatherSeverity (0.10, benefit), TrainingValue (0.15, benefit). Sum must equal 1.0.
- **FR-33**: Prevent double-counting of fuzzy score by NOT including it as a TOPSIS criterion; display fuzzy priority alongside but outside the TOPSIS table.
- **FR-34**: TOPSIS page: criteria weight editor with validation (Σ=1), benefit/cost toggles, 4 matrices (decision / normalized / weighted / ideal), distances, closeness scores, final ranking table, ranking bar chart, basic weight-sensitivity slider for one criterion.

### Integration & UI Consistency
- **FR-41**: Create a shared `ResearchPipelineContext` tying scenario → fuzzy → topsis together so each module auto-runs when upstream data changes (or on explicit user action).
- **FR-42**: All numerical UI values come from real service returns — no static example numbers. Label all synthetic assumptions visibly.
- **FR-43**: Methodology page with a pipeline diagram and brief mathematical explanation of each implemented module.
- **FR-44**: Unified error handling (toasts, inline empty states, validation labels) per the spec's "never silent failure" rule.

## Non-Functional Requirements
- **NFR-1**: Reproducibility. Same seed + inputs produce identical scenario/fuzzy/TOPSIS outputs (use a seeded PRNG like `mulberry32`).
- **NFR-2**: Modularity. Each algorithm lives in a separate service file under `src/services/` or `src/algorithms/` with documented inputs/outputs and no React imports.
- **NFR-3**: Testability. Expose pure functions for each algorithm step; co-locate Vitest suites under `src/test/`.
- **NFR-4**: Configurability. No magic numbers in service code; pull all thresholds/weights/breakpoints from `src/config/*.json`.
- **NFR-5**: UI fidelity. New pages match the existing QClearance aesthetic: dark glass panels, gradient text accent, shadcn/ui tables/charts, consistent padding and icon language (lucide-react).
- **NFR-6**: Performance. Client-side algorithms for ≤20 aircraft must complete in under 100ms on a mid-range laptop.

## Constraints
- **Technical**: Pure frontend TypeScript (no Python backend yet). Recharts for charts. Existing `react-router-dom` v7 and `@tanstack/react-query` remain installed.
- **Business**: Strictly academic prototype — every public-facing label explicitly disclaims real-world ATC use. Synthetic values must not be called "standards."
- **Dependencies**: Add no new heavy dependencies. Prefer custom typed implementations of fuzzy/TOPSIS.

## Assumptions
- User signs in via the existing Login page; auth context remains unchanged.
- First demonstration (Phase-I 25% review) relies on Modules 1, 2, and substantial 3.
- A real backend will be added in later phases; service contracts are written to make that lift minimal.
- Runs of ≤20 aircraft will be typical for demos.

## Acceptance Criteria

### AC-1: Common Data Model Extended Without Regression
- **Type**: `rule`
- **Given**: Existing `Flight` and `Clearance` types compile and the Login → Dashboard flow renders.
- **When**: TypeScript compilation (`tsc --noEmit`) and dev server start are executed.
- **Then**: No type errors appear, the existing Live Queue, Agent Analysis, and Decisions tabs render with their original mock data, and new `Aircraft/Scenario/FuzzyResult/TOPSISResult` types exist.
- **Pass Condition**: `npm run build` exits 0 and Dashboard screenshots show the original 6 tabs intact.
- **Evidence**: Build log + runtime screenshot.

### AC-2: Scenario Generator Produces Valid S1–S6
- **Type**: `rule`
- **Given**: A user on the Scenario Generator page selects scenario `S5`, aircraft count `10`, uncertainty `HIGH`, seed `20260923` and clicks Generate.
- **When**: The service runs and results are rendered.
- **Then**: Exactly 10 unique aircraft are returned; every aircraft satisfies `arrival_lower ≤ arrival_estimate ≤ arrival_upper`, all numeric attributes are in allowed ranges, and re-running with the same seed yields byte-identical aircraft list.
- **Pass Condition**: Automated test asserts unique IDs, interval invariants, range checks, count match, and reproducibility.
- **Evidence**: Vitest output for `scenarioGenerator.test.ts` + UI table screenshot.

### AC-3: Fuzzy Engine Computes Real Priority Scores
- **Type**: `rule`
- **Given**: A single aircraft with `risk=8, fuel_criticality=9, emergency_level=7, complexity=6, weather_severity=5`.
- **When**: `FuzzyEngine.calculate(aircraft, rules)` is invoked.
- **Then**: A `priority_score` is produced via centroid defuzzification (not a mock), per-input memberships sum reasonably, `activated_rules[]` lists rule IDs with strengths in (0,1], and the score is in `[0,10]`.
- **Pass Condition**: Pure-function unit test verifies the same input always produces the same score and boundary cases yield monotonic behavior.
- **Evidence**: Vitest output for `fuzzyEngine.test.ts` + "Explain Calculation" panel screenshot.

### AC-4: TOPSIS Implements Canonical 9-Step Math
- **Type**: `rule`
- **Given**: A scenario with 5 aircraft and criteria weights that sum to 1.0.
- **When**: `TOPSISService.rank(aircraft, criteria)` runs.
- **Then**: The normalized matrix columns satisfy `sum(r_ij²) ≈ 1` for each j; every `C_i ∈ [0,1]`; ranks are a total order by descending `C_i`; and a hand-computed 2-row fixture produces the exact known `C_i`.
- **Pass Condition**: Unit test with fixture matrix matches expected closeness values within 1e-6.
- **Evidence**: Vitest output for `topsisService.test.ts` + ranking table and bar chart screenshot.

### AC-5: Pipeline Context Flows Data Across Pages
- **Type**: `rule`
- **Given**: A scenario generated on the Scenario page.
- **When**: User navigates to Fuzzy then to TOPSIS without re-running anything.
- **Then**: Both pages immediately show computed results from the current scenario (or a clear Run button if auto-run disabled), no stale/empty grids, and invalid states surface via toast.
- **Pass Condition**: Manual end-to-end walkthrough passes; React DevTools confirm shared context state.
- **Evidence**: Walkthrough video clip or multi-tab screenshot collage.

### AC-6: UI Consistency Matches Existing QClearance Visual Language
- **Type**: `rubric`
- **Dimension**: Research-pages visual fidelity relative to the Dashboard.
- **Scale**: 1-5
- **Anchors**: 1 = new pages clash with existing theme; 3 = functional but inconsistent spacing/typography; 5 = indistinguishable native-feeling extension of the original design (same glass classes, icons, badges, table rows, toast pattern).
- **Pass Threshold**: >= 4
- **Evidence**: Side-by-side screenshots of Dashboard vs. Scenario/Fuzzy/TOPSIS pages.

### AC-7: Algorithm Code is Modular, Pure, and Testable
- **Type**: `rubric`
- **Dimension**: Architecture quality.
- **Scale**: 1-5
- **Anchors**: 1 = logic tangled with React hooks; 3 = separated but with side effects; 5 = clean pure-function `src/algorithms/*` with zero React imports, each step a small composable function, each step unit tested.
- **Pass Threshold**: >= 4
- **Evidence**: File tree + coverage summary from Vitest.

## Open Questions
- [ ] Should the existing quantum-themed dashboard tabs remain the default view, with the new research pages accessible via a top-level switch in the sidebar or header? **Default assumption**: keep existing tabs and add a "Research Mode" entry in the sidebar that routes to the new module pages.
- [ ] localStorage size ceiling for saved scenarios? **Default assumption**: 50 scenarios cap, evict oldest.
