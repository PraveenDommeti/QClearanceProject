"""Phase-II aircraft-level runway sequencing Pydantic models.

Scope disclaimer: Research/academic simulation decision-support models only.
NOT intended for operational air-traffic control, certified safety decisions,
or automatic aircraft control.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator

PriorityMode = Literal["topsis_only", "blended"]
GreedyStrategy = Literal["priority_first", "incremental_cost"]
GreedyCompareOption = Literal["priority_first", "incremental_cost", "both"]
AlgorithmName = Literal["FCFS", "GREEDY", "GA", "QUBO"]
RunwayStatus = Literal["OPEN", "PARTIAL_CLOSURE", "BLOCKED"]
RecommendationStatus = Literal[
    "PENDING_REVIEW",
    "NO_FEASIBLE_SCHEDULE",
    "RUNWAY_UNAVAILABLE",
]
ReviewStatus = Literal[
    "PENDING_REVIEW",
    "APPROVED",
    "REJECTED",
    "MODIFIED_PENDING_REVALIDATION",
]
ReviewAction = Literal["APPROVE", "REJECT", "MODIFY"]

SCOPE_DISCLAIMER = (
    "Research simulation and decision-support prototype only. "
    "NOT an operational ATC system, certified safety system, or automatic aircraft-control system. "
    "All values are synthetic unless explicitly imported from a validated research dataset."
)

# Exact aircraft-level priority criteria (training_value is intentionally excluded).
AIRCRAFT_CRITERIA_KEYS = (
    "fuel_urgency",
    "weather_impact",
    "delay_urgency",
    "emergency_severity",
)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class ClosedInterval(BaseModel):
    """Inclusive integer-minute interval [start_min, end_min] when runway is closed."""

    start_min: int
    end_min: int
    reason: str = "Runway closure"

    @model_validator(mode="after")
    def validate_bounds(self) -> "ClosedInterval":
        if self.end_min < self.start_min:
            raise ValueError(
                f"ClosedInterval end_min ({self.end_min}) must be >= start_min ({self.start_min})"
            )
        return self


class RunwayConfig(BaseModel):
    """Single-runway arrivals-only planning configuration.

    Default model preserves uniform symmetric separation. Optional
    ``separation_matrix`` allows configurable synthetic pair-dependent separation.
    """

    runway_id: str = Field(default="RWY-09", min_length=1)
    horizon_start_min: int = Field(default=0, ge=0)
    horizon_end_min: int = Field(default=90, ge=0)
    time_step_min: int = Field(default=1, ge=1)
    minimum_separation_min: int = Field(default=3, ge=1)
    closed_intervals: list[ClosedInterval] = Field(default_factory=list)
    separation_matrix: dict[str, dict[str, int]] | None = None
    separation_model_note: str = (
        "Synthetic uniform symmetric separation model (single runway, arrivals only)."
    )

    @model_validator(mode="after")
    def validate_horizon_and_matrix(self) -> "RunwayConfig":
        if self.horizon_end_min < self.horizon_start_min:
            raise ValueError(
                f"horizon_end_min ({self.horizon_end_min}) must be >= horizon_start_min ({self.horizon_start_min})"
            )
        if self.separation_matrix is not None:
            for lead_cls, row in self.separation_matrix.items():
                for trail_cls, sep in row.items():
                    if not isinstance(sep, int) or sep < 1:
                        raise ValueError(
                            f"separation_matrix[{lead_cls}][{trail_cls}] must be an integer >= 1, got {sep}"
                        )
        return self

    def is_minute_closed(self, minute: int) -> bool:
        return any(iv.start_min <= minute <= iv.end_min for iv in self.closed_intervals)

    def allowed_slots(self) -> list[int]:
        return [
            t
            for t in range(self.horizon_start_min, self.horizon_end_min + 1, self.time_step_min)
            if not self.is_minute_closed(t)
        ]

    def runway_status(self) -> RunwayStatus:
        all_slots = range(self.horizon_start_min, self.horizon_end_min + 1, self.time_step_min)
        total = sum(1 for _ in all_slots)
        open_count = len(self.allowed_slots())
        if open_count == 0:
            return "BLOCKED"
        if open_count < total:
            return "PARTIAL_CLOSURE"
        return "OPEN"

    def required_separation(
        self,
        lead_class: str | None = None,
        trail_class: str | None = None,
    ) -> int:
        if (
            self.separation_matrix
            and lead_class
            and trail_class
            and lead_class in self.separation_matrix
            and trail_class in self.separation_matrix[lead_class]
        ):
            return self.separation_matrix[lead_class][trail_class]
        return self.minimum_separation_min


class AircraftInput(BaseModel):
    """Individual aircraft arrival record for Phase-II sequencing.

    All four urgency criteria are benefit-oriented on [0, 10] (higher = more urgent).
    Scenario-level ``training_value`` is intentionally excluded.
    """

    aircraft_id: str = Field(..., min_length=1, max_length=64)
    aircraft_type: str = Field(default="A320", min_length=1, max_length=32)
    readiness_time_min: int = Field(..., ge=0)
    fuel_urgency: float = Field(..., ge=0.0, le=10.0)
    weather_impact: float = Field(..., ge=0.0, le=10.0)
    delay_urgency: float = Field(..., ge=0.0, le=10.0)
    emergency_severity: float = Field(..., ge=0.0, le=10.0)
    wake_category: str | None = None
    separation_class: str | None = None
    target_landing_time_min: int | None = Field(default=None, ge=0)
    declared_event: str | None = None
    notes: str | None = None

    def effective_separation_class(self) -> str | None:
        return self.separation_class or self.wake_category


class TrafficInstance(BaseModel):
    """Immutable common input instance passed independently to every sequencer."""

    traffic_instance_id: str = Field(..., min_length=1)
    operating_scenario_id: str | None = None
    runway_config: RunwayConfig = Field(default_factory=RunwayConfig)
    aircraft: list[AircraftInput] = Field(..., min_length=1)
    random_seed: int = Field(default=42, ge=0)
    generation_metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: str = Field(default_factory=utc_now_iso)

    @model_validator(mode="after")
    def validate_aircraft_collection(self) -> "TrafficInstance":
        seen: set[str] = set()
        duplicates: list[str] = []
        for ac in self.aircraft:
            if ac.aircraft_id in seen:
                duplicates.append(ac.aircraft_id)
            seen.add(ac.aircraft_id)
        if duplicates:
            raise ValueError(f"Duplicate aircraft_id values found: {sorted(set(duplicates))}")
        h_start = self.runway_config.horizon_start_min
        h_end = self.runway_config.horizon_end_min
        out_of_horizon = [
            f"{ac.aircraft_id} (readiness={ac.readiness_time_min})"
            for ac in self.aircraft
            if ac.readiness_time_min < h_start or ac.readiness_time_min > h_end
        ]
        if out_of_horizon:
            raise ValueError(
                f"Aircraft readiness_time_min outside runway horizon [{h_start}, {h_end}]: "
                + ", ".join(out_of_horizon)
            )
        return self


class PriorityCriterionConfig(BaseModel):
    key: Literal["fuel_urgency", "weather_impact", "delay_urgency", "emergency_severity"]
    label: str
    weight: float = Field(..., ge=0.0, le=1.0)
    direction: Literal["benefit", "cost"] = "benefit"


class PriorityConfig(BaseModel):
    """Configurable aircraft-level TOPSIS weights and Fuzzy/TOPSIS combination rule."""

    criteria: list[PriorityCriterionConfig]
    priority_mode: PriorityMode = "topsis_only"
    blend_alpha: float = Field(default=0.35, ge=0.0, le=1.0)
    emergency_threshold: float = Field(default=7.0, ge=0.0, le=10.0)

    @model_validator(mode="after")
    def validate_weights_and_keys(self) -> "PriorityConfig":
        keys = [c.key for c in self.criteria]
        if set(keys) != set(AIRCRAFT_CRITERIA_KEYS) or len(keys) != len(AIRCRAFT_CRITERIA_KEYS):
            raise ValueError(
                f"Aircraft priority criteria must be exactly {list(AIRCRAFT_CRITERIA_KEYS)}, got {keys}"
            )
        total = sum(c.weight for c in self.criteria)
        if abs(total - 1.0) > 1e-6:
            raise ValueError(f"TOPSIS criterion weights must sum to 1.0, got {total:.6f}")
        return self


class AircraftTriggeredRule(BaseModel):
    rule_id: str
    consequent: str
    firing_strength: float = Field(..., ge=0.0, le=1.0)
    antecedents: dict[str, str]
    description: str = ""


class PriorityResult(BaseModel):
    """Common per-aircraft priority output shared by all priority-aware algorithms."""

    aircraft_id: str
    aircraft_type: str
    readiness_time_min: int
    raw_criteria: dict[str, float]
    memberships: dict[str, dict[str, float]]
    fuzzy_score: float = Field(..., ge=0.0, le=10.0)
    fuzzy_label: str
    triggered_rules: list[AircraftTriggeredRule]
    topsis_normalized: dict[str, float]
    topsis_weighted: dict[str, float]
    topsis_distance_positive: float
    topsis_distance_negative: float
    topsis_score: float = Field(..., ge=0.0, le=1.0)
    topsis_rank: int = Field(..., ge=1)
    priority_mode: PriorityMode
    blend_alpha: float | None = None
    priority_score: float = Field(..., ge=0.0, le=1.0)
    priority_weight: float = Field(..., ge=1.0, le=10.0)
    is_emergency: bool = False


class ScheduleAssignment(BaseModel):
    """Chronological landing assignment for a single aircraft."""

    aircraft_id: str
    landing_time_min: int
    delay_min: int
    tardiness_min: int | None = None


class FeasibilityReport(BaseModel):
    """Independent hard-constraint validation result."""

    is_feasible: bool
    missing_aircraft: list[str] = Field(default_factory=list)
    duplicate_aircraft: list[str] = Field(default_factory=list)
    unknown_aircraft: list[str] = Field(default_factory=list)
    readiness_violations: list[dict[str, Any]] = Field(default_factory=list)
    separation_violations: list[dict[str, Any]] = Field(default_factory=list)
    closure_violations: list[dict[str, Any]] = Field(default_factory=list)
    horizon_violations: list[dict[str, Any]] = Field(default_factory=list)
    same_slot_violations: list[dict[str, Any]] = Field(default_factory=list)
    total_violations: int = 0
    validation_errors: list[str] = Field(default_factory=list)


class ScheduleMetrics(BaseModel):
    """Common evaluator metrics computed identically across every method."""

    feasible: bool
    total_waiting_delay_min: float
    average_waiting_delay_min: float
    max_waiting_delay_min: float
    weighted_total_delay: float
    emergency_count: int
    emergency_delay_min: float | None = None
    emergency_max_delay_min: float | None = None
    priority_order_compliance_pct: float
    priority_inversions: int
    makespan_min: float
    last_landing_min: int | None = None
    total_tardiness_min: float | None = None
    constraint_violation_count: int
    violation_counts_by_type: dict[str, int]
    delay_definition: str = (
        "waiting_delay_min = landing_time_min - readiness_time_min "
        "(time spent waiting after earliest admissible readiness; NOT target tardiness)."
    )
    runtime_boundary_note: str = (
        "runtime_ms measured via time.perf_counter() covering algorithm execution and schedule decoding; "
        "independent validation is reported separately in validation_ms."
    )


class QUBOStateDetail(BaseModel):
    """Distinct raw lowest-energy state vs best feasible SA state reporting."""

    num_variables: int
    penalty_mode: Literal["adaptive", "fixed"]
    penalty_a: float
    penalty_b: float
    constant_offset: float
    reference_bound_j: float | None = None
    raw_lowest_energy: float | None = None
    raw_lowest_energy_state: list[ScheduleAssignment] = Field(default_factory=list)
    raw_state_feasible: bool = False
    raw_state_validation: FeasibilityReport | None = None
    raw_unassigned_aircraft: list[str] = Field(default_factory=list)
    raw_multiply_assigned_aircraft: dict[str, list[int]] = Field(default_factory=dict)
    best_feasible_energy: float | None = None
    best_feasible_state: list[ScheduleAssignment] | None = None
    best_feasible_validation: FeasibilityReport | None = None
    solver_backend: str = "custom_classical_sa"
    fallback_used: bool = False
    num_reads: int = 0
    sweeps_per_read: int = 0
    initial_temp: float = 0.0
    final_temp: float = 0.0
    cooling_rate: float = 0.0


class AlgorithmResult(BaseModel):
    """Standardized output contract returned by FCFS, Greedy, GA, and QUBO."""

    algorithm: str
    strategy: str
    display_name: str
    assignments: list[ScheduleAssignment] = Field(default_factory=list)
    raw_sequence: list[str] = Field(default_factory=list)
    raw_feasible: bool
    recommended_assignments_source: Literal["raw", "best_feasible_sa", "none"] = "raw"
    validation: FeasibilityReport
    validation_errors: list[str] = Field(default_factory=list)
    metrics: ScheduleMetrics
    runtime_ms: float
    validation_ms: float = 0.0
    seed: int | None = None
    parameters: dict[str, Any] = Field(default_factory=dict)
    unscheduled_aircraft: list[str] = Field(default_factory=list)
    status_note: str = ""
    fallback_used: bool = False
    # GA-specific diagnostics
    convergence_history: list[dict[str, float | int]] | None = None
    ga_best_raw_fitness: float | None = None
    ga_best_feasible_fitness: float | None = None
    # QUBO-specific diagnostics (kept strictly distinct from fallback/FCFS)
    raw_lowest_energy_state: list[ScheduleAssignment] | None = None
    raw_state_feasible: bool | None = None
    best_feasible_state: list[ScheduleAssignment] | None = None
    qubo_details: QUBOStateDetail | None = None


class Recommendation(BaseModel):
    """Policy-selected recommendation strictly from feasible schedules."""

    status: RecommendationStatus
    selected_algorithm: str | None = None
    selected_strategy: str | None = None
    reason: str
    tie_break_policy: str
    assignments: list[ScheduleAssignment] = Field(default_factory=list)
    ineligible_reasons: dict[str, str] = Field(default_factory=dict)


class ReviewRecord(BaseModel):
    """Human-in-the-loop review audit record."""

    review_id: str
    run_id: str
    reviewer: str
    action: ReviewAction
    status: ReviewStatus
    comments: str = ""
    timestamp: str = Field(default_factory=utc_now_iso)
    modified_assignments: list[ScheduleAssignment] | None = None
    validation: FeasibilityReport | None = None
    metrics: ScheduleMetrics | None = None
    operational_warning: str = SCOPE_DISCLAIMER


class ExperimentRecord(BaseModel):
    """Full reproducible snapshot persisted in SQLite."""

    run_id: str
    traffic_instance_id: str
    operating_scenario_id: str | None = None
    random_seed: int
    app_version: str
    solver_version: str
    created_at: str
    runway_status: RunwayStatus
    traffic_instance: TrafficInstance
    priority_config: PriorityConfig
    priority_results: list[PriorityResult]
    algorithm_results: list[AlgorithmResult]
    recommendation: Recommendation
    review_status: ReviewStatus = "PENDING_REVIEW"
    latest_review: ReviewRecord | None = None
    disclaimer: str = SCOPE_DISCLAIMER


# ---------------------------------------------------------------------------
# Request / Response Schemas
# ---------------------------------------------------------------------------

class TrafficGenerateRequest(BaseModel):
    operating_scenario_id: str = Field(default="S3")
    aircraft_count: int = Field(default=10, ge=1, le=50)
    random_seed: int = Field(default=42, ge=0)
    runway: RunwayConfig | None = None
    traffic_instance_id: str | None = None


class TrafficValidateRequest(BaseModel):
    traffic_instance: TrafficInstance


class PriorityCalculateRequest(BaseModel):
    traffic_instance: TrafficInstance
    weights_override: dict[str, float] | None = None
    priority_mode: PriorityMode | None = None
    blend_alpha: float | None = Field(default=None, ge=0.0, le=1.0)
    emergency_threshold: float | None = Field(default=None, ge=0.0, le=10.0)


class AlgorithmSelection(BaseModel):
    fcfs: bool = True
    greedy: bool = True
    greedy_strategy: GreedyCompareOption = "priority_first"
    ga: bool = True
    qubo: bool = True
    ga_params: dict[str, Any] = Field(default_factory=dict)
    qubo_params: dict[str, Any] = Field(default_factory=dict)


class CompareRequest(BaseModel):
    traffic_instance_id: str = Field(default="DEMO-INSTANCE", min_length=1)
    operating_scenario_id: str | None = None
    random_seed: int = Field(default=42, ge=0)
    runway: RunwayConfig = Field(default_factory=RunwayConfig)
    aircraft: list[AircraftInput] = Field(..., min_length=1)
    algorithms: AlgorithmSelection = Field(default_factory=AlgorithmSelection)
    priority_weights: dict[str, float] | None = None
    priority_mode: PriorityMode | None = None
    blend_alpha: float | None = Field(default=None, ge=0.0, le=1.0)
    emergency_threshold: float | None = Field(default=None, ge=0.0, le=10.0)
    persist: bool = True


class SingleAlgorithmRequest(BaseModel):
    traffic_instance_id: str = Field(default="SINGLE-RUN", min_length=1)
    operating_scenario_id: str | None = None
    random_seed: int = Field(default=42, ge=0)
    runway: RunwayConfig = Field(default_factory=RunwayConfig)
    aircraft: list[AircraftInput] = Field(..., min_length=1)
    strategy: str | None = None
    params: dict[str, Any] = Field(default_factory=dict)
    priority_weights: dict[str, float] | None = None
    priority_mode: PriorityMode | None = None
    blend_alpha: float | None = Field(default=None, ge=0.0, le=1.0)
    emergency_threshold: float | None = Field(default=None, ge=0.0, le=10.0)


class ValidateScheduleRequest(BaseModel):
    traffic_instance: TrafficInstance
    assignments: list[ScheduleAssignment]
    priority_weights: dict[str, float] | None = None
    priority_mode: PriorityMode | None = None
    blend_alpha: float | None = Field(default=None, ge=0.0, le=1.0)
    emergency_threshold: float | None = Field(default=None, ge=0.0, le=10.0)


class ReviewSubmitRequest(BaseModel):
    reviewer: str = Field(..., min_length=1, max_length=100)
    action: ReviewAction
    comments: str = ""
    modified_assignments: list[ScheduleAssignment] | None = None
