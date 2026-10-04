# Airport Runway Sequencing Framework - Implementation Plan

## Task 1: Extend Type System (Aircraft / Scenario / Fuzzy / TOPSIS / Sequencing)
- **Status**: `pending`
- **Priority**: high
- **Depends On**: None
- **Description**:
  - Create `src/types/aircraft.ts` with `Aircraft`, `AircraftType`, `UncertaintyLevel`, `Runway` interfaces matching the spec's common data model (arrival_lower/estimate/upper, fuel_criticality, emergency_level, weather_severity, risk, complexity, training_value, runway_occupancy_time, required_separation, etc.).
  - Create `src/types/scenario.ts` with `Scenario`, `ScenarioType (S1..S6)`, `ScenarioConfig` (aircraftCount, uncertaintyLevel, seed, type).
  - Create `src/types/fuzzy.ts` with `MembershipValues`, `FuzzyRule`, `ActivatedRule`, `FuzzyResult`, `LinguisticLabel`.
  - Create `src/types/topsis.ts` with `Criterion`, `TOPSISResult`, `TOPSISMatrices` (decision, normalized, weighted, ideals).
  - Create `src/types/sequencing.ts` with `SequenceMethod`, `SequenceResult` stubs for FCFS/Greedy/GA/QUBO.
  - **Do not edit** existing `flight.ts` or `clearance.ts` — keep them intact.
- **Acceptance Criteria Addressed**: AC-1
- **Test Requirements**:
  - `rule` TR-1.1: `tsc --noEmit` passes; no existing type import breaks.
  - `rule` TR-1.2: Each new type can be instantiated with the example objects from the spec without extra fields.
- **Notes**: Export all new types from a `src/types/index.ts` barrel.

## Task 2: Add Configuration Files and Seeded PRNG Util
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1
- **Description**:
  - Add `src/config/settings.json`: simulationDefaults (aircraft 10, seed, scenario S1, uncertainty MEDIUM), GA/QUBO placeholders, ranges (risk 0-10, etc.).
  - Add `src/config/criteria.json`: 6 TOPSIS criteria with weights summing to 1.0, benefit/cost direction, display labels.
  - Add `src/config/fuzzy_rules.json`: ~12 Mamdani rules with IDs R01-R12, antecedents across the 5 inputs, consequent linguistic label; plus triangular/trapezoidal breakpoints per input.
  - Implement `src/lib/prng.ts`: `mulberry32(seed)` pure function returning a deterministic `() => number [0,1)`; also `randInt`, `randRange`, `pickGaussian` helpers.
  - Add a `src/config/index.ts` that JSON-imports the three configs and exports typed objects.
- **Acceptance Criteria Addressed**: AC-1, NFR-1, NFR-4
- **Test Requirements**:
  - `rule` TR-2.1: Same seed to `mulberry32` yields identical 1000-number sequence.
  - `rule` TR-2.2: `criteria.json` weights sum exactly to 1.00 within 1e-9; fuzzy breakpoints for each input are monotonic ascending.
  - `rule` TR-2.3: All three configs validate against zod schemas (colocate schemas in `src/config/schemas.ts`).

## Task 3: Implement Scenario Generator Algorithm Service
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1, Task 2
- **Description**:
  - Add `src/algorithms/scenarioGenerator.ts` exposing pure `generateScenario(cfg: ScenarioConfig): Scenario`.
  - Implement 6 scenario-biased distributions (S1 normal low variance → S6 high variance all params).
  - ETA generation: nominal via spacing, lower/upper = nominal ± delta scaled by `uncertaintyLevel` constants.
  - Validation step: unique IDs, `lower ≤ nominal ≤ upper`, all numeric range checks, count match; throw `ScenarioValidationError` with explicit messages.
  - Persistence helper: `saveScenario/loadSavedScenarios/deleteScenario` wrappers around localStorage with 50-scenario cap.
- **Acceptance Criteria Addressed**: AC-2, FR-11 through FR-17
- **Test Requirements**:
  - `rule` TR-3.1: Deterministic 10-aircraft S5/HIGH with seed `20260923` produces the exact same 10 IDs and `arrival_estimate` values across 100 runs.
  - `rule` TR-3.2: 500 random scenarios pass the internal validation step with 0 throws.
  - `rule` TR-3.3: `aircraftCount=0` throws; `aircraftCount=30` produces exactly 30 valid aircraft.
  - `rubric` TR-3.4: Scenario diversity; scale 1-5; anchors 1 = all scenarios identical; 3 = only ETA differs; 5 = every S1–S6 clearly separated on risk/fuel/emergency distributions in a box plot. Threshold >= 4. Evidence: Vitest distribution plot or console summary.

## Task 4: Implement Fuzzy Logic Engine
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1, Task 2
- **Description**:
  - Add `src/algorithms/fuzzyEngine.ts` with pure functions:
    - `triangular(x, a, b, c)`, `trapezoidal(x, a, b, c, d)` membership.
    - `fuzzifyInputs(aircraft, breakpoints)` → per-input membership dict.
    - `evaluateRules(memberships, rules)` → list of `ActivatedRule { rule_id, strength }` using Mamdani min over antecedents.
    - `aggregateConsequents(activatedRules, outputBreakpoints)` → output fuzzy set as array of (linguisticLabel, clippedStrength).
    - `centroidDefuzzify(aggregated, outputRange, sampleCount=200)` → `priority_score` number.
    - `labelFromScore(score)` → `priority_label ∈ {Low,Medium,High,Very High}` with configurable thresholds.
  - Top-level orchestrator: `calculateFuzzy(aircraft, config): FuzzyResult`.
- **Acceptance Criteria Addressed**: AC-3, FR-21..FR-24, FR-26
- **Test Requirements**:
  - `rule` TR-4.1: Known fixture aircraft produces expected `priority_score` within 1e-4 of the offline-reference computation.
  - `rule` TR-4.2: Membership outputs for each input sum ≤ (num linguistic labels) and every value ∈ [0,1].
  - `rule` TR-4.3: Boundary aircraft (all 0s → Low; all 10s → Very High) maps monotonically in score.
  - `rule` TR-4.4: Activated rules list for a fixture is non-empty and every strength ∈ (0,1].

## Task 5: Implement TOPSIS Service
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1, Task 2
- **Description**:
  - Add `src/algorithms/topsisService.ts` pure functions:
    - `buildDecisionMatrix(aircraft[], criterionKeys[])` → 2D number matrix.
    - `vectorNormalize(matrix)` → r_ij = x_ij / sqrt(Σx_ij²) per column.
    - `applyWeights(normMatrix, weights[])` → v_ij.
    - `ideals(weightedMatrix, directions[])` → A+ and A- arrays (direction = benefit/cost).
    - `distances(weightedMatrix, Aplus, Aminus)` → S_i+, S_i-.
    - `closeness(Splus, Sminus)` → C_i ∈ [0,1].
    - `rank(aircraft[], criteria: Criterion[]): TOPSISResult[]` + intermediate `TOPSISMatrices`.
  - Weight validation: `Σweights = 1` throws if violated with current sum shown.
- **Acceptance Criteria Addressed**: AC-4, FR-31..FR-33
- **Test Requirements**:
  - `rule` TR-5.1: Canonical 2-alternative, 3-criterion textbook fixture yields the published C_i values within 1e-6.
  - `rule` TR-5.2: Each normalized column j has `Σ(r_ij²) = 1` within 1e-9.
  - `rule` TR-5.3: Bad weights (sum != 1) throw; empty aircraft array throws; duplicate criterion keys throw.
  - `rule` TR-5.4: All C_i ∈ [0,1] for any valid input; ranks form a total order (ties broken by aircraft_id to keep deterministic).

## Task 6: Create ResearchPipelineContext
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1, Task 3, Task 4, Task 5
- **Description**:
  - Add `src/contexts/ResearchPipelineContext.tsx` managing:
    - `currentScenario: Scenario | null`
    - `fuzzyResults: Map<aircraft_id, FuzzyResult>` / run state
    - `topsisResults: TOPSISResult[]` / matrices / run state
    - `settingsOverrides`: criteria weights, fuzzy rule edits (stub only for future)
  - Actions: `setScenario`, `runFuzzyAll`, `runTOPSIS`, `regenerateScenario(newCfg)`, `exportScenarioJSON/CSV`.
  - Wire through `App.tsx` providers so every page can read/write.
  - Implement a clear "Run Pipeline" toast/button flow; silent failures become toasts with actionable messages.
- **Acceptance Criteria Addressed**: AC-5, FR-41, FR-44
- **Test Requirements**:
  - `rule` TR-6.1: Setting a scenario + calling `runFuzzyAll` then `runTOPSIS` populates both result maps without re-generating aircraft (object identity preserved for scenario).
  - `rule` TR-6.2: Throwing algorithms propagate to an error state surfaced by context consumers; no React error boundary hit.

## Task 7: Refactor Navigation & Add New Routes
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1, Task 6
- **Description**:
  - Update `src/App.tsx` routes: keep existing `/login`, `/dashboard`, `/audit/*`, `/replay`. Add:
    - `/research` → layout with sidebar + nested routes.
    - `/research/scenarios` → Scenario Generator page.
    - `/research/fuzzy` → Fuzzy Analysis page.
    - `/research/topsis` → TOPSIS Ranking page.
    - `/research/sequencing` → placeholder.
    - `/research/optimization` → placeholder.
    - `/research/review` → placeholder.
    - `/research/evaluation` → placeholder.
    - `/research/methodology` → methodology page.
    - `/research/settings` → settings page (weight editor).
  - Rewrite `src/components/Sidebar.tsx` to show a two-mode toggle: Operations (existing dashboard) vs Research (new module pipeline). Research mode lists all 9 modules with icons and route links; future modules are greyed out with tooltip "Coming Soon".
  - Update `Navigation.tsx` to expose the research/operations toggle via header.
- **Acceptance Criteria Addressed**: FR-01, FR-02, AC-6
- **Test Requirements**:
  - `rule` TR-7.1: Visiting `/research/scenarios` renders without errors after login.
  - `rule` TR-7.2: Original dashboard tabs (queue/slots/agents/quantum/decisions/audit) remain navigable and unchanged in behavior.

## Task 8: Build Scenario Generator UI Page
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 7, Task 3, Task 6
- **Description**:
  - Create `src/pages/research/ScenarioGenerator.tsx`.
  - Left panel: controls (select S1-S6, number input for aircraftCount, select LOW/MEDIUM/HIGH, seed number input, Generate/Reset buttons, Export JSON/CSV).
  - Right panel:
    - KPI cards (scenario type, aircraft count, avg risk, avg complexity, uncertainty level, seed).
    - Aircraft table: ID, flight, type, ETA (with interval bar), fuel_criticality, emergency_level, risk/complexity/training chips.
    - Saved scenarios list with load/delete.
  - Use Recharts for a small ETA-interval error-bar chart summarizing aircraft spread.
- **Acceptance Criteria Addressed**: FR-15, FR-16, AC-2, AC-6
- **Test Requirements**:
  - `rule` TR-8.1: Clicking Generate with valid fields updates the scenario context and populates the table within 200ms.
  - `rule` TR-8.2: Exported CSV contains one header row + N aircraft rows with correct columns.
  - `rubric` TR-8.3: Visual harmony with existing dashboard; scale 1-5; threshold >= 4.

## Task 9: Build Fuzzy Analysis UI Page
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 7, Task 4, Task 6
- **Description**:
  - Create `src/pages/research/FuzzyAnalysis.tsx`.
  - Components: scenario selector (from context), aircraft-select dropdown, Run Fuzzy button, Batch Run All button.
  - Per-aircraft display:
    - Input values summary cards.
    - 5 horizontal bar charts for the 5 inputs' membership degrees (Low/Medium/High/VeryHigh stacked).
    - Activated rules table (Rxx | antecedent summary | strength bar).
    - Output aggregated fuzzy plot (simple SVG or Recharts area).
    - Priority score badge + label.
  - "Explain Calculation" collapsible panel: prints every step numerically with rule-by-rule strengths and final centroid sample points.
  - Batch run all → ranked fuzzy table with sortable score column.
- **Acceptance Criteria Addressed**: FR-25, FR-26, AC-3, AC-6
- **Test Requirements**:
  - `rule` TR-9.1: Every numerical value in the panel matches the FuzzyResult object (rounding documented).
  - `rule` TR-9.2: Activated rules table entries correspond 1:1 with `activated_rules[]` from the service.

## Task 10: Build TOPSIS Ranking UI Page
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 7, Task 5, Task 6
- **Description**:
  - Create `src/pages/research/TOPSISRanking.tsx`.
  - Top: Criteria editor with per-criterion weight number inputs and benefit/cost toggle; live Σ display that turns red when ≠ 1.0.
  - Middle: Tabbed matrices (Decision / Normalized / Weighted / Ideals). Each as a DataTable with per-cell formatting.
  - Bottom:
    - Separation distances table.
    - Closeness Ci + Rank table.
    - Ranking bar chart (Recharts BarChart, x=aircraft_id, y=Ci, color gradient by rank).
    - Single-criterion weight sensitivity slider: adjusting Risk weight re-scales the rest proportionally and re-runs TOPSIS live.
  - Note: fuzzy score is shown as an adjacent column but does NOT feed into the math.
- **Acceptance Criteria Addressed**: FR-34, AC-4, AC-6
- **Test Requirements**:
  - `rule` TR-10.1: Normalized matrix column sums of squares == 1 when computed from the rendered cell text.
  - `rule` TR-10.2: User-set bad weight Σ triggers an inline validation message and prevents Run.
  - `rubric` TR-10.3: Matrix readability; scale 1-5; anchors 1 = unreadable wall of numbers; 3 = legible uncolored table; 5 = heatmap-like highlighting on decision/weighted cells with clean column totals. Threshold >= 4.

## Task 11: Build Methodology & Settings Placeholder Pages
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: Task 7
- **Description**:
  - `src/pages/research/Methodology.tsx`: pipeline SVG / Mermaid-style flow diagram (rendered via lucide icons + boxes), brief math blurb for scenario/fuzzy/TOPSIS.
  - `src/pages/research/Settings.tsx`: JSON-editor view (read-only) of the 3 config files with Reset to Defaults button + weight overrides that live-update `ResearchPipelineContext`.
  - Placeholder pages for Sequencing / Optimization / Review / Evaluation (cards with "Module reserved for Phase 4-8" banners).
- **Acceptance Criteria Addressed**: FR-43, FR-02
- **Test Requirements**:
  - `rule` TR-11.1: All 9 research routes resolve without 404s.

## Task 12: Vitest Suites for New Services
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 3, Task 4, Task 5
- **Description**:
  - `src/test/scenarioGenerator.test.ts`: covers TR-3.1..3.3 and a distribution-assertion test for TR-3.4.
  - `src/test/fuzzyEngine.test.ts`: covers TR-4.1..4.4 with fixtures.
  - `src/test/topsisService.test.ts`: covers TR-5.1..5.4 including a textbook fixture.
  - `src/test/config.test.ts`: covers TR-2.1..2.2.
  - `src/test/prng.test.ts`: covers TR-2.1 (determinism).
- **Acceptance Criteria Addressed**: AC-2, AC-3, AC-4, NFR-3
- **Test Requirements**:
  - `rule` TR-12.1: `npm test` passes all new suites; total coverage of new `src/algorithms/**` lines >= 85%.
  - `rule` TR-12.2: No existing tests (`src/test/example.test.ts`) regress.

## Task 13: Build, Lint, and Visual QA Pass
- **Status**: `pending`
- **Priority**: high
- **Depends On**: All previous tasks
- **Description**:
  - Run `npm run build`, `npm run lint`, fix any TS / ESLint issues.
  - Start dev server, visit routes, capture screenshot evidence for rubric ACs.
  - Fix any visual regressions in the original dashboard.
- **Acceptance Criteria Addressed**: AC-1, AC-6
- **Test Requirements**:
  - `rule` TR-13.1: `npm run build` exits 0.
  - `rule` TR-13.2: `npm run lint` exits 0 or only pre-existing warnings.
  - `rubric` TR-13.3: Overall UX polish rubric 1-5, anchors 1 = rough prototype look; 3 = functional demo; 5 = demo-ready with consistent spacing, tooltips, loading skeletons, empty states. Threshold >= 4.
