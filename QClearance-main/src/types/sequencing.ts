export type SequenceMethod =
  | "FCFS"
  | "GREEDY"
  | "TOPSIS_GUIDED"
  | "GA"
  | "QUBO"
  | "HUMAN_ADJUSTED";

export interface SequenceMetricsRow {
  aircraft_id: string;
  scheduled_time: number;
  nominal_eta: number;
  delay: number;
  separation_gap: number;
  runway_occupancy: number;
  violation: boolean;
  priority_score?: number;
}

export interface SequenceResult {
  method: SequenceMethod;
  sequence: string[];
  feasible: boolean;
  total_delay: number;
  average_delay: number;
  max_delay: number;
  weighted_delay: number;
  priority_order_cost: number; // Count of aircraft pairs ordered against priority rank
  emergency_priority_violations: number;
  priority_satisfaction: number; // 0 to 100%
  makespan: number;
  constraint_violations: number;
  objective_value: number;
  runtime_ms: number;
  schedule_stability?: number; // Distance or concordance vs reference
  rows?: SequenceMetricsRow[];
  metadata?: Record<string, unknown>;
}

export interface HumanActionLog {
  id: string;
  timestamp: string;
  user: string;
  action: "MOVE" | "SWAP" | "RESET" | "APPROVE" | "REJECT";
  aircraft_id?: string;
  from_position?: number;
  to_position?: number;
  reason?: string;
}

export interface HumanReviewState {
  baseMethod: SequenceMethod;
  originalSequence: string[];
  currentSequence: string[];
  status: "draft" | "accepted" | "rejected";
  notes: string;
  actionLogs: HumanActionLog[];
}

export interface MonteCarloEvaluationItem {
  method: SequenceMethod;
  mean_delay: number;
  std_delay: number;
  worst_delay: number;
  mean_makespan: number;
  violation_rate: number; // percentage of runs with >= 1 violation
  realizations: number[];
}
