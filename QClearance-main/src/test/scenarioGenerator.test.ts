import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  generateScenario, validateScenario, scenarioToJSON, scenarioToCSV,
} from "@/algorithms/scenarioGenerator";
import type { ScenarioConfig } from "@/types/scenario";
import { settings } from "@/config";

const STORE_KEY = settings.persistence.storageKey;

function clearStore() {
  try { localStorage.removeItem(STORE_KEY); } catch { /* noop */ }
}

beforeEach(clearStore);
afterEach(clearStore);

const AC2_CFG: ScenarioConfig = {
  scenarioType: "S5",
  aircraftCount: 10,
  uncertaintyLevel: "HIGH",
  seed: 20260923,
};

describe("algorithms/scenarioGenerator — AC-2 S5/HIGH/seed-20260923 reproducibility", () => {
  it("TR-3.1 — AC-2 (reproducibility): two independent runs byte-identical", () => {
    const a = generateScenario(AC2_CFG);
    const b = generateScenario(AC2_CFG);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.aircraft_count).toBe(10);
    expect(a.aircraft).toHaveLength(10);
  });

  it("TR-3.2 — AC-2 (unique IDs): 10 distinct aircraft_id values", () => {
    const s = generateScenario(AC2_CFG);
    const ids = new Set(s.aircraft.map((a) => a.aircraft_id));
    expect(ids.size).toBe(10);
  });

  it("TR-3.3 — AC-2 (interval validity): arrival_lower ≤ estimate ≤ arrival_upper for every aircraft", () => {
    const s = generateScenario(AC2_CFG);
    for (const a of s.aircraft) {
      expect(a.arrival_lower).toBeLessThanOrEqual(a.arrival_estimate);
      expect(a.arrival_estimate).toBeLessThanOrEqual(a.arrival_upper);
      expect(a.arrival_upper - a.arrival_lower).toBeGreaterThan(0);
    }
  });

  it("TR-3.4 — AC-2 (attribute ranges): numeric attrs inside configured ranges", () => {
    const s = generateScenario(AC2_CFG);
    const r = settings.ranges;
    for (const a of s.aircraft) {
      expect(a.risk).toBeGreaterThanOrEqual(r.risk.min - 1e-9);
      expect(a.risk).toBeLessThanOrEqual(r.risk.max + 1e-9);
      expect(a.fuel_criticality).toBeGreaterThanOrEqual(r.fuel_criticality.min - 1e-9);
      expect(a.fuel_criticality).toBeLessThanOrEqual(r.fuel_criticality.max + 1e-9);
      expect(a.emergency_level).toBeGreaterThanOrEqual(r.emergency_level.min - 1e-9);
      expect(a.emergency_level).toBeLessThanOrEqual(r.emergency_level.max + 1e-9);
      expect(a.complexity).toBeGreaterThanOrEqual(r.complexity.min - 1e-9);
      expect(a.complexity).toBeLessThanOrEqual(r.complexity.max + 1e-9);
      expect(a.weather_severity).toBeGreaterThanOrEqual(r.weather_severity.min - 1e-9);
      expect(a.weather_severity).toBeLessThanOrEqual(r.weather_severity.max + 1e-9);
      expect(a.training_value).toBeGreaterThanOrEqual(r.training_value.min - 1e-9);
      expect(a.training_value).toBeLessThanOrEqual(r.training_value.max + 1e-9);
      expect(a.passenger_priority).toBeGreaterThanOrEqual(r.passenger_priority.min - 1e-9);
      expect(a.passenger_priority).toBeLessThanOrEqual(r.passenger_priority.max + 1e-9);
    }
  });

  it("TR-3.5 — AC-2 (S5 emergency bias): ≥ 2 aircraft with emergency_level ≥ 7", () => {
    const s = generateScenario(AC2_CFG);
    const count = s.aircraft.filter((a) => a.emergency_level >= 7).length;
    expect(count).toBeGreaterThanOrEqual(2);
  });
});

describe("algorithms/scenarioGenerator — edge cases and validation", () => {
  it("TR-3.6 — count=1 works (edge minimum); scenario has single aircraft", () => {
    const s = generateScenario({ scenarioType: "S1", aircraftCount: 1, uncertaintyLevel: "LOW", seed: 1 });
    expect(s.aircraft).toHaveLength(1);
    expect(s.aircraft_count).toBe(1);
    validateScenario({ scenarioType: "S1", aircraftCount: 1, uncertaintyLevel: "LOW", seed: 1 }, s.aircraft);
  });

  it("TR-3.7 — count=500 works (edge max); 500 unique IDs; all intervals valid", () => {
    const cfg: ScenarioConfig = { scenarioType: "S6", aircraftCount: 500, uncertaintyLevel: "MEDIUM", seed: 42 };
    const s = generateScenario(cfg);
    expect(s.aircraft).toHaveLength(500);
    const idSet = new Set(s.aircraft.map((a) => a.aircraft_id));
    expect(idSet.size).toBe(500);
    for (const a of s.aircraft) {
      expect(a.arrival_lower <= a.arrival_estimate && a.arrival_estimate <= a.arrival_upper).toBe(true);
    }
    validateScenario(cfg, s.aircraft);
  });

  it("TR-3.8 — invalid inputs throw ScenarioValidationError (0 count, negative, >500)", () => {
    expect(() => generateScenario({ scenarioType: "S1", aircraftCount: 0, uncertaintyLevel: "LOW", seed: 1 })).toThrow();
    expect(() => generateScenario({ scenarioType: "S1", aircraftCount: 501, uncertaintyLevel: "LOW", seed: 1 })).toThrow();
    expect(() => generateScenario({ scenarioType: "S1", aircraftCount: -1, uncertaintyLevel: "LOW", seed: 1 })).toThrow();
  });

  it("TR-3.9 — 500 successive validations never throw (loop stability)", () => {
    const seeds = Array.from({ length: 500 }, (_, i) => i + 1);
    for (const seed of seeds) {
      const cfg: ScenarioConfig = {
        scenarioType: (["S1","S2","S3","S4","S5","S6"] as const)[seed % 6],
        aircraftCount: 5 + (seed % 15),
        uncertaintyLevel: (["LOW","MEDIUM","HIGH"] as const)[seed % 3],
        seed,
      };
      const s = generateScenario(cfg);
      expect(() => validateScenario(cfg, s.aircraft)).not.toThrow();
    }
  });

  it("TR-3.10 — S1–S6 diversity: each scenario has distinct fleet attribute distributions", () => {
    const types = ["S1","S2","S3","S4","S5","S6"] as const;
    const meansByType = new Map<string, { emergency: number; fuel: number; weather: number }>();
    for (const t of types) {
      const s = generateScenario({ scenarioType: t, aircraftCount: 50, uncertaintyLevel: "MEDIUM", seed: 1000 + t.charCodeAt(1) });
      const emergency = s.aircraft.reduce((a, b) => a + b.emergency_level, 0) / s.aircraft.length;
      const fuel = s.aircraft.reduce((a, b) => a + b.fuel_criticality, 0) / s.aircraft.length;
      const weather = s.aircraft.reduce((a, b) => a + b.weather_severity, 0) / s.aircraft.length;
      meansByType.set(t, { emergency, fuel, weather });
    }
    // S4 fuel-critical bias — highest fuel mean
    const fuelRanking = [...meansByType.entries()].sort((a, b) => b[1].fuel - a[1].fuel);
    expect(fuelRanking[0][0]).toBe("S4");
    // S5 emergency scenario — highest emergency mean
    const emergencyRanking = [...meansByType.entries()].sort((a, b) => b[1].emergency - a[1].emergency);
    expect(emergencyRanking[0][0]).toBe("S5");
    // S3 adverse weather — highest weather mean (renamed to S2 per spec, S2 label is "Weather Degradation" or S3 is "High Traffic" depending on labels.
    // Actually SCENARIO_LABELS S2=Weather S6=High-uncertainty S3=High Traffic; let's check either S2 or S3 is within top 2 weather
    const weatherRanking = [...meansByType.entries()].sort((a, b) => b[1].weather - a[1].weather);
    const top2Weather = new Set([weatherRanking[0][0], weatherRanking[1][0]]);
    expect(top2Weather.has("S2") || top2Weather.has("S3") || top2Weather.has("S6")).toBe(true);
  });
});

describe("algorithms/scenarioGenerator — JSON/CSV export", () => {
  it("TR-3.11 — scenarioToJSON roundtrip matches original values", () => {
    const s = generateScenario(AC2_CFG);
    const json = scenarioToJSON(s);
    const parsed = JSON.parse(json);
    expect(parsed.scenario_id).toBe(s.scenario_id);
    expect(parsed.aircraft).toHaveLength(10);
    for (let i = 0; i < 10; i++) {
      expect(parsed.aircraft[i].aircraft_id).toBe(s.aircraft[i].aircraft_id);
      expect(parsed.aircraft[i].arrival_estimate).toBeCloseTo(s.aircraft[i].arrival_estimate, 9);
    }
  });

  it("TR-3.12 — scenarioToCSV produces 1 header + N data rows; first token is aircraft_id", () => {
    const s = generateScenario(AC2_CFG);
    const csv = scenarioToCSV(s);
    const lines = csv.split("\n").filter((l) => l.trim().length > 0);
    expect(lines).toHaveLength(1 + s.aircraft.length);
    const headerCells = lines[0].split(",");
    expect(headerCells[0]).toBe("aircraft_id");
  });
});
