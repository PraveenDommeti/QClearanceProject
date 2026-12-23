import { settings } from "@/config";
import { clamp, mulberry32, pick, pickGaussian, randInt, randRange } from "@/lib/prng";
import type {
    Aircraft,
    AircraftType,
    Runway,
    Scenario,
    ScenarioConfig,
    ScenarioType,
    UncertaintyLevel,
    WeatherCondition,
} from "@/types/aircraft";
import { DECLARED_EMERGENCY_LEVEL, MAX_SCENARIO_AIRCRAFT } from "@/types/aircraft";
import { SCENARIO_LABELS } from "@/types/scenario";

export class ScenarioValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScenarioValidationError";
  }
}

interface ScenarioBias {
  weatherBias: number;
  trafficBias: number;
  fuelBias: number;
  emergencyBias: number;
  riskBias: number;
  complexityBias: number;
  etaSpacingBias: number;
}

const SCENARIO_BIASES: Record<ScenarioType, ScenarioBias> = {
  S1: { weatherBias: 0.5, trafficBias: 0.5, fuelBias: 0.4, emergencyBias: 0.3, riskBias: 0.35, complexityBias: 0.4, etaSpacingBias: 1.0 },
  S2: { weatherBias: 1.8, trafficBias: 0.7, fuelBias: 0.5, emergencyBias: 0.5, riskBias: 0.65, complexityBias: 0.55, etaSpacingBias: 0.95 },
  S3: { weatherBias: 0.6, trafficBias: 1.6, fuelBias: 0.55, emergencyBias: 0.45, riskBias: 0.55, complexityBias: 0.6, etaSpacingBias: 0.55 },
  S4: { weatherBias: 0.7, trafficBias: 0.8, fuelBias: 2.1, emergencyBias: 0.55, riskBias: 0.7, complexityBias: 0.55, etaSpacingBias: 0.9 },
  S5: { weatherBias: 1.2, trafficBias: 1.2, fuelBias: 1.2, emergencyBias: 1.5, riskBias: 1.3, complexityBias: 1.15, etaSpacingBias: 0.8 },
  S6: { weatherBias: 1.3, trafficBias: 1.0, fuelBias: 1.0, emergencyBias: 1.0, riskBias: 1.0, complexityBias: 1.0, etaSpacingBias: 0.9 },
};

const AIRCRAFT_TYPES: AircraftType[] = ["Light", "Medium", "Heavy", "Super"];
const WEATHER_CONDS: WeatherCondition[] = ["Clear", "Cloudy", "Moderate", "Severe", "Extreme"];
const AIRLINES = ["SIM", "SKY", "AIR", "JET", "WING", "CLOUD", "STAR"];

function pickSeverityFromWeather(weather: WeatherCondition, wBias: number, rng: () => number): number {
  const baseMap: Record<WeatherCondition, number> = {
    Clear: 1, Cloudy: 2.5, Moderate: 5, Severe: 7.5, Extreme: 9.2,
  };
  return clamp(baseMap[weather] * wBias + pickGaussian(rng, 0, 0.6), 0, 10);
}

function makeAircraft(
  idx: number,
  rng: () => number,
  bias: ScenarioBias,
  etaStart: number,
  etaSpacing: number,
  etaDelta: number,
  paramDelta: number,
): Aircraft {
  const id = `A${String(idx + 1).padStart(2, "0")}`;
  const aType = pick(rng, AIRCRAFT_TYPES);
  const typeWeights: Record<AircraftType, { occ: number; sep: number; rot: number }> = {
    Light: { occ: 1.8, sep: 1.7, rot: 2.0 },
    Medium: { occ: 2.3, sep: 2.4, rot: 3.1 },
    Heavy: { occ: 2.8, sep: 3.2, rot: 4.2 },
    Super: { occ: 3.4, sep: 3.8, rot: 4.8 },
  };
  const etaNom = etaStart + idx * etaSpacing + pickGaussian(rng, 0, etaSpacing * 0.15);
  const etaLo = Math.max(0, etaNom - etaDelta * (0.6 + rng() * 0.8));
  const etaHi = etaNom + etaDelta * (0.6 + rng() * 0.8);

  const baseRisk = 3.5 + 1.5 * bias.riskBias;
  const baseComplex = 3.0 + 1.5 * bias.complexityBias;
  const baseFuel = 3.5 + 2.2 * bias.fuelBias;
  const baseEmerg = 1.5 + 2.5 * bias.emergencyBias;

  const risk = clamp(baseRisk + pickGaussian(rng, 0, paramDelta), 0, 10);
  const complexity = clamp(baseComplex + pickGaussian(rng, 0, paramDelta), 0, 10);
  const fuel_criticality = clamp(baseFuel + pickGaussian(rng, 0, paramDelta), 0, 10);
  const emergency_level = clamp(baseEmerg + pickGaussian(rng, 0, paramDelta), 0, 10);

  // S4: ensure at least some aircraft are fuel-critical
  // S5: some with very high emergency
  const airline = pick(rng, AIRLINES);
  const flightNum = `${airline}${randInt(rng, 100, 9999)}`;

  const weatherIdx = clamp(
    Math.floor(pickGaussian(rng, 1.5 + bias.weatherBias * 1.2, 0.9)),
    0,
    WEATHER_CONDS.length - 1,
  );
  const weather_cond = WEATHER_CONDS[weatherIdx];
  const weather_severity = pickSeverityFromWeather(weather_cond, bias.weatherBias, rng);

  const training_value = clamp(randRange(rng, 1, 10), 0, 10);
  const passenger_priority = clamp(randRange(rng, 1, 10), 0, 10);

  const occupancy = clamp(
    typeWeights[aType].rot + pickGaussian(rng, 0, 0.4 * paramDelta),
    settings.ranges.runway_occupancy_time.min,
    settings.ranges.runway_occupancy_time.max,
  );
  const separation = clamp(
    typeWeights[aType].sep + pickGaussian(rng, 0, 0.35 * paramDelta),
    settings.ranges.required_separation.min,
    settings.ranges.required_separation.max,
  );

  const fuel_remaining = clamp(
    100 - fuel_criticality * 7.5 + pickGaussian(rng, 0, 5),
    settings.ranges.fuel_remaining.min,
    settings.ranges.fuel_remaining.max,
  );

  return {
    aircraft_id: id,
    flight_number: flightNum,
    aircraft_type: aType,
    eta_nominal: Math.round(etaNom * 100) / 100,
    eta_lower: Math.round(etaLo * 100) / 100,
    eta_upper: Math.round(etaHi * 100) / 100,
    arrival_estimate: Math.round(etaNom * 100) / 100,
    arrival_lower: Math.round(etaLo * 100) / 100,
    arrival_upper: Math.round(etaHi * 100) / 100,
    fuel_remaining: Math.round(fuel_remaining),
    fuel_criticality: Math.round(fuel_criticality * 100) / 100,
    passenger_priority: Math.round(passenger_priority * 100) / 100,
    emergency_level: Math.round(emergency_level * 100) / 100,
    weather_condition: weather_cond,
    weather_severity: Math.round(weather_severity * 100) / 100,
    runway_occupancy_time: Math.round(occupancy * 100) / 100,
    required_separation: Math.round(separation * 100) / 100,
    training_value: Math.round(training_value * 100) / 100,
    risk: Math.round(risk * 100) / 100,
    complexity: Math.round(complexity * 100) / 100,
  };
}

export function validateScenario(config: ScenarioConfig, aircraft: Aircraft[]): void {
  const { aircraftCount } = config;
  if (aircraftCount < 1) {
    throw new ScenarioValidationError(`aircraftCount must be >= 1, got ${aircraftCount}`);
  }
  if (aircraftCount > MAX_SCENARIO_AIRCRAFT) {
    throw new ScenarioValidationError(`aircraftCount must be <= ${MAX_SCENARIO_AIRCRAFT}, got ${aircraftCount}`);
  }
  if (aircraft.length !== aircraftCount) {
    throw new ScenarioValidationError(
      `Expected ${aircraftCount} aircraft but generator produced ${aircraft.length}`,
    );
  }
  const aircraftIds = aircraft.map((item) => item.aircraft_id);
  if (new Set(aircraftIds).size !== aircraftIds.length) {
    throw new ScenarioValidationError("Aircraft IDs must be unique within a scenario");
  }
  const ids = new Set<string>();
  for (const a of aircraft) {
    if (ids.has(a.aircraft_id)) {
      throw new ScenarioValidationError(`Duplicate aircraft_id: ${a.aircraft_id}`);
    }
    ids.add(a.aircraft_id);
    const etaNominal = a.eta_nominal ?? a.arrival_estimate;
    const etaLower = a.eta_lower ?? a.arrival_lower;
    const etaUpper = a.eta_upper ?? a.arrival_upper;
    if (etaLower > etaNominal + 1e-9 || a.arrival_lower > a.arrival_estimate + 1e-9) {
      throw new ScenarioValidationError(
        `${a.aircraft_id}: arrival_lower(${a.arrival_lower}) > arrival_estimate(${a.arrival_estimate})`,
      );
    }
    if (etaNominal > etaUpper + 1e-9 || a.arrival_estimate > a.arrival_upper + 1e-9) {
      throw new ScenarioValidationError(
        `${a.aircraft_id}: arrival_estimate(${a.arrival_estimate}) > arrival_upper(${a.arrival_upper})`,
      );
    }
    if (a.eta_nominal !== undefined && Math.abs(a.eta_nominal - a.arrival_estimate) > 1e-9) {
      throw new ScenarioValidationError(
        `${a.aircraft_id}: eta_nominal(${a.eta_nominal}) !== arrival_estimate(${a.arrival_estimate})`,
      );
    }
    if (a.eta_lower !== undefined && Math.abs(a.eta_lower - a.arrival_lower) > 1e-9) {
      throw new ScenarioValidationError(
        `${a.aircraft_id}: eta_lower(${a.eta_lower}) !== arrival_lower(${a.arrival_lower})`,
      );
    }
    if (a.eta_upper !== undefined && Math.abs(a.eta_upper - a.arrival_upper) > 1e-9) {
      throw new ScenarioValidationError(
        `${a.aircraft_id}: eta_upper(${a.eta_upper}) !== arrival_upper(${a.arrival_upper})`,
      );
    }
    const ranged: Array<[string, number]> = [
      ["risk", a.risk],
      ["complexity", a.complexity],
      ["fuel_criticality", a.fuel_criticality],
      ["emergency_level", a.emergency_level],
      ["weather_severity", a.weather_severity],
      ["training_value", a.training_value],
      ["passenger_priority", a.passenger_priority],
    ];
    for (const [name, val] of ranged) {
      if (val < -0.01 || val > 10.01) {
        throw new ScenarioValidationError(`${a.aircraft_id}: ${name}=${val} out of range [0,10]`);
      }
    }
    if (a.runway_occupancy_time <= 0) {
      throw new ScenarioValidationError(`${a.aircraft_id}: non-positive runway_occupancy_time`);
    }
    if (a.required_separation <= 0) {
      throw new ScenarioValidationError(`${a.aircraft_id}: non-positive required_separation`);
    }
  }
}

export function generateScenario(config: ScenarioConfig): Scenario {
  const { scenarioType, aircraftCount, uncertaintyLevel, seed } = config;
  const rng = mulberry32(seed);

  const bias = SCENARIO_BIASES[scenarioType];
  const scales = settings.uncertaintyScales[uncertaintyLevel as UncertaintyLevel];

  // S6: amplify uncertainties further
  const uncMultiplier = scenarioType === "S6" ? 1.5 : 1.0;
  const etaDelta = scales.etaDelta * uncMultiplier;
  const paramDelta = scales.paramDelta * uncMultiplier;

  const etaStart = 5;
  const horizon = settings.simulationDefaults.timeHorizonMinutes;
  const minSpacing = 1.6;
  const rawSpacing = Math.max(
    minSpacing,
    (horizon - etaStart - 3) / Math.max(1, aircraftCount - 1) / bias.etaSpacingBias,
  );
  const etaSpacing = rawSpacing * (scenarioType === "S3" ? 0.7 : 1.0);

  const aircraft: Aircraft[] = [];
  for (let i = 0; i < aircraftCount; i++) {
    aircraft.push(makeAircraft(i, rng, bias, etaStart, etaSpacing, etaDelta, paramDelta));
  }

  // S4: overwrite a couple of aircraft to be severely fuel-critical
  if (scenarioType === "S4" && aircraft.length >= 2) {
    aircraft[0].fuel_criticality = 9.2;
    aircraft[0].fuel_remaining = 15;
    aircraft[0].risk = Math.min(10, Math.max(aircraft[0].risk, 7.5));
    aircraft[Math.floor(aircraft.length / 2)].fuel_criticality = 8.6;
    aircraft[Math.floor(aircraft.length / 2)].fuel_remaining = 18;
  }
  // S5 declares two emergency aircraft (or one when the scenario has one flight).
  if (scenarioType === "S5" && aircraft.length >= 1) {
    aircraft[0].emergency_level = Math.max(8.9, DECLARED_EMERGENCY_LEVEL);
    aircraft[0].risk = 8.3;
    if (aircraft.length >= 2) {
      const secondEmergencyIndex = Math.floor(aircraft.length / 2);
      aircraft[secondEmergencyIndex].emergency_level = Math.max(8.1, DECLARED_EMERGENCY_LEVEL);
      aircraft[secondEmergencyIndex].risk = Math.max(aircraft[secondEmergencyIndex].risk, 7.5);
    }
  }

  validateScenario(config, aircraft);

  const runways: Runway[] = settings.runwayDefaults.map((r) => ({ ...r }));

  // Deterministic scenario ID from seed + params (reproducible)
  const idRng = mulberry32(seed ^ ((aircraftCount * 2654435761) >>> 0) ^ (scenarioType.length * 97));
  const idPart = Array.from({ length: 8 }, () =>
    "0123456789ABCDEFGHJKMNPQRSTUVWXYZ"[Math.floor(idRng() * 32)],
  ).join("");
  const scId = `SCN-${idPart}-${seed.toString(36).toUpperCase()}`;

  // Deterministic generated_at so JSON.stringify is byte-identical across runs
  const epochSeed = new Date("2026-01-01T00:00:00.000Z").getTime();
  const genMillis = epochSeed + (seed % 1_000_000_000);
  const generatedAt = new Date(genMillis).toISOString();

  return {
    scenario_id: scId,
    scenario_type: scenarioType,
    uncertainty_level: uncertaintyLevel as UncertaintyLevel,
    seed,
    aircraft_count: aircraftCount,
    generated_at: generatedAt,
    aircraft,
    runways,
    description: `${SCENARIO_LABELS[scenarioType]} • ${aircraftCount} a/c • uncertainty=${uncertaintyLevel} • seed=${seed}`,
  };
}

export function scenarioToJSON(scenario: Scenario): string {
  return JSON.stringify(scenario, null, 2);
}

export function scenarioToCSV(scenario: Scenario): string {
  const headers = [
    "aircraft_id",
    "flight_number",
    "aircraft_type",
    "arrival_lower",
    "arrival_estimate",
    "arrival_upper",
    "fuel_remaining",
    "fuel_criticality",
    "passenger_priority",
    "emergency_level",
    "weather_condition",
    "weather_severity",
    "runway_occupancy_time",
    "required_separation",
    "training_value",
    "risk",
    "complexity",
  ];
  const rows = scenario.aircraft.map((a) =>
    headers
      .map((h) => {
        const v = (a as unknown as Record<string, unknown>)[h];
        if (typeof v === "string" && v.includes(",")) return `"${v}"`;
        return String(v);
      })
      .join(","),
  );
  return [headers.join(","), ...rows].join("\n");
}

const MAX_SCENARIOS = settings.persistence.maxSavedScenarios;
const STORAGE_KEY = settings.persistence.storageKey;

export function loadSavedScenarios(): Scenario[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Scenario[];
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function saveScenario(scenario: Scenario): Scenario[] {
  const list = loadSavedScenarios();
  const filtered = list.filter((s) => s.scenario_id !== scenario.scenario_id);
  const next = [scenario, ...filtered].slice(0, MAX_SCENARIOS);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function deleteScenario(id: string): Scenario[] {
  const next = loadSavedScenarios().filter((s) => s.scenario_id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}
