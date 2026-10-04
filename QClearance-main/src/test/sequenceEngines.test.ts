import { solveFcfs } from "@/algorithms/fcfs";
import { runGaOptimization } from "@/algorithms/geneticAlgorithm";
import { solveGreedy } from "@/algorithms/greedy";
import { QUBOSequencer } from "@/algorithms/qubo";
import { generateScenario } from "@/algorithms/scenarioGenerator";
import { computeScheduleStability, validateAndComputeMetrics } from "@/algorithms/sequenceMetrics";
import { enrichAircraftList } from "@/lib/aircraftModel";
import { describe, expect, it } from "vitest";

describe("sequencing engines", () => {
  const scenario = generateScenario({
    scenarioType: "S3",
    aircraftCount: 6,
    uncertaintyLevel: "MEDIUM",
    seed: 4242,
  });

  it("enrichAircraftList layers fuzzy and topsis scores onto the canonical aircraft shape", () => {
    const enriched = enrichAircraftList(
      scenario.aircraft,
      new Map([
        [scenario.aircraft[0].aircraft_id, { aircraft_id: scenario.aircraft[0].aircraft_id, memberships: {} as never, activated_rules: [], priority_score: 7.25, priority_label: "High", defuzzification_samples: [] }],
      ]),
      [
        {
          aircraft_id: scenario.aircraft[0].aircraft_id,
          criterionValues: {},
          normalizedValues: {},
          weightedValues: {},
          positiveDistance: 1,
          negativeDistance: 2,
          score: 0.81,
          rank: 1,
        },
      ],
    );

    expect(enriched[0].eta_nominal).toBeCloseTo(scenario.aircraft[0].arrival_estimate, 9);
    expect(enriched[0].fuzzy_score).toBeCloseTo(7.25, 9);
    expect(enriched[0].topsis_rank).toBe(1);
  });

  it("solveFcfs and solveGreedy return feasible unique sequences with delay metrics", () => {
    const fcfs = solveFcfs(scenario.aircraft);
    const greedy = solveGreedy(scenario.aircraft);

    expect(fcfs.sequence).toHaveLength(scenario.aircraft.length);
    expect(greedy.sequence).toHaveLength(scenario.aircraft.length);
    expect(new Set(fcfs.sequence).size).toBe(scenario.aircraft.length);
    expect(new Set(greedy.sequence).size).toBe(scenario.aircraft.length);
    expect(fcfs.feasible).toBe(true);
    expect(greedy.feasible).toBe(true);
    expect(Number.isFinite(fcfs.average_delay)).toBe(true);
    expect(Number.isFinite(fcfs.max_delay)).toBe(true);
    expect(fcfs.priority_satisfaction).toBeGreaterThanOrEqual(0);
    expect(fcfs.priority_satisfaction).toBeLessThanOrEqual(100);
  });

  it("computeScheduleStability evaluates displacement between sequences", () => {
    const seq = ["A1", "A2", "A3", "A4"];
    expect(computeScheduleStability(seq, seq)).toBe(0);
    expect(computeScheduleStability(["A2", "A1", "A3", "A4"], seq)).toBe(0.5);
  });

  it("runGaOptimization produces convergence history and tracks best fitness", () => {
    const ga = runGaOptimization(scenario.aircraft, { generations: 15, populationSize: 12, seed: 7 });

    expect(ga.sequence).toHaveLength(scenario.aircraft.length);
    expect(new Set(ga.sequence).size).toBe(scenario.aircraft.length);
    expect(ga.generations).toBe(15);
    expect(ga.convergenceHistory).toHaveLength(15);
    expect(ga.convergenceHistory[0].generation).toBe(1);
    expect(ga.convergenceHistory[14].generation).toBe(15);
    expect(ga.convergenceHistory[14].bestFitness).toBeLessThanOrEqual(ga.convergenceHistory[0].bestFitness);
    expect(Number.isFinite(ga.runtime_ms)).toBe(true);
  });

  it("QUBO solver returns energy, runtime, and solver name", () => {
    const qubo = new QUBOSequencer(scenario.aircraft).solveQubo();

    expect(qubo.sequence).toHaveLength(scenario.aircraft.length);
    expect(new Set(qubo.sequence).size).toBe(scenario.aircraft.length);
    expect(Number.isFinite(qubo.energy)).toBe(true);
    expect(qubo.solverUsed).toBe("Exact Exhaustive Search");
    expect(qubo.runtime_ms).toBeGreaterThanOrEqual(0);
  });

  it("QUBO annealing returns a deterministic full sequence above the exact-search threshold", () => {
    const largerScenario = generateScenario({
      scenarioType: "S3",
      aircraftCount: 12,
      uncertaintyLevel: "HIGH",
      seed: 8181,
    });
    const first = new QUBOSequencer(largerScenario.aircraft).solveQubo();
    const second = new QUBOSequencer(largerScenario.aircraft).solveQubo();

    expect(first.sequence).toHaveLength(12);
    expect(new Set(first.sequence).size).toBe(12);
    expect(Number.isFinite(first.energy)).toBe(true);
    expect(first.sequence).toEqual(second.sequence);
    expect(first.energy).toBe(second.energy);
    expect(first.solverUsed).toBe("Simulated Annealing");
  });
});
