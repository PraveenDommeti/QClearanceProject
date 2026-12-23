export type AircraftType = "Light" | "Medium" | "Heavy" | "Super";

export type UncertaintyLevel = "LOW" | "MEDIUM" | "HIGH";

export type WeatherCondition = "Clear" | "Cloudy" | "Moderate" | "Severe" | "Extreme";

export const DECLARED_EMERGENCY_LEVEL = 7;
export const MAX_SCENARIO_AIRCRAFT = 500;

export function isDeclaredEmergency(aircraft: Pick<Aircraft, "emergency_level">): boolean {
  return aircraft.emergency_level >= DECLARED_EMERGENCY_LEVEL;
}

export interface Aircraft {
  aircraft_id: string;
  airline?: string;
  flight_number: string;
  aircraft_type: AircraftType;
  eta_nominal?: number;
  eta_lower?: number;
  eta_upper?: number;
  arrival_estimate: number;
  arrival_lower: number;
  arrival_upper: number;
  fuel_remaining: number;
  fuel_criticality: number;
  passenger_priority: number;
  emergency_level: number;
  weather_condition: WeatherCondition;
  weather_severity: number;
  runway_occupancy_time: number;
  required_separation: number;
  training_value: number;
  risk: number;
  complexity: number;
}

export interface PrioritizedAircraft extends Aircraft {
  fuzzy_score?: number;
  fuzzy_label?: string;
  topsis_score?: number;
  topsis_rank?: number;
  qubo_energy?: number;
}

export interface Runway {
  runway_id: string;
  available_from: number;
  available_until: number;
  status: "AVAILABLE" | "CLOSED" | "MAINTENANCE";
}
