import { defaultCriteria } from "@/config";
import type { Aircraft } from "@/types/aircraft";
import type { Criterion, TOPSISMatrices, TOPSISResult } from "@/types/topsis";

export class TOPSISValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TOPSISValidationError";
  }
}

export function buildDecisionMatrix(
  aircraft: Aircraft[],
  criteria: Criterion[],
): number[][] {
  const out: number[][] = new Array(aircraft.length);
  for (let i = 0; i < aircraft.length; i++) {
    const a = aircraft[i];
    const row: number[] = new Array(criteria.length);
    for (let j = 0; j < criteria.length; j++) {
      const c = criteria[j];
      const raw = (a as unknown as Record<string, unknown>)[c.key];
      if (raw === undefined || raw === null) {
        throw new TOPSISValidationError(
          `Aircraft ${a.aircraft_id} is missing required attribute '${c.key}'`,
        );
      }
      const num = Number(raw);
      if (!Number.isFinite(num)) {
        throw new TOPSISValidationError(
          `Aircraft ${a.aircraft_id} has non-numeric '${c.key}': ${String(raw)}`,
        );
      }
      row[j] = num;
    }
    out[i] = row;
  }
  return out;
}

export function vectorNormalize(matrix: number[][]): number[][] {
  const rows = matrix.length;
  if (rows === 0) return [];
  const cols = matrix[0].length;
  const colNorms = new Array<number>(cols).fill(0);
  for (let j = 0; j < cols; j++) {
    let s = 0;
    for (let i = 0; i < rows; i++) s += matrix[i][j] * matrix[i][j];
    colNorms[j] = Math.sqrt(s);
  }
  const out: number[][] = new Array(rows);
  for (let i = 0; i < rows; i++) {
    out[i] = new Array(cols);
    for (let j = 0; j < cols; j++) {
      out[i][j] = colNorms[j] === 0 ? 0 : matrix[i][j] / colNorms[j];
    }
  }
  return out;
}

export function applyWeights(normMatrix: number[][], weights: number[]): number[][] {
  const rows = normMatrix.length;
  if (rows === 0) return [];
  const cols = normMatrix[0].length;
  if (cols !== weights.length) {
    throw new TOPSISValidationError(
      `applyWeights: ${cols} columns but ${weights.length} weights`,
    );
  }
  const out: number[][] = new Array(rows);
  for (let i = 0; i < rows; i++) {
    out[i] = new Array(cols);
    for (let j = 0; j < cols; j++) out[i][j] = normMatrix[i][j] * weights[j];
  }
  return out;
}

export function ideals(
  weightedMatrix: number[][],
  directions: Array<"benefit" | "cost">,
): { positiveIdeal: number[]; negativeIdeal: number[] } {
  const rows = weightedMatrix.length;
  if (rows === 0) return { positiveIdeal: [], negativeIdeal: [] };
  const cols = weightedMatrix[0].length;
  const positiveIdeal = new Array<number>(cols);
  const negativeIdeal = new Array<number>(cols);
  for (let j = 0; j < cols; j++) {
    let best = -Infinity;
    let worst = Infinity;
    for (let i = 0; i < rows; i++) {
      const v = weightedMatrix[i][j];
      if (v > best) best = v;
      if (v < worst) worst = v;
    }
    if (directions[j] === "benefit") {
      positiveIdeal[j] = best;
      negativeIdeal[j] = worst;
    } else {
      positiveIdeal[j] = worst;
      negativeIdeal[j] = best;
    }
  }
  return { positiveIdeal, negativeIdeal };
}

export function distances(
  weightedMatrix: number[][],
  Aplus: number[],
  Aminus: number[],
): { plus: number[]; minus: number[] } {
  const rows = weightedMatrix.length;
  const plus = new Array<number>(rows);
  const minus = new Array<number>(rows);
  for (let i = 0; i < rows; i++) {
    let sp = 0;
    let sm = 0;
    const cols = weightedMatrix[i].length;
    for (let j = 0; j < cols; j++) {
      const dp = weightedMatrix[i][j] - Aplus[j];
      const dm = weightedMatrix[i][j] - Aminus[j];
      sp += dp * dp;
      sm += dm * dm;
    }
    plus[i] = Math.sqrt(sp);
    minus[i] = Math.sqrt(sm);
  }
  return { plus, minus };
}

export function closeness(Splus: number[], Sminus: number[]): number[] {
  if (Splus.length !== Sminus.length) {
    throw new TOPSISValidationError("closeness: Splus/Sminus length mismatch");
  }
  const out = new Array<number>(Splus.length);
  for (let i = 0; i < Splus.length; i++) {
    const denom = Splus[i] + Sminus[i];
    out[i] = denom === 0 ? 0 : Sminus[i] / denom;
  }
  return out;
}

function validateCriteria(criteria: Criterion[]): void {
  if (criteria.length === 0) {
    throw new TOPSISValidationError("Empty criteria list");
  }
  for (const c of criteria) {
    if (!c.key || !Number.isFinite(c.weight) || c.weight < 0) {
      throw new TOPSISValidationError(`Invalid criterion '${c.key || "(empty)"}': weights must be finite and non-negative`);
    }
  }
  const sum = criteria.reduce((s, c) => s + c.weight, 0);
  if (!Number.isFinite(sum) || sum <= 0) {
    throw new TOPSISValidationError("Criteria weights must have a positive finite sum");
  }
  if (Math.abs(sum - 1.0) > 1e-9) {
    throw new TOPSISValidationError(
      `Criteria weights must sum to 1.00 (actual ${sum.toFixed(6)})`,
    );
  }
  const keys = new Set<string>();
  for (const c of criteria) {
    if (keys.has(c.key)) {
      throw new TOPSISValidationError(`Duplicate criterion key: ${c.key}`);
    }
    keys.add(c.key);
  }
}

export interface TOPSISRunOutput {
  results: TOPSISResult[];
  matrices: TOPSISMatrices;
}

export function runTOPSIS(
  aircraft: Aircraft[],
  criteria: Criterion[] = defaultCriteria,
): TOPSISRunOutput {
  if (aircraft.length === 0) {
    throw new TOPSISValidationError("Empty aircraft list");
  }
  validateCriteria(criteria);

  const weights = criteria.map((c) => c.weight);
  const directions = criteria.map((c) => c.direction);

  const decision = buildDecisionMatrix(aircraft, criteria);
  const normalized = vectorNormalize(decision);
  const weighted = applyWeights(normalized, weights);
  const { positiveIdeal, negativeIdeal } = ideals(weighted, directions);
  const { plus: Splus, minus: Sminus } = distances(weighted, positiveIdeal, negativeIdeal);
  const Ci = closeness(Splus, Sminus);

  const indexed = Ci.map((c, i) => ({ i, c, id: aircraft[i].aircraft_id }));
  indexed.sort((a, b) => {
    const d = b.c - a.c;
    if (Math.abs(d) > 1e-12) return d;
    return a.id.localeCompare(b.id);
  });
  const ranks = new Array<number>(aircraft.length);
  for (let r = 0; r < indexed.length; r++) ranks[indexed[r].i] = r + 1;

  const results: TOPSISResult[] = aircraft.map((a, i) => {
    const criterionValues: Record<string, number> = {};
    const normalizedValues: Record<string, number> = {};
    const weightedValues: Record<string, number> = {};
    for (let j = 0; j < criteria.length; j++) {
      criterionValues[criteria[j].key] = decision[i][j];
      normalizedValues[criteria[j].key] = normalized[i][j];
      weightedValues[criteria[j].key] = weighted[i][j];
    }
    return {
      aircraft_id: a.aircraft_id,
      criterionValues,
      normalizedValues,
      weightedValues,
      positiveDistance: Splus[i],
      negativeDistance: Sminus[i],
      score: Math.round(Ci[i] * 1e6) / 1e6,
      rank: ranks[i],
    };
  });

  return {
    results,
    matrices: {
      decision,
      normalized,
      weighted,
      positiveIdeal,
      negativeIdeal,
    },
  };
}
