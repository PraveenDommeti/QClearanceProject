import type { Aircraft, PrioritizedAircraft } from "@/types/aircraft";
import type { FuzzyResult } from "@/types/fuzzy";
import type { TOPSISResult } from "@/types/topsis";

export function getEtaNominal(aircraft: Aircraft): number {
  return aircraft.eta_nominal ?? aircraft.arrival_estimate;
}

export function getEtaLower(aircraft: Aircraft): number {
  return aircraft.eta_lower ?? aircraft.arrival_lower;
}

export function getEtaUpper(aircraft: Aircraft): number {
  return aircraft.eta_upper ?? aircraft.arrival_upper;
}

export function normalizeAircraft(aircraft: Aircraft): Aircraft {
  const etaNominal = getEtaNominal(aircraft);
  const etaLower = getEtaLower(aircraft);
  const etaUpper = getEtaUpper(aircraft);

  return {
    ...aircraft,
    eta_nominal: etaNominal,
    eta_lower: etaLower,
    eta_upper: etaUpper,
    arrival_estimate: aircraft.arrival_estimate ?? etaNominal,
    arrival_lower: aircraft.arrival_lower ?? etaLower,
    arrival_upper: aircraft.arrival_upper ?? etaUpper,
  };
}

export function enrichAircraft(
  aircraft: Aircraft,
  fuzzyResult?: FuzzyResult,
  topsisResult?: TOPSISResult,
  quboEnergy?: number,
): PrioritizedAircraft {
  return {
    ...normalizeAircraft(aircraft),
    fuzzy_score: fuzzyResult?.priority_score,
    fuzzy_label: fuzzyResult?.priority_label,
    topsis_score: topsisResult?.score,
    topsis_rank: topsisResult?.rank,
    qubo_energy: quboEnergy,
  };
}

export function enrichAircraftList(
  aircraft: Aircraft[],
  fuzzyResults: Map<string, FuzzyResult> = new Map(),
  topsisResults: TOPSISResult[] = [],
): PrioritizedAircraft[] {
  const topsisById = new Map(topsisResults.map((result) => [result.aircraft_id, result] as const));
  return aircraft.map((item) => enrichAircraft(
    item,
    fuzzyResults.get(item.aircraft_id),
    topsisById.get(item.aircraft_id),
  ));
}
