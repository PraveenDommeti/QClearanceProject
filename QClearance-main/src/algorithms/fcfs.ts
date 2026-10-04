import { validateAndComputeMetrics } from "@/algorithms/sequenceMetrics";
import { getEtaNominal, normalizeAircraft } from "@/lib/aircraftModel";
import type { Aircraft } from "@/types/aircraft";

import type { SequenceMetrics } from "@/algorithms/sequenceMetrics";

export type SequencingResult = SequenceMetrics;

function toMap(aircraft: Aircraft[]): Record<string, Aircraft> {
  const map: Record<string, Aircraft> = {};
  for (const item of aircraft) map[item.aircraft_id] = normalizeAircraft(item);
  return map;
}

export function solveFcfs(aircraft: Aircraft[]): SequencingResult {
  const ordered = [...aircraft]
    .map((item) => normalizeAircraft(item))
    .sort((a, b) => {
      const delta = getEtaNominal(a) - getEtaNominal(b);
      if (Math.abs(delta) > 1e-9) return delta;
      return a.flight_number.localeCompare(b.flight_number);
    });

  return validateAndComputeMetrics(
    ordered.map((item) => item.aircraft_id),
    toMap(ordered),
  );
}
