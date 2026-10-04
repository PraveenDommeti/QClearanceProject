import type { FuzzyInputKey } from "./fuzzy";

export type CriterionDirection = "benefit" | "cost";

export interface Criterion {
  key: FuzzyInputKey | "training_value" | "passenger_priority";
  label: string;
  weight: number;
  direction: CriterionDirection;
}

export interface TOPSISMatrices {
  decision: number[][];
  normalized: number[][];
  weighted: number[][];
  positiveIdeal: number[];
  negativeIdeal: number[];
}

export interface TOPSISResult {
  aircraft_id: string;
  criterionValues: Record<string, number>;
  normalizedValues: Record<string, number>;
  weightedValues: Record<string, number>;
  positiveDistance: number;
  negativeDistance: number;
  score: number;
  rank: number;
}
