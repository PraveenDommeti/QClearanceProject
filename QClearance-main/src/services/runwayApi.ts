import type {
  AlgorithmResult,
  AlgorithmSelection,
  ExperimentRecord,
  ExperimentSummary,
  FeasibilityReport,
  PriorityConfig,
  PriorityMode,
  PriorityResult,
  ReviewAction,
  ReviewRecord,
  ReviewStatus,
  RunwayConfig,
  RunwayStatus,
  ScheduleAssignment,
  ScheduleMetrics,
  TrafficInstance,
} from "@/types/runway";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { detail?: unknown };
      if (typeof body.detail === "string") {
        message = body.detail;
      } else if (body.detail) {
        message = JSON.stringify(body.detail);
      }
    } catch {
      const txt = await res.text().catch(() => "");
      if (txt) message = txt;
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export interface HealthResponse {
  status: string;
  version: string;
  phase1: string;
  phase2: string;
  solver_backend: string;
  disclaimer: string;
}

export interface Phase1ScenarioTemplate {
  scenario_id: string;
  name: string;
  description: string;
  risk: number;
  complexity: number;
  time_criticality: number;
  training_value: number;
}

export const runwayApi = {
  health: () => apiRequest<HealthResponse>("/api/health"),

  listPhase1Templates: () =>
    apiRequest<{ scope_warning: string; scenarios: Phase1ScenarioTemplate[] }>("/api/scenarios"),

  getConfig: () =>
    apiRequest<{
      defaults: { runway: RunwayConfig; algorithms: Record<string, Record<string, unknown>> };
      priority_config: PriorityConfig;
      disclaimer: string;
    }>("/api/runway/config"),

  generateTraffic: (payload: {
    operating_scenario_id: string;
    aircraft_count: number;
    random_seed: number;
    runway?: RunwayConfig;
    traffic_instance_id?: string;
  }) =>
    apiRequest<{
      traffic_instance: TrafficInstance;
      runway_status: RunwayStatus;
      disclaimer: string;
    }>("/api/runway/traffic/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  validateTraffic: (traffic_instance: TrafficInstance) =>
    apiRequest<{
      valid: boolean;
      aircraft_count: number;
      runway_status: RunwayStatus;
      open_slot_count: number;
      capacity_warning?: string | null;
    }>("/api/runway/traffic/validate", {
      method: "POST",
      body: JSON.stringify({ traffic_instance }),
    }),

  calculatePriorities: (payload: {
    traffic_instance: TrafficInstance;
    weights_override?: Record<string, number>;
    priority_mode?: PriorityMode;
    blend_alpha?: number;
    emergency_threshold?: number;
  }) =>
    apiRequest<{
      traffic_instance_id: string;
      priority_config: PriorityConfig;
      priority_results: PriorityResult[];
      note: string;
      disclaimer: string;
    }>("/api/runway/priority/calculate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  compareSequencing: (payload: {
    traffic_instance_id: string;
    operating_scenario_id?: string | null;
    random_seed: number;
    runway: RunwayConfig;
    aircraft: TrafficInstance["aircraft"];
    algorithms: AlgorithmSelection;
    priority_weights?: Record<string, number>;
    priority_mode?: PriorityMode;
    blend_alpha?: number;
    emergency_threshold?: number;
    persist?: boolean;
  }) =>
    apiRequest<ExperimentRecord>("/api/runway/sequencing/compare", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  runSingleAlgorithm: (
    algorithm: string,
    payload: {
      traffic_instance_id: string;
      operating_scenario_id?: string | null;
      random_seed: number;
      runway: RunwayConfig;
      aircraft: TrafficInstance["aircraft"];
      strategy?: string;
      params?: Record<string, unknown>;
      priority_weights?: Record<string, number>;
      priority_mode?: PriorityMode;
      blend_alpha?: number;
      emergency_threshold?: number;
    },
  ) =>
    apiRequest<{
      result: AlgorithmResult;
      priority_results: PriorityResult[];
    }>(`/api/runway/sequencing/${algorithm.toLowerCase()}`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  validateSchedule: (payload: {
    traffic_instance: TrafficInstance;
    assignments: ScheduleAssignment[];
    priority_weights?: Record<string, number>;
    priority_mode?: PriorityMode;
    blend_alpha?: number;
    emergency_threshold?: number;
  }) =>
    apiRequest<{
      validation: FeasibilityReport;
      metrics: ScheduleMetrics;
      disclaimer: string;
    }>("/api/runway/sequencing/validate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listExperiments: (limit = 100) =>
    apiRequest<{ experiments: ExperimentSummary[] }>(`/api/runway/experiments?limit=${limit}`),

  getExperiment: (runId: string) =>
    apiRequest<ExperimentRecord>(`/api/runway/experiments/${encodeURIComponent(runId)}`),

  submitReview: (
    runId: string,
    payload: {
      reviewer: string;
      action: ReviewAction;
      comments: string;
      modified_assignments?: ScheduleAssignment[];
    },
  ) =>
    apiRequest<ReviewRecord>(`/api/runway/experiments/${encodeURIComponent(runId)}/review`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getReviewState: (runId: string) =>
    apiRequest<{
      run_id: string;
      status: ReviewStatus;
      latest_review: ReviewRecord | null;
      history: ReviewRecord[];
      operational_warning: string;
    }>(`/api/runway/experiments/${encodeURIComponent(runId)}/review`),

  exportUrl: (runId: string, format: "csv" | "json") =>
    `${API_BASE}/api/runway/experiments/${encodeURIComponent(runId)}/export.${format}`,
};
