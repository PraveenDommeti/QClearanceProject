import { sequenceObjective, validateAndComputeMetrics } from "@/algorithms/sequenceMetrics";
import { getEtaNominal, normalizeAircraft } from "@/lib/aircraftModel";
import { mulberry32 } from "@/lib/prng";
import type { Aircraft } from "@/types/aircraft";

export type QuboMatrix = Record<string, number>;

export interface QUBOResult {
  sequence: string[];
  energy: number;
  feasible: boolean;
  num_variables: number;
  violations: number;
  searchIterations: number;
  solverUsed: "Exact Exhaustive Search" | "Simulated Annealing";
  runtime_ms: number;
}

export class QUBOSequencer {
  private aircraft: Aircraft[];
  private aircraftIndex: Map<string, number>;
  private readonly penaltyAircraft: number;
  private readonly penaltyPosition: number;

  constructor(aircraftList: Aircraft[], penalty_a = 100, penalty_b = 100) {
    this.aircraft = aircraftList.map((item) => normalizeAircraft(item));
    this.aircraftIndex = new Map(this.aircraft.map((item, index) => [item.aircraft_id, index]));
    this.penaltyAircraft = penalty_a;
    this.penaltyPosition = penalty_b;
  }

  get size(): number {
    return this.aircraft.length;
  }

  private variableIndex(i: number, p: number): number {
    return i * this.size + p;
  }

  private addQuadratic(Q: QuboMatrix, left: number, right: number, cost: number): void {
    const key = left <= right ? `${left},${right}` : `${right},${left}`;
    Q[key] = (Q[key] ?? 0) + cost;
  }

  buildQuboMatrix(): QuboMatrix {
    const Q: QuboMatrix = {};
    const N = this.size;

    for (let i = 0; i < N; i++) {
      for (let p1 = 0; p1 < N; p1++) {
        const u = this.variableIndex(i, p1);
        Q[`${u},${u}`] = (Q[`${u},${u}`] ?? 0) - this.penaltyAircraft;
        for (let p2 = p1 + 1; p2 < N; p2++) {
          const v = this.variableIndex(i, p2);
          this.addQuadratic(Q, u, v, 2 * this.penaltyAircraft);
        }
      }
    }

    for (let p = 0; p < N; p++) {
      for (let i = 0; i < N; i++) {
        const u = this.variableIndex(i, p);
        Q[`${u},${u}`] = (Q[`${u},${u}`] ?? 0) - this.penaltyPosition;
        for (let j = i + 1; j < N; j++) {
          const v = this.variableIndex(j, p);
          this.addQuadratic(Q, u, v, 2 * this.penaltyPosition);
        }
      }
    }

    const baseEta = Math.min(...this.aircraft.map(getEtaNominal));
    const averageHeadway = this.aircraft.reduce(
      (sum, item) => sum + Math.max(item.runway_occupancy_time, item.required_separation),
      0,
    ) / Math.max(1, N);

    for (let i = 0; i < N; i++) {
      const aircraft = this.aircraft[i];
      const priority = (aircraft as Aircraft & { topsis_score?: number }).topsis_score
        ?? ((aircraft as Aircraft & { fuzzy_score?: number }).fuzzy_score ?? 5) / 10;
      for (let p = 0; p < N; p++) {
        const u = this.variableIndex(i, p);
        const slotTime = baseEta + p * averageHeadway;
        const delayCost = Math.max(0, slotTime - getEtaNominal(aircraft)) * (1 + priority * 2)
          + priority * p * 2;
        Q[`${u},${u}`] = (Q[`${u},${u}`] ?? 0) + delayCost;
      }
    }

    // Adjacent-slot QUBO terms make predecessor/successor separation part of
    // the model. This sparse O(N^3) construction avoids a dense O(N^4) tensor.
    for (let p = 0; p < N - 1; p++) {
      const slotTime = baseEta + p * averageHeadway;
      for (let i = 0; i < N; i++) {
        const previous = this.aircraft[i];
        const previousStart = Math.max(slotTime, getEtaNominal(previous));
        const previousEnd = previousStart + previous.runway_occupancy_time;
        for (let j = 0; j < N; j++) {
          if (i === j) continue;
          const next = this.aircraft[j];
          const nextPriority = (next as Aircraft & { topsis_score?: number }).topsis_score
            ?? ((next as Aircraft & { fuzzy_score?: number }).fuzzy_score ?? 5) / 10;
          const minimumHeadway = Math.max(previous.runway_occupancy_time, next.required_separation);
          const waitAfterPrevious = Math.max(0, minimumHeadway - previous.runway_occupancy_time);
          const nextStart = Math.max(previousStart + minimumHeadway, getEtaNominal(next));
          const nextDelay = Math.max(0, nextStart - getEtaNominal(next));
          const transitionCost = nextDelay * (1 + nextPriority * 2)
            + Math.max(0, getEtaNominal(next) - previousEnd - waitAfterPrevious) * 0.15;
          const left = this.variableIndex(i, p);
          const right = this.variableIndex(j, p + 1);
          this.addQuadratic(Q, left, right, transitionCost);
        }
      }
    }

    return Q;
  }

  private sequenceEnergy(sequence: string[], qubo: QuboMatrix): number {
    const map: Record<string, Aircraft> = {};
    for (const item of this.aircraft) map[item.aircraft_id] = item;
    const metrics = validateAndComputeMetrics(sequence, map);
    let assignmentEnergy = 0;
    for (let position = 0; position < sequence.length; position++) {
      const id = sequence[position];
      const aircraftIndex = this.aircraftIndex.get(id) ?? -1;
      const variable = this.variableIndex(aircraftIndex, position);
      // Valid permutations activate one variable per aircraft and per position,
      // so pairwise one-hot penalties are zero and only selected diagonal terms remain.
      assignmentEnergy += qubo[`${variable},${variable}`] ?? 0;
      if (position > 0) {
        const previousIndex = this.aircraftIndex.get(sequence[position - 1]) ?? -1;
        const previousVariable = this.variableIndex(previousIndex, position - 1);
        const key = previousVariable <= variable ? `${previousVariable},${variable}` : `${variable},${previousVariable}`;
        assignmentEnergy += qubo[key] ?? 0;
      }
    }
    return assignmentEnergy + sequenceObjective(metrics);
  }

  solveQubo(initialSequence?: string[]): QUBOResult {
    const startTime = performance.now();
    const ids = this.aircraft.map((item) => item.aircraft_id);
    if (new Set(ids).size !== ids.length) throw new Error("QUBO requires unique aircraft IDs");
    if (initialSequence && (initialSequence.length !== ids.length || new Set(initialSequence).size !== ids.length
      || initialSequence.some((id) => !this.aircraftIndex.has(id)))) {
      throw new Error("QUBO initialSequence must contain every aircraft ID exactly once");
    }
    const qubo = this.buildQuboMatrix();

    const byEta = [...this.aircraft].sort((a, b) => getEtaNominal(a) - getEtaNominal(b));
    const byPriority = [...this.aircraft].sort((a, b) => {
      const rankA = (a as Aircraft & { topsis_rank?: number }).topsis_rank;
      const rankB = (b as Aircraft & { topsis_rank?: number }).topsis_rank;
      if (rankA !== undefined && rankB !== undefined && rankA !== rankB) return rankA - rankB;
      const pa = (a as Aircraft & { topsis_score?: number }).topsis_score ?? 0;
      const pb = (b as Aircraft & { topsis_score?: number }).topsis_score ?? 0;
      return pb - pa || getEtaNominal(a) - getEtaNominal(b);
    });
    let bestSequence = initialSequence ? [...initialSequence] : byEta.map((item) => item.aircraft_id);
    let bestEnergy = this.sequenceEnergy(bestSequence, qubo);
    const prioritySequence = byPriority.map((item) => item.aircraft_id);
    const priorityEnergy = this.sequenceEnergy(prioritySequence, qubo);
    if (priorityEnergy < bestEnergy) {
      bestSequence = prioritySequence;
      bestEnergy = priorityEnergy;
    }

    let searchIterations = 0;
    if (this.size <= 8) {
      const used = new Array<boolean>(ids.length).fill(false);
      const current: string[] = [];
      const search = () => {
        if (current.length === ids.length) {
          const energy = this.sequenceEnergy(current, qubo);
          if (energy < bestEnergy) {
            bestEnergy = energy;
            bestSequence = [...current];
          }
          return;
        }
        for (let i = 0; i < ids.length; i++) {
          if (used[i]) continue;
          used[i] = true;
          current.push(ids[i]);
          search();
          current.pop();
          used[i] = false;
        }
      };
      search();
      searchIterations = ids.length <= 1 ? 1 : factorial(this.size);
    } else {
      // Seeded swap annealing explores permutations in bounded O(iterations × N) time.
      const rng = mulberry32(20260924);
      let current = [...bestSequence];
      let currentEnergy = bestEnergy;
      const iterations = Math.min(12000, Math.max(1000, this.size * 200));
      for (let iteration = 0; iteration < iterations; iteration++) {
        searchIterations++;
        const candidate = [...current];
        const i = Math.floor(rng() * candidate.length);
        const j = Math.floor(rng() * candidate.length);
        [candidate[i], candidate[j]] = [candidate[j], candidate[i]];
        const candidateEnergy = this.sequenceEnergy(candidate, qubo);
        const progress = iteration / iterations;
        const temperature = Math.max(0.01, 20 * (1 - progress));
        const delta = candidateEnergy - currentEnergy;
        if (delta < 0 || rng() < Math.exp(-delta / temperature)) {
          current = candidate;
          currentEnergy = candidateEnergy;
        }
        if (candidateEnergy < bestEnergy) {
          bestSequence = candidate;
          bestEnergy = candidateEnergy;
        }
      }
    }

    const metrics = validateAndComputeMetrics(bestSequence, Object.fromEntries(this.aircraft.map((item) => [item.aircraft_id, item])));
    const runtime_ms = Math.round((performance.now() - startTime) * 100) / 100;
    return {
      sequence: bestSequence,
      energy: Math.round(bestEnergy * 1000) / 1000,
      feasible: metrics.feasible,
      num_variables: this.size * this.size,
      violations: metrics.violations,
      searchIterations,
      solverUsed: this.size <= 8 ? "Exact Exhaustive Search" : "Simulated Annealing",
      runtime_ms,
    };
  }
}

function factorial(n: number): number {
  let result = 1;
  for (let value = 2; value <= n; value++) result *= value;
  return result;
}
