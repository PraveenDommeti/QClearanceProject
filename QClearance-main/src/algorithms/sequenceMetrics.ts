import { getEtaNominal, getEtaUpper, normalizeAircraft } from "@/lib/aircraftModel";
import { isDeclaredEmergency, type Aircraft } from "@/types/aircraft";
import type { SequenceMetricsRow } from "@/types/sequencing";

export type { SequenceMetricsRow };

export interface SequenceMetrics {
  sequence: string[];
  feasible: boolean;
  violations: number;
  total_delay: number;
  average_delay: number;
  max_delay: number;
  weighted_delay: number;
  priority_order_cost: number;
  emergency_priority_violations: number;
  priority_satisfaction: number;
  makespan: number;
  rows: SequenceMetricsRow[];
}

export function sequenceObjective(metrics: Pick<SequenceMetrics,
  "violations" | "weighted_delay" | "total_delay" | "makespan" | "priority_order_cost" | "emergency_priority_violations">): number {
  // Keep hard schedule feasibility first, then emergency service priority,
  // then overall TOPSIS rank adherence, ahead of ordinary delay improvements.
  return metrics.violations * 1_000_000_000_000
    + metrics.emergency_priority_violations * 1_000_000_000
    + metrics.priority_order_cost * 1_000_000
    + metrics.weighted_delay
    + metrics.total_delay * 0.25
    + metrics.makespan * 0.02
}

/**
 * Calculates schedule stability as the mean positional displacement relative to a reference sequence (e.g. FCFS).
 * 0 means identical ordering; higher means greater divergence.
 */
export function computeScheduleStability(sequence: string[], referenceSequence: string[]): number {
  if (sequence.length <= 1 || referenceSequence.length !== sequence.length) return 0;
  const refIndex = new Map(referenceSequence.map((id, idx) => [id, idx]));
  let totalDisplacement = 0;
  for (let i = 0; i < sequence.length; i++) {
    const originalPos = refIndex.get(sequence[i]) ?? i;
    totalDisplacement += Math.abs(i - originalPos);
  }
  return Math.round((totalDisplacement / sequence.length) * 100) / 100;
}

export function validateAndComputeMetrics(
  sequence: string[],
  aircraftMap: Record<string, Aircraft>,
): SequenceMetrics {
  const seen = new Set<string>();
  const rows: SequenceMetricsRow[] = [];
  let violations = 0;
  let totalDelay = 0;
  let weightedDelay = 0;
  let maxDelay = 0;
  let currentTime = 0;
  let previousAircraft: Aircraft | null = null;
  let firstScheduled = 0;
  const priorities: Array<{ score: number; rank?: number }> = [];
  const orderedFlights: Array<{ aircraft: Aircraft; scheduledTime: number }> = [];

  for (let idx = 0; idx < sequence.length; idx++) {
    const aircraftId = sequence[idx];
    const aircraft = aircraftMap[aircraftId];

    if (!aircraft) {
      violations += 1;
      rows.push({
        aircraft_id: aircraftId,
        scheduled_time: currentTime,
        nominal_eta: currentTime,
        delay: 0,
        separation_gap: 0,
        runway_occupancy: 0,
        violation: true,
      });
      continue;
    }

    if (seen.has(aircraftId)) {
      violations += 1;
    }
    seen.add(aircraftId);

    const normalized = normalizeAircraft(aircraft);
    const nominal = getEtaNominal(normalized);
    const requiredGap = previousAircraft
      ? Math.max(previousAircraft.runway_occupancy_time, normalized.required_separation)
      : 0;
    const earliest = previousAircraft
      ? currentTime + Math.max(0, requiredGap - previousAircraft.runway_occupancy_time)
      : nominal;
    const scheduled = Math.max(earliest, nominal);
    orderedFlights.push({ aircraft: normalized, scheduledTime: scheduled });
    const delay = Math.max(0, scheduled - nominal);
    const upperViolation = scheduled > getEtaUpper(normalized) + 1e-9;
    const duplicateViolation = seen.size !== idx + 1;
    const violation = upperViolation || duplicateViolation;

    if (idx === 0) {
      firstScheduled = scheduled;
    }

    const prioritized = normalized as Aircraft & { topsis_score?: number; fuzzy_score?: number };
    const priority = Math.max(0, Math.min(1, prioritized.topsis_score ?? (prioritized.fuzzy_score ?? 0) / 10));
    priorities.push({
      score: priority,
      rank: (normalized as Aircraft & { topsis_rank?: number }).topsis_rank,
    });

    rows.push({
      aircraft_id: aircraftId,
      scheduled_time: Math.round(scheduled * 1000) / 1000,
      nominal_eta: Math.round(nominal * 1000) / 1000,
      delay: Math.round(delay * 1000) / 1000,
      separation_gap: Math.round(requiredGap * 1000) / 1000,
      runway_occupancy: Math.round(normalized.runway_occupancy_time * 1000) / 1000,
      violation,
      priority_score: Math.round(priority * 1000) / 1000,
    });

    totalDelay += delay;
    if (delay > maxDelay) maxDelay = delay;
    weightedDelay += delay * (1 + normalized.risk / 10 + normalized.fuel_criticality / 20 + priority);
    if (violation) violations += 1;

    currentTime = scheduled + normalized.runway_occupancy_time;
    previousAircraft = normalized;
  }

  const missingAircraft = Object.keys(aircraftMap).filter((id) => !seen.has(id)).length;
  violations += missingAircraft;
  const feasible = violations === 0 && seen.size === sequence.length && sequence.length === Object.keys(aircraftMap).length;
  const makespan = rows.length > 0 ? Math.max(0, currentTime - firstScheduled) : 0;
  const count = sequence.length || 1;
  const avgDelay = totalDelay / count;

  // Count rank inversions: each pair placed against TOPSIS preference is a
  // priority-order cost. Lower cost means closer adherence to the ranking.
  let priorityInversions = 0;
  let totalPairs = 0;
  for (let i = 0; i < priorities.length; i++) {
    for (let j = i + 1; j < priorities.length; j++) {
      totalPairs++;
      const first = priorities[i];
      const second = priorities[j];
      const inverted = first.rank !== undefined && second.rank !== undefined
        ? first.rank > second.rank
        : first.score < second.score - 1e-12;
      if (inverted) priorityInversions++;
    }
  }
  const prioritySatisfaction = totalPairs > 0
    ? Math.round(((totalPairs - priorityInversions) / totalPairs) * 1000) / 10
    : 100;

  // A declared emergency is operationally ready once its nominal ETA has
  // arrived. Count only normal operations that start after that time but are
  // still placed ahead of it; an operation already underway is not preempted.
  let emergencyPriorityViolations = 0;
  for (let emergencyIndex = 0; emergencyIndex < orderedFlights.length; emergencyIndex++) {
    const emergency = orderedFlights[emergencyIndex].aircraft;
    if (!isDeclaredEmergency(emergency)) continue;
    const emergencyEta = getEtaNominal(emergency);
    for (let earlierIndex = 0; earlierIndex < emergencyIndex; earlierIndex++) {
      const earlier = orderedFlights[earlierIndex];
      if (!isDeclaredEmergency(earlier.aircraft) && earlier.scheduledTime + 1e-9 >= emergencyEta) {
        emergencyPriorityViolations++;
      }
    }
  }

  return {
    sequence,
    feasible,
    violations,
    total_delay: Math.round(totalDelay * 1000) / 1000,
    average_delay: Math.round(avgDelay * 1000) / 1000,
    max_delay: Math.round(maxDelay * 1000) / 1000,
    weighted_delay: Math.round(weightedDelay * 1000) / 1000,
    priority_order_cost: priorityInversions,
    emergency_priority_violations: emergencyPriorityViolations,
    priority_satisfaction: prioritySatisfaction,
    makespan: Math.round(makespan * 1000) / 1000,
    rows,
  };
}
