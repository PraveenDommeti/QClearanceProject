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

  it("uses TOPSIS rank as the primary feasible sequence objective", () => {
    const rankedAircraft = enrichAircraftList(
      scenario.aircraft.slice(0, 4).map((aircraft) => ({
        ...aircraft,
        eta_nominal: 10,
        arrival_estimate: 10,
        eta_lower: 0,
        arrival_lower: 0,
        eta_upper: 100,
        arrival_upper: 100,
      })),
      new Map(),
      scenario.aircraft.slice(0, 4).map((aircraft, index) => ({
        aircraft_id: aircraft.aircraft_id,
        criterionValues: {},
        normalizedValues: {},
        weightedValues: {},
        positiveDistance: 1,
        negativeDistance: 2,
        score: [0.21, 0.33, 0.71, 0.62][index],
        rank: [4, 3, 1, 2][index],
      })),
    );
    const expected = [...rankedAircraft]
      .sort((a, b) => (a.topsis_rank ?? Infinity) - (b.topsis_rank ?? Infinity))
      .map((aircraft) => aircraft.aircraft_id);
    const ga = runGaOptimization(rankedAircraft, { generations: 8, populationSize: 8, seed: 9 });
    const qubo = new QUBOSequencer(rankedAircraft).solveQubo();

    expect(ga.sequence).toEqual(expected);
    expect(qubo.sequence).toEqual(expected);
    expect(ga.priority_satisfaction).toBe(100);
    expect(qubo.feasible).toBe(true);
  });

  it("applies minimum runway headway once rather than adding occupancy twice", () => {
    const pair = scenario.aircraft.slice(0, 2).map((aircraft) => ({
      ...aircraft,
      eta_nominal: 10,
      arrival_estimate: 10,
      eta_lower: 0,
      arrival_lower: 0,
      eta_upper: 100,
      arrival_upper: 100,
    }));
    const metrics = validateAndComputeMetrics(pair.map((aircraft) => aircraft.aircraft_id),
      Object.fromEntries(pair.map((aircraft) => [aircraft.aircraft_id, aircraft])));
    const minimumHeadway = Math.max(pair[0].runway_occupancy_time, pair[1].required_separation);

    expect(metrics.rows[1].scheduled_time - metrics.rows[0].scheduled_time).toBeGreaterThanOrEqual(minimumHeadway - 1e-9);
    expect(metrics.rows[1].delay).toBeCloseTo(minimumHeadway, 2);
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
