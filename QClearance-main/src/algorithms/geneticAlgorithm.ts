import { sequenceObjective, validateAndComputeMetrics, type SequenceMetrics } from "@/algorithms/sequenceMetrics";
import { getEtaNominal, normalizeAircraft } from "@/lib/aircraftModel";
import { mulberry32 } from "@/lib/prng";
import type { Aircraft } from "@/types/aircraft";

export interface GAOptions {
  populationSize?: number;
  generations?: number;
  crossoverRate?: number;
  mutationRate?: number;
  seed?: number;
  initialSequence?: string[];
}

export interface GAConvergencePoint {
  generation: number;
  bestFitness: number;
  avgFitness: number;
}

export interface GAResult extends SequenceMetrics {
  bestFitness: number;
  generations: number;
  populationSize: number;
  runtime_ms: number;
  convergenceHistory: GAConvergencePoint[];
}

function buildMap(aircraft: Aircraft[]): Record<string, Aircraft> {
  const map: Record<string, Aircraft> = {};
  for (const item of aircraft) map[item.aircraft_id] = normalizeAircraft(item);
  return map;
}

function fitness(sequence: string[], aircraftMap: Record<string, Aircraft>): number {
  const metrics = validateAndComputeMetrics(sequence, aircraftMap);
  return sequenceObjective(metrics);
}

function orderCrossover(parentA: string[], parentB: string[], rng: () => number): string[] {
  const size = parentA.length;
  const start = Math.floor(rng() * size);
  const end = Math.floor(rng() * size);
  const lo = Math.min(start, end);
  const hi = Math.max(start, end);
  const child = new Array<string>(size).fill("");

  for (let i = lo; i <= hi; i++) {
    child[i] = parentA[i];
  }

  let insertAt = (hi + 1) % size;
  for (let i = 0; i < size; i++) {
    const candidate = parentB[(hi + 1 + i) % size];
    if (child.includes(candidate)) continue;
    child[insertAt] = candidate;
    insertAt = (insertAt + 1) % size;
  }

  return child;
}

function mutate(sequence: string[], rng: () => number): string[] {
  const child = [...sequence];
  if (child.length < 2) return child;
  const i = Math.floor(rng() * child.length);
  const j = Math.floor(rng() * child.length);
  [child[i], child[j]] = [child[j], child[i]];
  return child;
}

export function runGaOptimization(
  aircraft: Aircraft[],
  options: GAOptions = {},
): GAResult {
  const startTime = performance.now();
  const normalized = aircraft.map((item) => normalizeAircraft(item));
  const aircraftMap = buildMap(normalized);
  const ids = normalized.map((item) => item.aircraft_id);
  const rng = mulberry32(options.seed ?? 20260924);
  const populationSize = Math.max(4, options.populationSize ?? Math.min(32, Math.max(8, ids.length * 2)));
  const generations = Math.max(1, options.generations ?? 40);
  const mutationRate = options.mutationRate ?? 0.2;
  const crossoverRate = options.crossoverRate ?? 0.85;

  const fcfsIds = [...normalized]
    .sort((a, b) => getEtaNominal(a) - getEtaNominal(b) || a.flight_number.localeCompare(b.flight_number))
    .map((item) => item.aircraft_id);
  const priorityIds = [...normalized]
    .sort((a, b) => {
      const rankA = (a as Aircraft & { topsis_rank?: number }).topsis_rank;
      const rankB = (b as Aircraft & { topsis_rank?: number }).topsis_rank;
      if (rankA !== undefined && rankB !== undefined && rankA !== rankB) return rankA - rankB;
      const scoreA = (a as Aircraft & { topsis_score?: number }).topsis_score ?? 0;
      const scoreB = (b as Aircraft & { topsis_score?: number }).topsis_score ?? 0;
      return scoreB - scoreA || getEtaNominal(a) - getEtaNominal(b);
    })
    .map((item) => item.aircraft_id);

  const initialSequence = options.initialSequence;
  if (initialSequence && (initialSequence.length !== ids.length || new Set(initialSequence).size !== ids.length
    || initialSequence.some((id) => !aircraftMap[id]))) {
    throw new Error("GA initialSequence must contain every aircraft ID exactly once");
  }

  let population: string[][] = Array.from({ length: populationSize }, (_, idx) => {
    if (idx === 0 && initialSequence) return [...initialSequence];
    if (idx === 1) return [...priorityIds];
    const rotated = idx === 0 ? [...fcfsIds] : [...ids];
    if (idx > 0) {
      for (let i = rotated.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [rotated[i], rotated[j]] = [rotated[j], rotated[i]];
      }
    }
    return rotated;
  });

  let bestSequence = initialSequence ? [...initialSequence] : [...fcfsIds];
  let bestFitness = fitness(bestSequence, aircraftMap);
  const convergenceHistory: GAConvergencePoint[] = [];

  for (let generation = 0; generation < generations; generation++) {
    const scored = population
      .map((sequence) => ({ sequence, score: fitness(sequence, aircraftMap) }))
      .sort((a, b) => a.score - b.score);

    if (scored[0].score < bestFitness) {
      bestFitness = scored[0].score;
      bestSequence = [...scored[0].sequence];
    }

    const avg = scored.reduce((sum, item) => sum + item.score, 0) / scored.length;
    convergenceHistory.push({
      generation: generation + 1,
      bestFitness: Math.round(bestFitness * 100) / 100,
      avgFitness: Math.round(avg * 100) / 100,
    });

    const elites = scored.slice(0, Math.max(2, Math.ceil(populationSize * 0.2))).map((item) => item.sequence);
    const nextPopulation: string[][] = [...elites];

    while (nextPopulation.length < populationSize) {
      const parentA = scored[Math.floor(rng() * Math.max(1, scored.length / 2))].sequence;
      const parentB = scored[Math.floor(rng() * Math.max(1, scored.length / 2))].sequence;
      let child = rng() < crossoverRate ? orderCrossover(parentA, parentB, rng) : [...parentA];
      if (rng() < mutationRate) child = mutate(child, rng);
      nextPopulation.push(child);
    }

    population = nextPopulation;
  }

  const metrics = validateAndComputeMetrics(bestSequence, aircraftMap);
  const runtime_ms = Math.round((performance.now() - startTime) * 100) / 100;

  return {
    ...metrics,
    bestFitness: Math.round(bestFitness * 1000) / 1000,
    generations,
    populationSize,
    runtime_ms,
    convergenceHistory,
  };
}
