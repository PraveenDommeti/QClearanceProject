import { runwayApi } from "@/services/runwayApi";
import type { ExperimentRecord } from "@/types/runway";
import React, { createContext, useCallback, useContext, useState } from "react";
import { toast } from "sonner";

interface RunwayResultsContextType {
  scenarioId: string;
  setScenarioId: (id: string) => void;
  aircraftCount: number;
  setAircraftCount: (count: number) => void;
  seed: number;
  setSeed: (seed: number) => void;
  experiment: ExperimentRecord | null;
  loading: boolean;
  error: string | null;
  runComparison: (opts?: { scenarioId?: string; aircraftCount?: number; seed?: number }) => Promise<ExperimentRecord | null>;
}

const RunwayResultsContext = createContext<RunwayResultsContextType | undefined>(undefined);

export function RunwayResultsProvider({ children }: { children: React.ReactNode }) {
  const [scenarioId, setScenarioId] = useState<string>("S3");
  const [aircraftCount, setAircraftCount] = useState<number>(10);
  const [seed, setSeed] = useState<number>(42);
  const [experiment, setExperiment] = useState<ExperimentRecord | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const runComparison = useCallback(
    async (opts?: { scenarioId?: string; aircraftCount?: number; seed?: number }) => {
      const targetScenario = opts?.scenarioId ?? scenarioId;
      const targetCount = opts?.aircraftCount ?? aircraftCount;
      const targetSeed = opts?.seed ?? seed;

      setLoading(true);
      setError(null);
      try {
        const gen = await runwayApi.generateTraffic({
          operating_scenario_id: targetScenario,
          aircraft_count: targetCount,
          random_seed: targetSeed,
        });
        const ti = gen.traffic_instance;
        const record = await runwayApi.compareSequencing({
          traffic_instance_id: ti.traffic_instance_id,
          operating_scenario_id: ti.operating_scenario_id,
          random_seed: ti.random_seed,
          runway: ti.runway_config,
          aircraft: ti.aircraft,
          algorithms: {
            fcfs: true,
            greedy: true,
            greedy_strategy: "priority_first",
            ga: true,
            qubo: true,
          },
          persist: true,
        });
        setScenarioId(targetScenario);
        setAircraftCount(targetCount);
        setSeed(targetSeed);
        setExperiment(record);
        return record;
      } catch (err) {
        const msg = (err as Error).message || "Failed to run sequencing comparison";
        setError(msg);
        toast.error("Sequencing comparison failed", { description: msg });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [scenarioId, aircraftCount, seed],
  );

  return (
    <RunwayResultsContext.Provider
      value={{
        scenarioId,
        setScenarioId,
        aircraftCount,
        setAircraftCount,
        seed,
        setSeed,
        experiment,
        loading,
        error,
        runComparison,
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
