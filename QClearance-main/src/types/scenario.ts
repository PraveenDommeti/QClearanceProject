import type { Aircraft, Runway, UncertaintyLevel } from "./aircraft";

export type ScenarioType = "S1" | "S2" | "S3" | "S4" | "S5" | "S6";

export const SCENARIO_LABELS: Record<ScenarioType, string> = {
  S1: "Normal Operations",
  S2: "Weather Degradation",
  S3: "High Traffic",
  S4: "Fuel-Critical Aircraft",
  S5: "Mixed Emergency Scenario",
  S6: "High-Uncertainty Scenario",
};

export interface ScenarioConfig {
  scenarioType: ScenarioType;
  aircraftCount: number;
  uncertaintyLevel: UncertaintyLevel;
  seed: number;
}

export interface Scenario {
  scenario_id: string;
  scenario_type: ScenarioType;
  uncertainty_level: UncertaintyLevel;
  seed: number;
  aircraft_count: number;
  generated_at: string;
  aircraft: Aircraft[];
  runways: Runway[];
  description: string;
}
