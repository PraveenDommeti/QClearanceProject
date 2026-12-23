import { validateAndComputeMetrics } from "@/algorithms/sequenceMetrics";
import { getEtaNominal, getEtaUpper, normalizeAircraft } from "@/lib/aircraftModel";
import { isDeclaredEmergency, type Aircraft } from "@/types/aircraft";

export interface GreedyOptions {
  urgencyReward?: number;
  idleTimeWeight?: number;
}

function urgencyOf(aircraft: Aircraft): number {
  const ranked = aircraft as Aircraft & { topsis_score?: number; fuzzy_score?: number };
  if (ranked.topsis_score !== undefined) return Math.max(0, Math.min(1, ranked.topsis_score));
  if (ranked.fuzzy_score !== undefined) return Math.max(0, Math.min(1, ranked.fuzzy_score / 10));
  return Math.max(0, Math.min(1,
    aircraft.risk * 0.35 / 10 + aircraft.fuel_criticality * 0.3 / 10 + aircraft.emergency_level * 0.35 / 10,
  ));
}

/**
 * Dispatch the flight with the lowest immediate cost at each slot. Cost trades
 * waiting for a later ETA against delaying an urgent flight beyond its ETA.
 * This is intentionally a myopic baseline; GA/QUBO perform the global search.
 */
export function solveGreedy(
  aircraft: Aircraft[],
  options: GreedyOptions = {},
): ReturnType<typeof validateAndComputeMetrics> {
  const normalized = aircraft.map(normalizeAircraft);
  const byId = new Map(normalized.map((item) => [item.aircraft_id, item]));
  const remaining = new Set(byId.keys());
  const sequence: string[] = [];
  const urgencyReward = options.urgencyReward ?? 8;
  const idleTimeWeight = options.idleTimeWeight ?? 0.15;
  let clock = normalized.length ? Math.min(...normalized.map(getEtaNominal)) : 0;
  let previous: Aircraft | null = null;

  while (remaining.size > 0) {
    let chosenId: string | null = null;
    let chosenCost = Infinity;
    let chosenStart = clock;
    const hasFeasibleReadyEmergency = [...remaining].some((id) => {
      const candidate = byId.get(id)!;
      const gap = previous ? Math.max(previous.runway_occupancy_time, candidate.required_separation) : 0;
      const readyAt = previous
        ? clock + Math.max(0, gap - previous.runway_occupancy_time)
        : clock;
      const start = Math.max(readyAt, getEtaNominal(candidate));
      return isDeclaredEmergency(candidate)
        && getEtaNominal(candidate) <= readyAt
        && start <= getEtaUpper(candidate);
    });

    for (const id of remaining) {
      const candidate = byId.get(id)!;
      const minimumHeadway = previous ? Math.max(previous.runway_occupancy_time, candidate.required_separation) : 0;
      const waitAfterPrevious = previous ? Math.max(0, minimumHeadway - previous.runway_occupancy_time) : 0;
      const nextAvailable = clock + waitAfterPrevious;
      const start = Math.max(nextAvailable, getEtaNominal(candidate));
      const delay = Math.max(0, start - getEtaNominal(candidate));
      const idle = Math.max(0, getEtaNominal(candidate) - nextAvailable);
      const urgency = urgencyOf(candidate);
      const missedWindow = start > getEtaUpper(candidate) ? 100_000 : 0;
      const emergencyPriorityPenalty = hasFeasibleReadyEmergency && !isDeclaredEmergency(candidate) ? 1_000_000_000 : 0;
      const cost = emergencyPriorityPenalty + missedWindow + delay * (1 + urgency * 2) + idle * idleTimeWeight - urgency * urgencyReward;

      if (cost < chosenCost || (cost === chosenCost && getEtaNominal(candidate) < getEtaNominal(byId.get(chosenId ?? id)!))) {
        chosenId = id;
        chosenCost = cost;
        chosenStart = start;
      }
    }

    const selected = byId.get(chosenId!)!;
    sequence.push(chosenId!);
    remaining.delete(chosenId!);
    clock = chosenStart + selected.runway_occupancy_time;
    previous = selected;
  }

  return validateAndComputeMetrics(sequence, Object.fromEntries(byId));
}
