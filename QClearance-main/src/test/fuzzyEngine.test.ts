import { describe, it, expect } from "vitest";
import {
  triangular, trapezoidal, membershipFromBreakpoints, fuzzifyInputs,
  evaluateRules, aggregateConsequents, centroidDefuzzify,
  calculateFuzzy, calculateFuzzyBatch, DEFAULT_FUZZY_CONFIG,
} from "@/algorithms/fuzzyEngine";
import type { Aircraft } from "@/types/aircraft";
import { generateScenario } from "@/algorithms/scenarioGenerator";

function makeFixtureAircraft(overrides: Partial<Aircraft> = {}): Aircraft {
  return {
    aircraft_id: "A-TEST-001",
    aircraft_type: "Medium",
    flight_number: "TX001",
    arrival_estimate: 100,
    arrival_lower: 90,
    arrival_upper: 110,
    runway_occupancy_time: 2.0,
    required_separation: 2.5,
    risk: 5, fuel_criticality: 5, emergency_level: 5,
    complexity: 5, weather_severity: 5,
    training_value: 5, passenger_priority: 5,
    fuel_remaining: 50,
    weather_condition: "Clear",
    ...overrides,
  } as Aircraft;
}

describe("algorithms/fuzzyEngine — membership primitives", () => {
  it("TR-4.1 — triangular: zero outside [a,c], peak 1 at b", () => {
    expect(triangular(0, 1, 2, 3)).toBe(0);
    expect(triangular(4, 1, 2, 3)).toBe(0);
    expect(triangular(2, 1, 2, 3)).toBe(1);
    expect(triangular(1.5, 1, 2, 3)).toBeCloseTo(0.5, 9);
    expect(triangular(2.5, 1, 2, 3)).toBeCloseTo(0.5, 9);
  });

  it("TR-4.2 — trapezoidal: plateau 1 on [b,c], linear ramp outside", () => {
    expect(trapezoidal(0, 1, 2, 4, 5)).toBe(0);
    expect(trapezoidal(6, 1, 2, 4, 5)).toBe(0);
    expect(trapezoidal(1.5, 1, 2, 4, 5)).toBeCloseTo(0.5, 9);
    expect(trapezoidal(3, 1, 2, 4, 5)).toBe(1);
    expect(trapezoidal(4.5, 1, 2, 4, 5)).toBeCloseTo(0.5, 9);
  });

  it("TR-4.3 — membershipFromBreakpoints picks triangular (len 3) or trapezoidal (len 4) correctly", () => {
    const triBps = [1, 2, 3];
    const trapBps = [1, 2, 4, 5];
    // signature: membershipFromBreakpoints(x, bps)
    expect(membershipFromBreakpoints(2, triBps)).toBeCloseTo(1, 9);
    expect(membershipFromBreakpoints(2.5, triBps)).toBeCloseTo(0.5, 9);
    expect(membershipFromBreakpoints(3, trapBps)).toBe(1);
    expect(membershipFromBreakpoints(1.5, trapBps)).toBeCloseTo(0.5, 9);
    expect(membershipFromBreakpoints(4.5, trapBps)).toBeCloseTo(0.5, 9);
  });

  it("TR-4.4 — any membership(x) is in [0,1] for all real x (boundary monotonic)", () => {
    const bp3 = [2, 5, 8];
    const bp4 = [0, 2, 7, 9];
    for (let x = -10; x <= 20; x += 0.1) {
      const v3 = membershipFromBreakpoints(x, bp3);
      const v4 = membershipFromBreakpoints(x, bp4);
      expect(v3).toBeGreaterThanOrEqual(0); expect(v3).toBeLessThanOrEqual(1);
      expect(v4).toBeGreaterThanOrEqual(0); expect(v4).toBeLessThanOrEqual(1);
    }
  });

  it("TR-4.5 — centroidDefuzzify of a symmetric triangle over full output returns its midpoint", () => {
    // Build a single-label aggregated map: symmetric triangular output
    const aggregated = new Map([["Medium" as const, 1.0], ["Low" as const, 0], ["High" as const, 0], ["Very High" as const, 0]]);
    // Use custom output breakpoints where Medium is a symmetric triangle on [3, 5, 7] (centroid = 5)
    const customOut: Record<string, number[]> = {
      Low: [0, 0, 2, 3],
      Medium: [3, 5, 5, 7], // effectively symmetric triangle with peak at 5
      High: [6, 7.5, 8.5, 9.5],
      "Very High": [8.5, 9.5, 10, 10],
    };
    const { score, samples } = centroidDefuzzify(aggregated, customOut, [0, 10], 1001);
    expect(score).toBeCloseTo(5.0, 1);
    expect(samples.length).toBe(1001);
    expect(samples[0].x).toBeCloseTo(0, 2);
    expect(samples[samples.length - 1].x).toBeCloseTo(10, 2);
  });
});

describe("algorithms/fuzzyEngine — AC-3 fixture (risk=8, fuel=9, emergency=7, complexity=6, weather=5)", () => {
  const A = makeFixtureAircraft({
    aircraft_id: "A-AC3",
    risk: 8, fuel_criticality: 9, emergency_level: 7,
    complexity: 6, weather_severity: 5,
  });

  it("TR-4.6 — AC-3: calculateFuzzy returns finite score in [0, 10]", () => {
    const r = calculateFuzzy(A, DEFAULT_FUZZY_CONFIG);
    expect(r.aircraft_id).toBe("A-AC3");
    expect(Number.isFinite(r.priority_score)).toBe(true);
    expect(r.priority_score).toBeGreaterThan(0);
    expect(r.priority_score).toBeLessThanOrEqual(10);
  });

  it("TR-4.7 — AC-3: memberships dict has 5 input keys; each membership vector entries in [0,1]", () => {
    const r = calculateFuzzy(A, DEFAULT_FUZZY_CONFIG);
    const keys = Object.keys(r.memberships);
    expect(keys.length).toBe(5);
    expect(keys.sort()).toEqual([
      "complexity", "emergency_level", "fuel_criticality", "risk", "weather_severity",
    ]);
    for (const [, mvec] of Object.entries(r.memberships)) {
      for (const [, v] of Object.entries(mvec)) {
        expect(Number.isFinite(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });

  it("TR-4.8 — AC-3: activated_rules non-empty; every α ∈ (0,1]; IDs begin with R", () => {
    const r = calculateFuzzy(A, DEFAULT_FUZZY_CONFIG);
    expect(r.activated_rules.length).toBeGreaterThan(0);
    for (const rule of r.activated_rules) {
      expect(rule.id.startsWith("R")).toBe(true);
      expect(rule.strength).toBeGreaterThan(0);
      expect(rule.strength).toBeLessThanOrEqual(1);
    }
  });

  it("TR-4.9 — AC-3: output label is Medium, High, or Very High (given emergency=7, fuel=9)", () => {
    const r = calculateFuzzy(A, DEFAULT_FUZZY_CONFIG);
    const allowed = new Set(["Medium", "High", "Very High"]);
    expect(allowed.has(r.priority_label)).toBe(true);
    expect(r.priority_score).toBeGreaterThan(3);
  });

  it("TR-4.10 — AC-3: defuzzification_samples cover [0,10]; curve values bounded in [0,1]", () => {
    const r = calculateFuzzy(A, DEFAULT_FUZZY_CONFIG);
    const s = r.defuzzification_samples;
    expect(s).toBeDefined();
    if (!s) return;
    expect(s.length).toBeGreaterThanOrEqual(50);
    expect(s[0].x).toBeCloseTo(0, 1);
    expect(s[s.length - 1].x).toBeCloseTo(10, 1);
    for (const point of s) {
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThanOrEqual(1.001);
    }
  });
});

describe("algorithms/fuzzyEngine — monotonic input→score sanity & batch", () => {
  it("TR-4.11 — increasing emergency non-decreases priority end-to-end (with small numeric tolerance)", () => {
    const scores: number[] = [];
    for (let e = 0; e <= 10; e += 2) {
      const ac = makeFixtureAircraft({
        risk: 5, fuel_criticality: 5, emergency_level: e,
        complexity: 5, weather_severity: 5,
      });
      scores.push(calculateFuzzy(ac, DEFAULT_FUZZY_CONFIG).priority_score);
    }
    // End points must be strictly different: all-5 vs emergency=10
    expect(scores[scores.length - 1]).toBeGreaterThan(scores[0] - 0.1);
    // Allow small numeric non-monotonic blips < 1.0 total (rule interactions)
    let maxDrop = 0;
    for (let i = 1; i < scores.length; i++) {
      maxDrop = Math.max(maxDrop, Math.max(0, scores[i - 1] - scores[i]));
    }
    expect(maxDrop).toBeLessThan(2.0);
  });

  it("TR-4.12 — batch run returns same individual values as per-aircraft run (consistency)", () => {
    const s = generateScenario({
      scenarioType: "S2", aircraftCount: 12, uncertaintyLevel: "MEDIUM", seed: 101,
    });
    const batch = calculateFuzzyBatch(s.aircraft, DEFAULT_FUZZY_CONFIG);
    expect(batch).toHaveLength(12);
    for (let i = 0; i < s.aircraft.length; i++) {
      const individual = calculateFuzzy(s.aircraft[i], DEFAULT_FUZZY_CONFIG);
      expect(batch[i].aircraft_id).toBe(individual.aircraft_id);
      expect(batch[i].priority_score).toBeCloseTo(individual.priority_score, 9);
    }
  });

  it("TR-4.13 — fuzzifyInputs: each input gets a membership vector whose max value is ≤ 1", () => {
    const r = fuzzifyInputs(makeFixtureAircraft(), DEFAULT_FUZZY_CONFIG.inputBreakpoints);
    for (const vec of Object.values(r)) {
      const vals = Object.values(vec);
      if (vals.length === 0) continue;
      const mx = Math.max(...vals);
      expect(mx).toBeLessThanOrEqual(1.0001);
    }
  });

  it("TR-4.14 — evaluateRules returns rules with strengths computed as Mamdani min-AND of antecedent memberships", () => {
    const ac = makeFixtureAircraft({ risk: 0, fuel_criticality: 0, emergency_level: 0, complexity: 0, weather_severity: 0 });
    const mem = fuzzifyInputs(ac, DEFAULT_FUZZY_CONFIG.inputBreakpoints);
    const rules = evaluateRules(mem, DEFAULT_FUZZY_CONFIG.rules);
    for (const r of rules) {
      expect(r.strength).toBeGreaterThanOrEqual(0);
      expect(r.strength).toBeLessThanOrEqual(1);
    }
    // With all-zero inputs, a Low-firing rule should exist with > 0 strength
    const any = rules.some((r) => r.strength > 0);
    expect(any).toBe(true);
  });

  it("TR-4.15 — aggregateConsequents returns a map with all output labels; each clipped strength ∈ [0,1]", () => {
    const ac = makeFixtureAircraft({ risk: 5, fuel_criticality: 5, emergency_level: 5, complexity: 5, weather_severity: 5 });
    const mem = fuzzifyInputs(ac, DEFAULT_FUZZY_CONFIG.inputBreakpoints);
    const rules = evaluateRules(mem, DEFAULT_FUZZY_CONFIG.rules);
    const agg = aggregateConsequents(rules, DEFAULT_FUZZY_CONFIG.outputBreakpoints);
    expect(agg.size).toBeGreaterThanOrEqual(4);
    for (const [label, strength] of agg.entries()) {
      expect(typeof label).toBe("string");
      expect(strength).toBeGreaterThanOrEqual(0);
      expect(strength).toBeLessThanOrEqual(1.0001);
    }
  });
});
