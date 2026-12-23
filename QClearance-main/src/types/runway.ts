export type PriorityMode = "topsis_only" | "blended";
export type GreedyStrategy = "priority_first" | "incremental_cost";
export type GreedyCompareOption = "priority_first" | "incremental_cost" | "both";
export type RunwayStatus = "OPEN" | "PARTIAL_CLOSURE" | "BLOCKED";
export type RecommendationStatus =
  | "PENDING_REVIEW"
  | "NO_FEASIBLE_SCHEDULE"
  | "RUNWAY_UNAVAILABLE";
export type ReviewStatus =
  | "PENDING_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "MODIFIED_PENDING_REVALIDATION";
export type ReviewAction = "APPROVE" | "REJECT" | "MODIFY";

export interface ClosedInterval {
  start_min: number;
  end_min: number;
  reason?: string;
}

export interface RunwayConfig {
  runway_id: string;
  horizon_start_min: number;
  horizon_end_min: number;
  time_step_min: number;
  minimum_separation_min: number;
  closed_intervals: ClosedInterval[];
  separation_matrix?: Record<string, Record<string, number>> | null;
  separation_model_note?: string;
}

export interface AircraftInput {
  aircraft_id: string;
  aircraft_type: string;
  readiness_time_min: number;
  fuel_urgency: number;
  weather_impact: number;
  delay_urgency: number;
  emergency_severity: number;
  wake_category?: string | null;
  separation_class?: string | null;
  target_landing_time_min?: number | null;
  declared_event?: string | null;
  notes?: string | null;
}

export interface TrafficInstance {
  traffic_instance_id: string;
  operating_scenario_id?: string | null;
  runway_config: RunwayConfig;
  aircraft: AircraftInput[];
  random_seed: number;
  generation_metadata?: Record<string, unknown>;
  created_at?: string;
}

export interface PriorityCriterionConfig {
  key: "fuel_urgency" | "weather_impact" | "delay_urgency" | "emergency_severity";
  label: string;
  weight: number;
  direction: "benefit" | "cost";
}

export interface PriorityConfig {
  criteria: PriorityCriterionConfig[];
  priority_mode: PriorityMode;
  blend_alpha: number;
  emergency_threshold: number;
}

export interface AircraftTriggeredRule {
  rule_id: string;
  consequent: string;
  firing_strength: number;
  antecedents: Record<string, string>;
  description?: string;
}

export interface PriorityResult {
  aircraft_id: string;
  aircraft_type: string;
  readiness_time_min: number;
  raw_criteria: Record<string, number>;
  memberships: Record<string, Record<string, number>>;
  fuzzy_score: number;
  fuzzy_label: string;
  triggered_rules: AircraftTriggeredRule[];
  topsis_normalized: Record<string, number>;
  topsis_weighted: Record<string, number>;
  topsis_distance_positive: number;
  topsis_distance_negative: number;
  topsis_score: number;
  topsis_rank: number;
  priority_mode: PriorityMode;
  blend_alpha?: number | null;
  priority_score: number;
  priority_weight: number;
  is_emergency: boolean;
}

export interface ScheduleAssignment {
  aircraft_id: string;
  landing_time_min: number;
  delay_min: number;
  tardiness_min?: number | null;
}

export interface FeasibilityReport {
  is_feasible: boolean;
  missing_aircraft: string[];
  duplicate_aircraft: string[];
  unknown_aircraft: string[];
  readiness_violations: Array<Record<string, unknown>>;
  separation_violations: Array<Record<string, unknown>>;
  closure_violations: Array<Record<string, unknown>>;
  horizon_violations: Array<Record<string, unknown>>;
  same_slot_violations: Array<Record<string, unknown>>;
  total_violations: number;
  validation_errors: string[];
}

export interface ScheduleMetrics {
  feasible: boolean;
  total_waiting_delay_min: number;
  average_waiting_delay_min: number;
  max_waiting_delay_min: number;
  weighted_total_delay: number;
  emergency_count: number;
  emergency_delay_min?: number | null;
  emergency_max_delay_min?: number | null;
  priority_order_compliance_pct: number;
  priority_inversions: number;
  makespan_min: number;
  last_landing_min?: number | null;
  total_tardiness_min?: number | null;
  constraint_violation_count: number;
  violation_counts_by_type: Record<string, number>;
  delay_definition?: string;
  runtime_boundary_note?: string;
}

export interface QUBOStateDetail {
  num_variables: number;
  penalty_mode: "adaptive" | "fixed";
  penalty_a: number;
  penalty_b: number;
  constant_offset: number;
  reference_bound_j?: number | null;
  raw_lowest_energy?: number | null;
  raw_lowest_energy_state: ScheduleAssignment[];
  raw_state_feasible: boolean;
  raw_state_validation?: FeasibilityReport | null;
  raw_unassigned_aircraft: string[];
  raw_multiply_assigned_aircraft: Record<string, number[]>;
  best_feasible_energy?: number | null;
  best_feasible_state?: ScheduleAssignment[] | null;
  best_feasible_validation?: FeasibilityReport | null;
  solver_backend: string;
  fallback_used: boolean;
  num_reads: number;
  sweeps_per_read: number;
  initial_temp: number;
  final_temp: number;
  cooling_rate: number;
}

export interface AlgorithmResult {
  algorithm: string;
  strategy: string;
  display_name: string;
  assignments: ScheduleAssignment[];
  raw_sequence: string[];
  raw_feasible: boolean;
  recommended_assignments_source: "raw" | "best_feasible_sa" | "none";
  validation: FeasibilityReport;
  validation_errors: string[];
  metrics: ScheduleMetrics;
  runtime_ms: number;
  validation_ms: number;
  seed?: number | null;
  parameters: Record<string, unknown>;
  unscheduled_aircraft: string[];
  status_note: string;
  fallback_used: boolean;
  convergence_history?: Array<Record<string, number>> | null;
  ga_best_raw_fitness?: number | null;
  ga_best_feasible_fitness?: number | null;
  raw_lowest_energy_state?: ScheduleAssignment[] | null;
  raw_state_feasible?: boolean | null;
  best_feasible_state?: ScheduleAssignment[] | null;
  qubo_details?: QUBOStateDetail | null;
}

export interface Recommendation {
  status: RecommendationStatus;
  selected_algorithm?: string | null;
  selected_strategy?: string | null;
  reason: string;
  tie_break_policy: string;
  assignments: ScheduleAssignment[];
  ineligible_reasons: Record<string, string>;
}

export interface ReviewRecord {
  review_id: string;
  run_id: string;
  reviewer: string;
  action: ReviewAction;
  status: ReviewStatus;
  comments: string;
  timestamp: string;
  modified_assignments?: ScheduleAssignment[] | null;
  validation?: FeasibilityReport | null;
  metrics?: ScheduleMetrics | null;
  operational_warning: string;
}

export interface ExperimentRecord {
  run_id: string;
  traffic_instance_id: string;
  operating_scenario_id?: string | null;
  random_seed: number;
  app_version: string;
  solver_version: string;
  created_at: string;
  runway_status: RunwayStatus;
  traffic_instance: TrafficInstance;
  priority_config: PriorityConfig;
  priority_results: PriorityResult[];
  algorithm_results: AlgorithmResult[];
  recommendation: Recommendation;
  review_status: ReviewStatus;
  latest_review?: ReviewRecord | null;
  disclaimer: string;
}

export interface ExperimentSummary {
  run_id: string;
  traffic_instance_id: string;
  operating_scenario_id?: string | null;
  random_seed: number;
  aircraft_count: number;
  runway_status: RunwayStatus;
  selected_algorithm?: string | null;
  recommendation_status: RecommendationStatus;
  review_status: ReviewStatus;
  app_version: string;
  created_at: string;
}

export const DEFAULT_AIRCRAFT_WEIGHTS: Record<string, number> = {
  fuel_urgency: 0.30,
  weather_impact: 0.20,
  delay_urgency: 0.20,
  emergency_severity: 0.30,
};

export interface AlgorithmSelection {
  fcfs: boolean;
  greedy: boolean;
  greedy_strategy: GreedyCompareOption;
  ga: boolean;
  qubo: boolean;
  ga_params?: Record<string, unknown>;
  qubo_params?: Record<string, unknown>;
}
