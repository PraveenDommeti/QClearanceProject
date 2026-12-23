import { useResearch } from "@/contexts/ResearchPipelineContext";
import { getEtaNominal } from "@/lib/aircraftModel";
import { runwayApi } from "@/services/runwayApi";
import type { PrioritizedAircraft } from "@/types/aircraft";
import type {
  AlgorithmResult,
  ExperimentRecord,
  RunwayConfig,
  ScheduleAssignment,
  TrafficInstance,
} from "@/types/runway";
import type { Scenario, ScenarioType } from "@/types/scenario";
import type { SequenceResult } from "@/types/sequencing";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

interface RunwayResultsContextType {
  scenarioId: string;
  aircraftCount: number;
  seed: number;
  experiment: ExperimentRecord | null;
  loading: boolean;
  error: string | null;
  activeSignature: string | null;
  runForCurrentScenario: (overrideScenarioType?: ScenarioType) => Promise<ExperimentRecord | null>;
}

const RunwayResultsContext = createContext<RunwayResultsContextType | undefined>(undefined);

function buildTrafficFromScenario(
  scenario: Scenario,
  prioritized: PrioritizedAircraft[],
): TrafficInstance {
  const sourceList = prioritized.length === scenario.aircraft.length ? prioritized : scenario.aircraft;
  const avgSep = Math.max(
    1,
    Math.round(
      sourceList.reduce((sum, ac) => sum + Math.max(ac.runway_occupancy_time, ac.required_separation), 0) /
        Math.max(1, sourceList.length),
    ),
  );

  const aircraft = sourceList.map((ac) => {
    const nominal = Math.max(0, Math.round(getEtaNominal(ac)));
    return {
      aircraft_id: ac.aircraft_id,
      aircraft_type: ac.aircraft_type,
      readiness_time_min: nominal,
      fuel_urgency: Number(Math.min(10, Math.max(0, ac.fuel_criticality)).toFixed(2)),
      weather_impact: Number(Math.min(10, Math.max(0, ac.weather_severity)).toFixed(2)),
      delay_urgency: Number(Math.min(10, Math.max(0, ac.risk)).toFixed(2)),
      emergency_severity: Number(Math.min(10, Math.max(0, ac.emergency_level)).toFixed(2)),
      wake_category: ac.aircraft_type,
    };
  });

  const maxReady = aircraft.reduce((m, a) => Math.max(m, a.readiness_time_min), 0);
  const horizonEnd = Math.max(90, maxReady + aircraft.length * avgSep + 20);
  const allRunwaysUnavailable =
    scenario.runways.length > 0 && scenario.runways.every((r) => r.status !== "AVAILABLE");

  const runway_config: RunwayConfig = {
    runway_id: scenario.runways[0]?.runway_id ?? "RWY-09",
    horizon_start_min: 0,
    horizon_end_min: horizonEnd,
    time_step_min: 1,
    minimum_separation_min: avgSep,
    closed_intervals: allRunwaysUnavailable
      ? [{ start_min: 0, end_min: horizonEnd, reason: "All runways closed/maintenance in scenario" }]
      : [],
  };

  return {
    traffic_instance_id: `${scenario.scenario_id}-${scenario.aircraft_count}AC-SEED${scenario.seed}`,
    operating_scenario_id: scenario.scenario_type,
    runway_config,
    aircraft,
    random_seed: scenario.seed,
  };
}

function buildLocalFallbackExperiment(
  traffic: TrafficInstance,
  prioritized: PrioritizedAircraft[],
  localResults: SequenceResult[],
): ExperimentRecord {
  const byId = new Map(prioritized.map((a) => [a.aircraft_id, a]));
  const algorithm_results: AlgorithmResult[] = localResults.map((res) => {
    const assignments: ScheduleAssignment[] = (res.rows ?? []).map((row) => ({
      aircraft_id: row.aircraft_id,
      landing_time_min: Math.round(row.scheduled_time),
      delay_min: Math.round(row.delay),
    }));
    const emergDelays = (res.rows ?? [])
      .filter((row) => (byId.get(row.aircraft_id)?.emergency_level ?? 0) >= 7)
      .map((row) => row.delay);
    const emergMean =
      emergDelays.length > 0 ? emergDelays.reduce((s, d) => s + d, 0) / emergDelays.length : null;
    const emergMax = emergDelays.length > 0 ? Math.max(...emergDelays) : null;

    return {
      algorithm: res.method,
      strategy:
        res.method === "FCFS"
          ? "strict_arrival_order"
          : res.method === "GREEDY"
            ? "priority_first"
            : res.method === "GA"
              ? "permutation_ox1_tournament"
              : "qubo_adaptive_custom_classical_sa",
      display_name:
        res.method === "FCFS"
          ? "FCFS Baseline"
          : res.method === "GREEDY"
            ? "Greedy (Priority-First)"
            : res.method === "GA"
              ? "Genetic Algorithm"
              : "QUBO (Classical SA)",
      assignments,
      raw_sequence: res.sequence,
      raw_feasible: res.feasible,
      recommended_assignments_source: res.feasible ? "raw" : "none",
      validation: {
        is_feasible: res.feasible,
        missing_aircraft: [],
        duplicate_aircraft: [],
        unknown_aircraft: [],
        readiness_violations: [],
        separation_violations: [],
        closure_violations: [],
        horizon_violations: [],
        same_slot_violations: [],
        total_violations: res.constraint_violations,
        validation_errors: [],
      },
      validation_errors: [],
      metrics: {
        feasible: res.feasible,
        total_waiting_delay_min: res.total_delay,
        average_waiting_delay_min: res.average_delay,
        max_waiting_delay_min: res.max_delay,
        weighted_total_delay: res.weighted_delay,
        emergency_count: emergDelays.length,
        emergency_delay_min: emergMean,
        emergency_max_delay_min: emergMax,
        priority_order_compliance_pct: res.priority_satisfaction,
        priority_inversions: res.priority_order_cost,
        makespan_min: res.makespan,
        constraint_violation_count: res.constraint_violations,
        violation_counts_by_type: {
          missing: 0,
          duplicate: 0,
          unknown: 0,
          readiness: 0,
          separation: res.constraint_violations,
          closure: 0,
          horizon: 0,
          same_slot: 0,
        },
      },
      runtime_ms: res.runtime_ms,
      validation_ms: 0.1,
      seed: traffic.random_seed,
      parameters: res.metadata ?? {},
      unscheduled_aircraft: [],
      status_note: "Computed locally from active scenario parameters.",
      fallback_used: false,
    };
  });

  const feasible = algorithm_results.filter((r) => r.validation.is_feasible);
  feasible.sort(
    (a, b) =>
      a.metrics.weighted_total_delay - b.metrics.weighted_total_delay ||
      a.metrics.average_waiting_delay_min - b.metrics.average_waiting_delay_min ||
      a.runtime_ms - b.runtime_ms,
  );
  const winner = feasible[0] ?? null;

  return {
    run_id: `local-${traffic.traffic_instance_id}`,
    traffic_instance_id: traffic.traffic_instance_id,
    operating_scenario_id: traffic.operating_scenario_id,
    random_seed: traffic.random_seed,
    app_version: "2.0.0-local",
    solver_version: "ts-local-fallback",
    created_at: new Date().toISOString(),
    runway_status: traffic.runway_config.closed_intervals.length > 0 ? "BLOCKED" : "OPEN",
    traffic_instance: traffic,
    priority_config: {
      criteria: [
        { key: "fuel_urgency", label: "Fuel Urgency", weight: 0.3, direction: "benefit" },
        { key: "weather_impact", label: "Weather Impact", weight: 0.2, direction: "benefit" },
        { key: "delay_urgency", label: "Delay Urgency", weight: 0.2, direction: "benefit" },
        { key: "emergency_severity", label: "Emergency Severity", weight: 0.3, direction: "benefit" },
      ],
      priority_mode: "topsis_only",
      blend_alpha: 0.35,
      emergency_threshold: 7,
    },
    priority_results: [],
    algorithm_results,
    recommendation: {
      status: winner ? "PENDING_REVIEW" : "NO_FEASIBLE_SCHEDULE",
      selected_algorithm: winner?.algorithm ?? null,
      selected_strategy: winner?.strategy ?? null,
      reason: winner
        ? `Selected ${winner.display_name} with lowest weighted_total_delay=${winner.metrics.weighted_total_delay.toFixed(2)}.`
        : "No feasible schedule found.",
      tie_break_policy: "Lowest weighted delay among feasible schedules.",
      assignments: winner?.assignments ?? [],
      ineligible_reasons: {},
    },
    review_status: "PENDING_REVIEW",
    disclaimer: "Academic research simulation only.",
  };
}

export function RunwayResultsProvider({ children }: { children: React.ReactNode }) {
  const {
    currentScenario,
    currentConfig,
    setCurrentConfig,
    generate,
    fuzzyStatus,
    runFuzzyAll,
    topsisStatus,
    runTOPSIS,
    prioritizedAircraft,
    gaOptions,
    runAllModels,
  } = useResearch();

  const [experiment, setExperiment] = useState<ExperimentRecord | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [activeSignature, setActiveSignature] = useState<string | null>(null);
  const pendingScenarioRef = useRef<ScenarioType | null>(null);

  const executeForScenario = useCallback(
    async (scenario: Scenario, prioritized: PrioritizedAircraft[]) => {
      const sig = `${scenario.scenario_id}-${scenario.scenario_type}-${scenario.aircraft_count}-${scenario.seed}`;
      setLoading(true);
      setError(null);

      const traffic = buildTrafficFromScenario(scenario, prioritized);
      try {
        const record = await runwayApi.compareSequencing({
          traffic_instance_id: traffic.traffic_instance_id,
          operating_scenario_id: traffic.operating_scenario_id,
          random_seed: traffic.random_seed,
          runway: traffic.runway_config,
          aircraft: traffic.aircraft,
          algorithms: {
            fcfs: true,
            greedy: true,
            greedy_strategy: "priority_first",
            ga: true,
            qubo: true,
            ga_params: {
              population_size: gaOptions.populationSize,
              generations: gaOptions.generations,
              crossover_rate: gaOptions.crossoverRate,
              mutation_rate: gaOptions.mutationRate,
              seed: scenario.seed,
            },
          },
          persist: true,
        });
        setExperiment(record);
        setActiveSignature(sig);
        return record;
      } catch (err) {
        // Fallback to local TypeScript engines so scenario-based results still compute if FastAPI is offline
        const localResults = runAllModels();
        if (localResults.length > 0) {
          const fallbackRecord = buildLocalFallbackExperiment(traffic, prioritized, localResults);
          setExperiment(fallbackRecord);
          setActiveSignature(sig);
          return fallbackRecord;
        }
        const msg = (err as Error).message || "Failed to run sequencing comparison";
        setError(msg);
        toast.error("Sequencing comparison failed", { description: msg });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [gaOptions, runAllModels],
  );

  const runForCurrentScenario = useCallback(
    async (overrideScenarioType?: ScenarioType): Promise<ExperimentRecord | null> => {
      if (overrideScenarioType && overrideScenarioType !== currentScenario?.scenario_type) {
        pendingScenarioRef.current = overrideScenarioType;
        setCurrentConfig({ scenarioType: overrideScenarioType });
        return null;
      }

      const sc = currentScenario ?? generate();
      if (!sc) return null;

      if (fuzzyStatus !== "done") {
        runFuzzyAll();
      }
      if (topsisStatus !== "done") {
        runTOPSIS();
      }

      return executeForScenario(sc, prioritizedAircraft);
    },
    [
      currentScenario,
      setCurrentConfig,
      generate,
      fuzzyStatus,
      runFuzzyAll,
      topsisStatus,
      runTOPSIS,
      executeForScenario,
      prioritizedAircraft,
    ],
  );

  // When scenarioType is changed from the Sequencing/Evaluation dropdown, regenerate + re-score + re-compare
  useEffect(() => {
    if (pendingScenarioRef.current && currentConfig.scenarioType === pendingScenarioRef.current) {
      pendingScenarioRef.current = null;
      const sc = generate();
      if (sc) {
        runFuzzyAll();
        runTOPSIS();
      }
    }
  }, [currentConfig.scenarioType, generate, runFuzzyAll, runTOPSIS]);

  // Automatically re-compute when the user's active scenario or TOPSIS output changes
  useEffect(() => {
    if (!currentScenario) return;
    if (fuzzyStatus !== "done") {
      runFuzzyAll();
      return;
    }
    if (topsisStatus !== "done") {
      runTOPSIS();
      return;
    }
    const sig = `${currentScenario.scenario_id}-${currentScenario.scenario_type}-${currentScenario.aircraft_count}-${currentScenario.seed}`;
    if (sig !== activeSignature && !loading) {
      void executeForScenario(currentScenario, prioritizedAircraft);
    }
  }, [
    currentScenario,
    fuzzyStatus,
    topsisStatus,
    prioritizedAircraft,
    activeSignature,
    loading,
    runFuzzyAll,
    runTOPSIS,
    executeForScenario,
  ]);

  return (
    <RunwayResultsContext.Provider
      value={{
        scenarioId: currentScenario?.scenario_type ?? currentConfig.scenarioType,
        aircraftCount: currentScenario?.aircraft_count ?? currentConfig.aircraftCount,
        seed: currentScenario?.seed ?? currentConfig.seed,
        experiment,
        loading,
        error,
        activeSignature,
        runForCurrentScenario,
      }}
    >
      {children}
    </RunwayResultsContext.Provider>
  );
}

export function useRunwayResults(): RunwayResultsContextType {
  const ctx = useContext(RunwayResultsContext);
  if (!ctx) throw new Error("useRunwayResults must be used within RunwayResultsProvider");
  return ctx;
}
