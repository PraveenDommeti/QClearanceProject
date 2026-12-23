import { solveFcfs } from "@/algorithms/fcfs";
import { calculateFuzzyBatch, DEFAULT_FUZZY_CONFIG, type FuzzyEngineConfig } from "@/algorithms/fuzzyEngine";
import { runGaOptimization, type GAConvergencePoint, type GAOptions } from "@/algorithms/geneticAlgorithm";
import { solveGreedy } from "@/algorithms/greedy";
import { QUBOSequencer } from "@/algorithms/qubo";
import {
    deleteScenario,
    generateScenario,
    loadSavedScenarios,
    saveScenario,
    scenarioToCSV,
    scenarioToJSON,
    type ScenarioValidationError,
} from "@/algorithms/scenarioGenerator";
import { computeScheduleStability, sequenceObjective, validateAndComputeMetrics } from "@/algorithms/sequenceMetrics";
import { runTOPSIS as calculateTOPSIS, type TOPSISValidationError } from "@/algorithms/topsisService";
import { defaultCriteria, settings } from "@/config";
import { enrichAircraftList, getEtaLower, getEtaNominal, getEtaUpper } from "@/lib/aircraftModel";
import { mulberry32 } from "@/lib/prng";
import type { Aircraft, PrioritizedAircraft } from "@/types/aircraft";
import type { FuzzyResult } from "@/types/fuzzy";
import type { Scenario, ScenarioConfig } from "@/types/scenario";
import type {
    HumanActionLog,
    HumanReviewState,
    MonteCarloEvaluationItem,
    SequenceMethod,
    SequenceResult,
} from "@/types/sequencing";
import type { Criterion, TOPSISMatrices, TOPSISResult } from "@/types/topsis";
import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { toast } from "sonner";

interface ResearchErrorState {
  error: ScenarioValidationError | TOPSISValidationError | Error | null;
  source: "scenario" | "fuzzy" | "topsis" | null;
}

interface ResearchOverrides {
  criteriaWeights?: Record<string, number>;
  fuzzyConfig?: Partial<FuzzyEngineConfig>;
}

export interface QuboDetails {
  numVariables: number;
  energy: number;
  iterations: number;
  solverUsed: string;
  runtime_ms: number;
}

interface ResearchPipelineContextType {
  currentScenario: Scenario | null;
  currentConfig: ScenarioConfig;
  setCurrentConfig: (cfg: Partial<ScenarioConfig>) => void;
  generate: () => Scenario | null;
  setScenario: (scenario: Scenario) => void;

  fuzzyResults: Map<string, FuzzyResult>;
  fuzzyStatus: "idle" | "done" | "error";
  runFuzzyAll: () => FuzzyResult[] | null;

  topsisResults: TOPSISResult[];
  topsisMatrices: TOPSISMatrices | null;
  topsisStatus: "idle" | "done" | "error";
  runTOPSIS: (overrideCriteria?: Criterion[]) => TOPSISResult[] | null;

  prioritizedAircraft: PrioritizedAircraft[];
  baselineResults: SequenceResult[];
  approvedBaseline: SequenceResult | null;
  optimizationResults: SequenceResult[];
  evaluationReady: boolean;
  runBaselineComparison: () => SequenceResult[];
  runAllModels: () => SequenceResult[];
  approveBaseline: (method: SequenceResult["method"]) => void;
  runOptimizers: () => SequenceResult[];

  // Module 5 (GA & QUBO configuration & inspection)
  gaOptions: GAOptions;
  setGaOptions: (opts: Partial<GAOptions>) => void;
  gaConvergenceHistory: GAConvergencePoint[];
  quboDetails: QuboDetails | null;

  // Module 6 (Human-in-the-Loop)
  humanReviewState: HumanReviewState | null;
  humanAdjustedResult: SequenceResult | null;
  initHumanReview: (baseMethod?: SequenceMethod) => void;
  moveFlightInReview: (fromIndex: number, toIndex: number, reason?: string) => void;
  swapFlightsInReview: (indexA: number, indexB: number, reason?: string) => void;
  setHumanNotes: (notes: string) => void;
  acceptHumanReview: (reason?: string) => void;
  resetHumanReview: () => void;
  rejectHumanReview: (reason?: string) => void;

  // Module 7 (Evaluation & Experimental Analysis)
  allEvaluationResults: SequenceResult[];
  monteCarloResults: MonteCarloEvaluationItem[];
  runMonteCarlo: (numRuns?: number) => MonteCarloEvaluationItem[];

  overrides: ResearchOverrides;
  setOverrides: (ov: ResearchOverrides) => void;

  savedScenarios: Scenario[];
  persistScenario: () => void;
  removeSaved: (id: string) => void;
  refreshSaved: () => void;

  exportJSON: () => string | null;
  exportCSV: () => string | null;

  errorState: ResearchErrorState;
  clearError: () => void;
}

const ResearchPipelineContext = createContext<ResearchPipelineContextType | undefined>(undefined);

function makeSequenceResult(
  method: SequenceResult["method"],
  sequence: string[],
  aircraft: Aircraft[],
  runtime_ms: number,
  referenceSequence?: string[],
  metadata?: Record<string, unknown>,
): SequenceResult {
  const map = Object.fromEntries(aircraft.map((item) => [item.aircraft_id, item]));
  const metrics = validateAndComputeMetrics(sequence, map);
  const stability = referenceSequence
    ? computeScheduleStability(sequence, referenceSequence)
    : 0;

  return {
    method,
    sequence: metrics.sequence,
    feasible: metrics.feasible,
    total_delay: metrics.total_delay,
    average_delay: metrics.average_delay,
    max_delay: metrics.max_delay,
    weighted_delay: metrics.weighted_delay,
    priority_order_cost: metrics.priority_order_cost,
    emergency_priority_violations: metrics.emergency_priority_violations,
    priority_satisfaction: metrics.priority_satisfaction,
    makespan: metrics.makespan,
    constraint_violations: metrics.violations,
    objective_value: Math.round(sequenceObjective(metrics) * 1000) / 1000,
    runtime_ms: Math.round(runtime_ms * 100) / 100,
    schedule_stability: stability,
    rows: metrics.rows,
    metadata,
  };
}

function effectiveCriteria(overrides: ResearchOverrides): Criterion[] {
  if (!overrides.criteriaWeights) return defaultCriteria;
  let total = 0;
  const out = defaultCriteria.map((c) => {
    const w = overrides.criteriaWeights![c.key] ?? c.weight;
    total += w;
    return { ...c, weight: w };
  });
  if (Number.isFinite(total) && total > 0 && Math.abs(total - 1.0) > 1e-9) {
    out.forEach((c) => (c.weight = c.weight / total));
  }
  return out;
}

export function ResearchPipelineProvider({ children }: { children: React.ReactNode }) {
  const [currentScenario, setCurrentScenario] = useState<Scenario | null>(null);
  const [currentConfig, setCurrentConfigInner] = useState<ScenarioConfig>({
    scenarioType: settings.simulationDefaults.scenarioType as Scenario["scenario_type"],
    aircraftCount: settings.simulationDefaults.aircraftCount,
    uncertaintyLevel: settings.simulationDefaults.uncertaintyLevel as Scenario["uncertainty_level"],
    seed: settings.simulationDefaults.seed,
  });
  const [fuzzyResults, setFuzzyResults] = useState<Map<string, FuzzyResult>>(new Map());
  const [fuzzyStatus, setFuzzyStatus] = useState<"idle" | "done" | "error">("idle");
  const [topsisResults, setTopsisResults] = useState<TOPSISResult[]>([]);
  const [topsisMatrices, setTopsisMatrices] = useState<TOPSISMatrices | null>(null);
  const [topsisStatus, setTopsisStatus] = useState<"idle" | "done" | "error">("idle");
  const [overrides, setOverrides] = useState<ResearchOverrides>({});
  const [savedScenarios, setSavedScenarios] = useState<Scenario[]>(() => loadSavedScenarios());
  const [errorState, setErrorState] = useState<ResearchErrorState>({ error: null, source: null });

  // Baseline, Optimization & Human Review state
  const [baselineResults, setBaselineResults] = useState<SequenceResult[]>([]);
  const [approvedBaseline, setApprovedBaseline] = useState<SequenceResult | null>(null);
  const [optimizationResults, setOptimizationResults] = useState<SequenceResult[]>([]);
  const [gaOptions, setGaOptionsState] = useState<GAOptions>({
    populationSize: 24,
    generations: 40,
    mutationRate: 0.2,
    crossoverRate: 0.85,
  });
  const [gaConvergenceHistory, setGaConvergenceHistory] = useState<GAConvergencePoint[]>([]);
  const [quboDetails, setQuboDetails] = useState<QuboDetails | null>(null);

  // Human Review State
  const [humanReviewState, setHumanReviewState] = useState<HumanReviewState | null>(null);
  const [humanAdjustedResult, setHumanAdjustedResult] = useState<SequenceResult | null>(null);

  // Monte Carlo Realizations
  const [monteCarloResults, setMonteCarloResults] = useState<MonteCarloEvaluationItem[]>([]);

  const setCurrentConfig = useCallback((cfg: Partial<ScenarioConfig>) => {
    setCurrentConfigInner((prev) => ({ ...prev, ...cfg }));
  }, []);

  const clearError = useCallback(() => setErrorState({ error: null, source: null }), []);
  const resetSequenceFlow = useCallback(() => {
    setBaselineResults([]);
    setApprovedBaseline(null);
    setOptimizationResults([]);
    setGaConvergenceHistory([]);
    setQuboDetails(null);
    setHumanReviewState(null);
    setHumanAdjustedResult(null);
    setMonteCarloResults([]);
  }, []);

  const generate = useCallback((): Scenario | null => {
    try {
      const sc = generateScenario(currentConfig);
      setCurrentScenario(sc);
      setFuzzyResults(new Map());
      setFuzzyStatus("idle");
      setTopsisResults([]);
      setTopsisMatrices(null);
      setTopsisStatus("idle");
      resetSequenceFlow();
      clearError();
      toast.success("Scenario generated", {
        description: `${sc.aircraft_count} aircraft • ${sc.scenario_type} • Uncertainty=${sc.uncertainty_level}`,
        duration: 2500,
      });
      return sc;
    } catch (err) {
      const e = err as Error;
      setErrorState({ error: err as ScenarioValidationError | Error, source: "scenario" });
      toast.error("Scenario generation failed", { description: e.message });
      return null;
    }
  }, [currentConfig, clearError, resetSequenceFlow]);

  const setScenario = useCallback((sc: Scenario) => {
    setCurrentScenario(sc);
    setFuzzyResults(new Map());
    setFuzzyStatus("idle");
    setTopsisResults([]);
    setTopsisMatrices(null);
    setTopsisStatus("idle");
    resetSequenceFlow();
    clearError();
  }, [clearError, resetSequenceFlow]);

  const runFuzzyAll = useCallback((): FuzzyResult[] | null => {
    if (!currentScenario) {
      toast.warning("No scenario loaded");
      return null;
    }
    try {
      const cfg = {
        ...DEFAULT_FUZZY_CONFIG,
        ...(overrides.fuzzyConfig ?? {}),
      } as FuzzyEngineConfig;
      const res = calculateFuzzyBatch(currentScenario.aircraft, cfg);
      const m = new Map<string, FuzzyResult>();
      res.forEach((r) => m.set(r.aircraft_id, r));
      setFuzzyResults(m);
      setFuzzyStatus("done");
      clearError();
      toast.success("Fuzzy prioritization complete", {
        description: `${res.length} aircraft scored`,
        duration: 2000,
      });
      return res;
    } catch (err) {
      const e = err as Error;
      setFuzzyStatus("error");
      setErrorState({ error: e, source: "fuzzy" });
      toast.error("Fuzzy calculation failed", { description: e.message });
      return null;
    }
  }, [currentScenario, overrides.fuzzyConfig, clearError]);

  const runTOPSIS = useCallback(
    (overrideCriteria?: Criterion[]): TOPSISResult[] | null => {
      if (!currentScenario) {
        toast.warning("No scenario loaded");
        return null;
      }
      try {
        const crit = overrideCriteria ?? effectiveCriteria(overrides);
        const { results, matrices } = calculateTOPSIS(currentScenario.aircraft, crit);
        setTopsisResults(results);
        setTopsisMatrices(matrices);
        setTopsisStatus("done");
        resetSequenceFlow();
        clearError();
        toast.success("TOPSIS ranking complete", {
          description: `#1 = ${results[0]?.aircraft_id ?? "-"} (score=${results[0]?.score.toFixed(3)})`,
          duration: 2500,
        });
        return results;
      } catch (err) {
        const e = err as Error;
        setTopsisStatus("error");
        setErrorState({ error: e, source: "topsis" });
        toast.error("TOPSIS failed", { description: e.message });
        return null;
      }
    },
    [currentScenario, overrides, clearError, resetSequenceFlow],
  );

  const refreshSaved = useCallback(() => setSavedScenarios(loadSavedScenarios()), []);
  const persistScenario = useCallback(() => {
    if (!currentScenario) return;
    const next = saveScenario(currentScenario);
    setSavedScenarios(next);
    toast.success("Scenario saved", { duration: 1500 });
  }, [currentScenario]);
  const removeSaved = useCallback((id: string) => {
    const next = deleteScenario(id);
    setSavedScenarios(next);
  }, []);

  const exportJSON = useCallback((): string | null => {
    if (!currentScenario) return null;
    return scenarioToJSON(currentScenario);
  }, [currentScenario]);
  const exportCSV = useCallback((): string | null => {
    if (!currentScenario) return null;
    return scenarioToCSV(currentScenario);
  }, [currentScenario]);

  const prioritizedAircraft = useMemo(
    () => enrichAircraftList(currentScenario?.aircraft ?? [], fuzzyResults, topsisResults),
    [currentScenario, fuzzyResults, topsisResults],
  );

  const setGaOptions = useCallback((opts: Partial<GAOptions>) => {
    setGaOptionsState((prev) => ({ ...prev, ...opts }));
  }, []);

  // Module 4: Baseline Sequencing
  const runBaselineComparison = useCallback((): SequenceResult[] => {
    if (!currentScenario || topsisStatus !== "done") {
      toast.warning("Run TOPSIS before comparing baseline sequences");
      return [];
    }
    if (!currentScenario.runways.some((runway) => runway.status === "AVAILABLE")) {
      toast.error("No runway is available in this scenario");
      return [];
    }
    try {
      const methods = [
        { method: "FCFS" as const, run: () => solveFcfs(prioritizedAircraft) },
        { method: "GREEDY" as const, run: () => solveGreedy(prioritizedAircraft) },
      ];
      const fcfsSol = solveFcfs(prioritizedAircraft);
      const referenceSeq = fcfsSol.sequence;

      const results = methods.map(({ method, run }) => {
        const start = performance.now();
        const solved = run();
        return makeSequenceResult(method, solved.sequence, prioritizedAircraft, performance.now() - start, referenceSeq);
      });
      setBaselineResults(results);
      setApprovedBaseline(null);
      setOptimizationResults([]);
      setHumanReviewState(null);
      setHumanAdjustedResult(null);
      setMonteCarloResults([]);
      toast.success("Baseline comparison complete", { description: "Review FCFS and Greedy before approving optimization" });
      return results;
    } catch (err) {
      toast.error("Baseline sequencing failed", { description: (err as Error).message });
      return [];
    }
  }, [currentScenario, topsisStatus, prioritizedAircraft]);

  const runAllModels = useCallback((): SequenceResult[] => {
    if (!currentScenario || topsisStatus !== "done") {
      toast.warning("Run TOPSIS before evaluating the sequencing models");
      return [];
    }
    if (!currentScenario.runways.some((runway) => runway.status === "AVAILABLE")) {
      toast.error("No runway is available in this scenario");
      return [];
    }

    try {
      const fcfsStarted = performance.now();
      const fcfs = solveFcfs(prioritizedAircraft);
      const fcfsRuntime = performance.now() - fcfsStarted;
      const referenceSequence = fcfs.sequence;

      const greedyStarted = performance.now();
      const greedy = solveGreedy(prioritizedAircraft);
      const greedyRuntime = performance.now() - greedyStarted;
      const baseline = [
        makeSequenceResult("FCFS", fcfs.sequence, prioritizedAircraft, fcfsRuntime, referenceSequence, {
          algorithm: "First-Come, First-Served",
        }),
        makeSequenceResult("GREEDY", greedy.sequence, prioritizedAircraft, greedyRuntime, referenceSequence, {
          algorithm: "Urgency-aware greedy dispatch",
        }),
      ];

      const gaStarted = performance.now();
      const ga = runGaOptimization(prioritizedAircraft, {
        seed: currentScenario.seed,
        initialSequence: referenceSequence,
        ...gaOptions,
      });
      const gaResult = makeSequenceResult("GA", ga.sequence, prioritizedAircraft, performance.now() - gaStarted, referenceSequence, {
        algorithm: "Genetic Algorithm",
        generations: ga.generations,
        populationSize: ga.populationSize,
      });
      setGaConvergenceHistory(ga.convergenceHistory);

      const quboStarted = performance.now();
      const quboInstance = new QUBOSequencer(prioritizedAircraft);
      const qubo = quboInstance.solveQubo(referenceSequence);
      const quboResult = makeSequenceResult("QUBO", qubo.sequence, prioritizedAircraft, performance.now() - quboStarted, referenceSequence, {
        algorithm: "QUBO global sequence optimization",
        binaryVariables: qubo.num_variables,
        searchIterations: qubo.searchIterations,
        energy: qubo.energy,
        solverUsed: qubo.solverUsed,
      });
      setQuboDetails({
        numVariables: qubo.num_variables,
        energy: qubo.energy,
        iterations: qubo.searchIterations,
        solverUsed: qubo.solverUsed,
        runtime_ms: qubo.runtime_ms,
      });

      const results = [...baseline, gaResult, quboResult];
      setBaselineResults(baseline);
      setApprovedBaseline(null);
      setOptimizationResults([gaResult, quboResult]);
      setHumanReviewState(null);
      setHumanAdjustedResult(null);
      setMonteCarloResults([]);
      toast.success("Four-model evaluation complete", {
        description: "FCFS, Greedy, GA, and QUBO are ready for comparison",
      });
      return results;
    } catch (err) {
      toast.error("Model evaluation failed", { description: (err as Error).message });
      return [];
    }
  }, [currentScenario, topsisStatus, prioritizedAircraft, gaOptions]);

  const approveBaseline = useCallback((method: SequenceResult["method"]) => {
    const selected = baselineResults.find((result) => result.method === method);
    if (!selected) {
      toast.error("Run the baseline comparison before approving a sequence");
      return;
    }
    setApprovedBaseline(selected);
    setOptimizationResults([]);
    toast.success(`${selected.method} baseline approved`, { description: "GA and QUBO are now unlocked for this scenario" });
  }, [baselineResults]);

  // Module 5: Optimization
  const runOptimizers = useCallback((): SequenceResult[] => {
    if (!currentScenario || topsisStatus !== "done" || !approvedBaseline) {
      toast.warning("Human approval of an FCFS or Greedy baseline is required first");
      return [];
    }
    try {
      const refSeq = baselineResults.find((b) => b.method === "FCFS")?.sequence ?? approvedBaseline.sequence;
      const startedGA = performance.now();
      const ga = runGaOptimization(prioritizedAircraft, {
        seed: currentScenario.seed,
        initialSequence: approvedBaseline.sequence,
        ...gaOptions,
      });
      const gaResult = makeSequenceResult("GA", ga.sequence, prioritizedAircraft, performance.now() - startedGA, refSeq, {
        generations: ga.generations,
        populationSize: ga.populationSize,
        approvedBaseline: approvedBaseline.method,
      });
      setGaConvergenceHistory(ga.convergenceHistory);

      const startedQUBO = performance.now();
      const quboInstance = new QUBOSequencer(prioritizedAircraft);
      const qubo = quboInstance.solveQubo(approvedBaseline.sequence);
      const quboRuntime = performance.now() - startedQUBO;
      const quboResult = makeSequenceResult("QUBO", qubo.sequence, prioritizedAircraft, quboRuntime, refSeq, {
        binaryVariables: qubo.num_variables,
        searchIterations: qubo.searchIterations,
        energy: qubo.energy,
        solverUsed: qubo.solverUsed,
        approvedBaseline: approvedBaseline.method,
      });
      setQuboDetails({
        numVariables: qubo.num_variables,
        energy: qubo.energy,
        iterations: qubo.searchIterations,
        solverUsed: qubo.solverUsed,
        runtime_ms: qubo.runtime_ms,
      });

      const results = [gaResult, quboResult];
      setOptimizationResults(results);
      toast.success("GA and QUBO optimization complete", {
        description: `GA Fitness=${ga.bestFitness.toFixed(2)}, QUBO Energy=${qubo.energy.toFixed(2)}`,
      });
      return results;
    } catch (err) {
      toast.error("Optimization failed", { description: (err as Error).message });
      return [];
    }
  }, [currentScenario, topsisStatus, approvedBaseline, prioritizedAircraft, baselineResults, gaOptions]);

  // Module 6: Human-in-the-Loop review actions
  const initHumanReview = useCallback((baseMethod?: SequenceMethod) => {
    const candidates = [...optimizationResults, ...baselineResults];
    if (candidates.length === 0) return;
    const feasibleCandidates = candidates.filter((candidate) => candidate.feasible);
    const pool = feasibleCandidates.length > 0 ? feasibleCandidates : candidates;
    const requested = baseMethod ? pool.find((candidate) => candidate.method === baseMethod) : undefined;
    const selected = requested
      || [...pool].sort((a, b) => a.objective_value - b.objective_value)[0];

    if (!selected) return;

    setHumanReviewState({
      baseMethod: selected.method,
      originalSequence: [...selected.sequence],
      currentSequence: [...selected.sequence],
      status: "draft",
      notes: "",
      actionLogs: [
        {
          id: `log-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          user: "Controller",
          action: "RESET",
          reason: `Loaded starting sequence from ${selected.method}`,
        },
      ],
    });
  }, [optimizationResults, baselineResults]);

  const moveFlightInReview = useCallback((fromIndex: number, toIndex: number, reason?: string) => {
    setHumanReviewState((prev) => {
      if (!prev) return null;
      if (fromIndex < 0 || fromIndex >= prev.currentSequence.length) return prev;
      if (toIndex < 0 || toIndex >= prev.currentSequence.length) return prev;
      if (fromIndex === toIndex) return prev;

      const updated = [...prev.currentSequence];
      const [item] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, item);

      const log: HumanActionLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        timestamp: new Date().toLocaleTimeString(),
        user: "Controller",
        action: "MOVE",
        aircraft_id: item,
        from_position: fromIndex + 1,
        to_position: toIndex + 1,
        reason: reason || "Manual controller repositioning",
      };

      return {
        ...prev,
        currentSequence: updated,
        actionLogs: [log, ...prev.actionLogs],
      };
    });
  }, []);

  const swapFlightsInReview = useCallback((indexA: number, indexB: number, reason?: string) => {
    setHumanReviewState((prev) => {
      if (!prev) return null;
      if (indexA < 0 || indexA >= prev.currentSequence.length) return prev;
      if (indexB < 0 || indexB >= prev.currentSequence.length) return prev;
      if (indexA === indexB) return prev;

      const updated = [...prev.currentSequence];
      const temp = updated[indexA];
      updated[indexA] = updated[indexB];
      updated[indexB] = temp;

      const log: HumanActionLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        timestamp: new Date().toLocaleTimeString(),
        user: "Controller",
        action: "SWAP",
        aircraft_id: `${temp} ↔ ${updated[indexA]}`,
        from_position: indexA + 1,
        to_position: indexB + 1,
        reason: reason || "Manual controller position swap",
      };

      return {
        ...prev,
        currentSequence: updated,
        actionLogs: [log, ...prev.actionLogs],
      };
    });
  }, []);

  const setHumanNotes = useCallback((notes: string) => {
    setHumanReviewState((prev) => (prev ? { ...prev, notes } : null));
  }, []);

  const acceptHumanReview = useCallback((reason?: string) => {
    if (!humanReviewState) return;
    const refSeq = baselineResults.find((b) => b.method === "FCFS")?.sequence;
    const res = makeSequenceResult(
      "HUMAN_ADJUSTED",
      humanReviewState.currentSequence,
      prioritizedAircraft,
      0,
      refSeq,
      {
        baseMethod: humanReviewState.baseMethod,
        notes: humanReviewState.notes,
        modificationCount: humanReviewState.actionLogs.filter((l) => l.action === "MOVE" || l.action === "SWAP").length,
      },
    );
    if (!res.feasible) {
      toast.error("Cannot approve an infeasible sequence", {
        description: `${res.constraint_violations} schedule constraint violation(s) must be resolved first.`,
      });
      return;
    }
    setHumanAdjustedResult(res);
    setHumanReviewState((prev) =>
      prev
        ? {
            ...prev,
            status: "accepted",
            actionLogs: [
              {
                id: `log-${Date.now()}`,
                timestamp: new Date().toLocaleTimeString(),
                user: "Controller",
                action: "APPROVE",
                reason: reason || "Controller approved sequence for runway execution",
              },
              ...prev.actionLogs,
            ],
          }
        : null,
    );
    toast.success("Human-adjusted sequence approved & saved", {
      description: `Total Delay: ${res.total_delay.toFixed(2)} min • Feasible: ${res.feasible ? "Yes" : "No"}`,
    });
  }, [humanReviewState, baselineResults, prioritizedAircraft]);

  const resetHumanReview = useCallback(() => {
    setHumanReviewState((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        currentSequence: [...prev.originalSequence],
        actionLogs: [
          {
            id: `log-${Date.now()}`,
            timestamp: new Date().toLocaleTimeString(),
            user: "Controller",
            action: "RESET",
            reason: `Reverted to original ${prev.baseMethod} algorithmic sequence`,
          },
          ...prev.actionLogs,
        ],
      };
    });
    toast.info("Reverted sequence to algorithmic proposal");
  }, []);

  const rejectHumanReview = useCallback((reason?: string) => {
    setHumanReviewState((prev) =>
      prev
        ? {
            ...prev,
            status: "rejected",
            actionLogs: [
              {
                id: `log-${Date.now()}`,
                timestamp: new Date().toLocaleTimeString(),
                user: "Controller",
                action: "REJECT",
                reason: reason || "Sequence rejected by supervisor",
              },
              ...prev.actionLogs,
            ],
          }
        : null,
    );
    toast.error("Sequence rejected by reviewer");
  }, []);

  // Module 7: Evaluation list
  const allEvaluationResults = useMemo<SequenceResult[]>(() => {
    const list: SequenceResult[] = [...baselineResults, ...optimizationResults];
    if (humanAdjustedResult) {
      list.push(humanAdjustedResult);
    }
    return list;
  }, [baselineResults, optimizationResults, humanAdjustedResult]);

  // Monte Carlo Realization stress test
  const runMonteCarlo = useCallback((numRuns = 20): MonteCarloEvaluationItem[] => {
    if (allEvaluationResults.length === 0 || !currentScenario) {
      toast.warning("No sequences available to evaluate");
      return [];
    }

    try {
      const rng = mulberry32(currentScenario.seed + 999);
      const items: MonteCarloEvaluationItem[] = allEvaluationResults.map((result) => {
        const delays: number[] = [];
        const makespans: number[] = [];
        let violationCount = 0;

        for (let run = 0; run < numRuns; run++) {
          // Perturb aircraft arrival times within uncertainty window
          const realizedMap: Record<string, Aircraft> = {};
          currentScenario.aircraft.forEach((ac) => {
            const nominal = getEtaNominal(ac);
            const lower = getEtaLower(ac);
            const upper = getEtaUpper(ac);
            const jitter = (rng() - 0.5) * (upper - lower);
            const perturbedEta = Math.max(lower, Math.min(upper + 2, nominal + jitter));
            realizedMap[ac.aircraft_id] = {
              ...ac,
              estimated_arrival_time: perturbedEta,
              arrival_time: perturbedEta,
            };
          });

          const m = validateAndComputeMetrics(result.sequence, realizedMap);
          delays.push(m.total_delay);
          makespans.push(m.makespan);
          if (m.violations > 0) violationCount++;
        }

        const meanDelay = delays.reduce((s, x) => s + x, 0) / delays.length;
        const variance = delays.reduce((s, x) => s + Math.pow(x - meanDelay, 2), 0) / delays.length;
        const stdDelay = Math.sqrt(variance);
        const worstDelay = Math.max(...delays);
        const meanMakespan = makespans.reduce((s, x) => s + x, 0) / makespans.length;

        return {
          method: result.method,
          mean_delay: Math.round(meanDelay * 100) / 100,
          std_delay: Math.round(stdDelay * 100) / 100,
          worst_delay: Math.round(worstDelay * 100) / 100,
          mean_makespan: Math.round(meanMakespan * 100) / 100,
          violation_rate: Math.round((violationCount / numRuns) * 100),
          realizations: delays.slice(0, 8),
        };
      });

      setMonteCarloResults(items);
      toast.success(`Monte Carlo experiment complete (${numRuns} realizations)`);
      return items;
    } catch (err) {
      toast.error("Monte Carlo experiment failed", { description: (err as Error).message });
      return [];
    }
  }, [allEvaluationResults, currentScenario]);

  const evaluationReady = optimizationResults.length === 2;

  const value = useMemo<ResearchPipelineContextType>(
    () => ({
      currentScenario,
      currentConfig,
      setCurrentConfig,
      generate,
      setScenario,
      fuzzyResults,
      fuzzyStatus,
      runFuzzyAll,
      topsisResults,
      topsisMatrices,
      topsisStatus,
      runTOPSIS,
      overrides,
      setOverrides,
      savedScenarios,
      persistScenario,
      removeSaved,
      refreshSaved,
      exportJSON,
      exportCSV,
      prioritizedAircraft,
      baselineResults,
      approvedBaseline,
      optimizationResults,
      evaluationReady,
      runBaselineComparison,
      runAllModels,
      approveBaseline,
      runOptimizers,
      gaOptions,
      setGaOptions,
      gaConvergenceHistory,
      quboDetails,
      humanReviewState,
      humanAdjustedResult,
      initHumanReview,
      moveFlightInReview,
      swapFlightsInReview,
      setHumanNotes,
      acceptHumanReview,
      resetHumanReview,
      rejectHumanReview,
      allEvaluationResults,
      monteCarloResults,
      runMonteCarlo,
      errorState,
      clearError,
    }),
    [
      currentScenario,
      currentConfig,
      setCurrentConfig,
      generate,
      setScenario,
      fuzzyResults,
      fuzzyStatus,
      runFuzzyAll,
      topsisResults,
      topsisMatrices,
      topsisStatus,
      runTOPSIS,
      overrides,
      savedScenarios,
      persistScenario,
      removeSaved,
      refreshSaved,
      exportJSON,
      exportCSV,
      prioritizedAircraft,
      baselineResults,
      approvedBaseline,
      optimizationResults,
      evaluationReady,
      runBaselineComparison,
      runAllModels,
      approveBaseline,
      runOptimizers,
      gaOptions,
      setGaOptions,
      gaConvergenceHistory,
      quboDetails,
      humanReviewState,
      humanAdjustedResult,
      initHumanReview,
      moveFlightInReview,
      swapFlightsInReview,
      setHumanNotes,
      acceptHumanReview,
      resetHumanReview,
      rejectHumanReview,
      allEvaluationResults,
      monteCarloResults,
      runMonteCarlo,
      errorState,
      clearError,
    ],
  );

  return (
    <ResearchPipelineContext.Provider value={value}>{children}</ResearchPipelineContext.Provider>
  );
}

export function useResearch(): ResearchPipelineContextType {
  const ctx = useContext(ResearchPipelineContext);
  if (!ctx) throw new Error("useResearch must be used within ResearchPipelineProvider");
  return ctx;
}

export function useCurrentAircraft(): Aircraft[] {
  const ctx = useResearch();
  return ctx.currentScenario?.aircraft ?? [];
}
