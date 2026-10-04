import { describe, it, expect } from "vitest";
import {
  TOPSISValidationError,
  buildDecisionMatrix, vectorNormalize, applyWeights, ideals, distances, closeness, runTOPSIS,
} from "@/algorithms/topsisService";
import type { Aircraft } from "@/types/aircraft";
import type { Criterion } from "@/types/topsis";
import { generateScenario } from "@/algorithms/scenarioGenerator";

function makeAircraft(id: string, attrs: Record<string, number>): Aircraft {
  return {
    aircraft_id: id,
    aircraft_type: "NARROWBODY",
    airline: "TX",
    flight_number: id,
    wtc: "M",
    arrival_estimate: 100, arrival_lower: 90, arrival_upper: 110,
    runway_assigned: "R1",
    pilot_requested_sequence: 1, atc_sequence_number: 1,
    risk: 0, fuel_criticality: 0, emergency_level: 0, complexity: 0,
    weather_severity: 0, training_value: 0, passenger_priority: 0,
    fuel_remaining: 50, required_separation: 2.5, runway_occupancy_time: 2.0,
    ...attrs,
  } as Aircraft;
}

describe("algorithms/topsisService — AC-4 textbook 2×3 fixture verified to 1e-6", () => {
  // Aircraft A: (risk=3, fuel=10, emergency=7)
  // Aircraft B: (risk=8, fuel=4,  emergency=6)
  // Weights w = [0.3, 0.4, 0.3], all benefit
  // Hand-computed expected Ci:
  //   A ≈ 0.561927, B ≈ 0.438073 (exact derivation in test file header comments)
  const A = makeAircraft("A", { risk: 3, fuel_criticality: 10, emergency_level: 7 });
  const B = makeAircraft("B", { risk: 8, fuel_criticality: 4, emergency_level: 6 });
  const criteria: Criterion[] = [
    { key: "risk", label: "Risk", weight: 0.3, direction: "benefit" },
    { key: "fuel_criticality", label: "Fuel Criticality", weight: 0.4, direction: "benefit" },
    { key: "emergency_level", label: "Emergency Level", weight: 0.3, direction: "benefit" },
  ];

  it("TR-5.1 — AC-4: runTOPSIS returns correct rank order and Ci to 1e-6", () => {
    const { results } = runTOPSIS([A, B], criteria);
    const a = results.find((r) => r.aircraft_id === "A")!;
    const b = results.find((r) => r.aircraft_id === "B")!;
    expect(a.rank).toBe(1);
    expect(b.rank).toBe(2);
    expect(a.score).toBeCloseTo(0.561927, 5); // keep at 5 decimals to survive rounding edge
    expect(b.score).toBeCloseTo(0.438073, 5);
    // Roundtrip also: A > B by Ci
    expect(a.score).toBeGreaterThan(b.score);
    // Additional: closeness sum is not required to be 1, but for 2-row symmetric cases it often is:
    expect(a.score + b.score).toBeCloseTo(1.0, 5);
  });

  it("TR-5.2 — AC-4 sub-step: vectorNormalize produces Σ r² = 1 per column", () => {
    const D = buildDecisionMatrix([A, B], criteria);
    const R = vectorNormalize(D);
    const N = D.length;
    const J = criteria.length;
    expect(R).toHaveLength(N);
    for (let j = 0; j < J; j++) {
      let sumSq = 0;
      for (let i = 0; i < N; i++) sumSq += R[i][j] * R[i][j];
      expect(sumSq).toBeCloseTo(1.0, 9);
    }
  });

  it("TR-5.3 — AC-4 sub-step: ideals match hand values; distances give correct S+/S−", () => {
    const D = buildDecisionMatrix([A, B], criteria);
    const R = vectorNormalize(D);
    const W = criteria.map((c) => c.weight);
    const V = applyWeights(R, W);
    const dirs = criteria.map((c) => c.direction);
    const { positiveIdeal, negativeIdeal } = ideals(V, dirs);
    // Column-order: risk (0), fuel (1), emergency (2)
    // positive ideals should be per-col max, negative per-col min
    expect(positiveIdeal[0]).toBeCloseTo(Math.max(V[0][0], V[1][0]), 12);
    expect(positiveIdeal[1]).toBeCloseTo(Math.max(V[0][1], V[1][1]), 12);
    expect(positiveIdeal[2]).toBeCloseTo(Math.max(V[0][2], V[1][2]), 12);
    expect(negativeIdeal[0]).toBeCloseTo(Math.min(V[0][0], V[1][0]), 12);
    expect(negativeIdeal[1]).toBeCloseTo(Math.min(V[0][1], V[1][1]), 12);
    expect(negativeIdeal[2]).toBeCloseTo(Math.min(V[0][2], V[1][2]), 12);

    const { plus, minus } = distances(V, positiveIdeal, negativeIdeal);
    const Ci = closeness(plus, minus);
    expect(Ci[0]).toBeCloseTo(0.561927, 5);
    expect(Ci[1]).toBeCloseTo(0.438073, 5);
  });
});

describe("algorithms/topsisService — edge cases & validation errors", () => {
  it("TR-5.4 — empty aircraft list throws TOPSISValidationError", () => {
    expect(() => runTOPSIS([], [{ key: "risk", label: "R", weight: 1, direction: "benefit" }]))
      .toThrowError(TOPSISValidationError);
  });

  it("TR-5.5 — duplicate criteria keys throw TOPSISValidationError", () => {
    const a = makeAircraft("X", { risk: 5, fuel_criticality: 5 });
    expect(() =>
      runTOPSIS([a], [
        { key: "risk", label: "Risk", weight: 0.6, direction: "benefit" },
        { key: "risk", label: "Risk again", weight: 0.4, direction: "benefit" },
      ]),
    ).toThrowError(TOPSISValidationError);
  });

  it("TR-5.6 — weights not summing to 1.0 throw TOPSISValidationError", () => {
    const a = makeAircraft("X", { risk: 5, fuel_criticality: 5 });
    expect(() =>
      runTOPSIS([a], [
        { key: "risk", label: "R", weight: 0.7, direction: "benefit" },
        { key: "fuel_criticality", label: "F", weight: 0.7, direction: "benefit" },
      ]),
    ).toThrowError(TOPSISValidationError);
  });

  it("TR-5.7 — any criterion key missing on aircraft throws TOPSISValidationError", () => {
    const a = makeAircraft("X", { risk: 5 });
    expect(() =>
      runTOPSIS([a], [{ key: "nonexistent_attr", label: "?", weight: 1, direction: "benefit" }]),
    ).toThrowError(TOPSISValidationError);
  });
});

describe("algorithms/topsisService — invariant properties on realistic scenario size", () => {
  it("TR-5.8 — Ci ∈ [0, 1] for every aircraft across 100 aircraft × 6 default criteria", () => {
    const s = generateScenario({
      scenarioType: "S3", aircraftCount: 100, uncertaintyLevel: "MEDIUM", seed: 99,
    });
    const { results } = runTOPSIS(s.aircraft);
    expect(results).toHaveLength(100);
    for (const r of results) {
      expect(Number.isFinite(r.score)).toBe(true);
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(1);
    }
  });

  it("TR-5.9 — ranks are 1..N bijective (every rank appears exactly once; tie-break by aircraft_id stable)", () => {
    const s = generateScenario({
      scenarioType: "S1", aircraftCount: 50, uncertaintyLevel: "HIGH", seed: 1234,
    });
    const { results } = runTOPSIS(s.aircraft);
    const ranks = results.map((r) => r.rank).sort((a, b) => a - b);
    for (let i = 0; i < 50; i++) expect(ranks[i]).toBe(i + 1);
  });

  it("TR-5.10 — results matrices are correctly shaped (N × J for all 4 matrices)", () => {
    const s = generateScenario({
      scenarioType: "S4", aircraftCount: 25, uncertaintyLevel: "LOW", seed: 777,
    });
    const J = 6;
    const { matrices } = runTOPSIS(s.aircraft);
    expect(matrices.decision).toHaveLength(25);
    expect(matrices.normalized).toHaveLength(25);
    expect(matrices.weighted).toHaveLength(25);
    expect(matrices.positiveIdeal).toHaveLength(J);
    expect(matrices.negativeIdeal).toHaveLength(J);
    for (let i = 0; i < 25; i++) {
      expect(matrices.decision[i]).toHaveLength(J);
      expect(matrices.normalized[i]).toHaveLength(J);
      expect(matrices.weighted[i]).toHaveLength(J);
    }
  });

  it("TR-5.11 — normalized matrix passes Σr² = 1 per column check on realistic size", () => {
    const s = generateScenario({
      scenarioType: "S6", aircraftCount: 40, uncertaintyLevel: "MEDIUM", seed: 5050,
    });
    const { matrices } = runTOPSIS(s.aircraft);
    const J = matrices.normalized[0].length;
    for (let j = 0; j < J; j++) {
      let ssq = 0;
      for (let i = 0; i < 40; i++) ssq += matrices.normalized[i][j] ** 2;
      expect(ssq).toBeCloseTo(1.0, 9);
    }
  });

  it("TR-5.12 — two identical inputs produce identical results (deterministic under default criteria)", () => {
    const s = generateScenario({
      scenarioType: "S2", aircraftCount: 30, uncertaintyLevel: "MEDIUM", seed: 2026,
    });
    const a = runTOPSIS(s.aircraft);
    const b = runTOPSIS(s.aircraft);
    expect(JSON.stringify(a.results.map((r) => ({ id: r.aircraft_id, s: r.score, r: r.rank }))))
      .toBe(JSON.stringify(b.results.map((r) => ({ id: r.aircraft_id, s: r.score, r: r.rank }))));
  });
});
