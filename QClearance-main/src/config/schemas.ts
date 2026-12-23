import { z } from "zod";
import { SCENARIO_LABELS } from "@/types/scenario";
import type { ScenarioType, UncertaintyLevel } from "@/types/scenario";
import { MAX_SCENARIO_AIRCRAFT } from "@/types/aircraft";

const scenarioTypes = Object.keys(SCENARIO_LABELS) as ScenarioType[];
const uncertaintyLevels: UncertaintyLevel[] = ["LOW", "MEDIUM", "HIGH"];

export const rangeSchema = z.object({ min: z.number(), max: z.number() });

export const settingsSchema = z.object({
  simulationDefaults: z.object({
    scenarioType: z.enum([scenarioTypes[0], ...scenarioTypes.slice(1)] as [string, ...string[]]),
    aircraftCount: z.number().int().min(1).max(MAX_SCENARIO_AIRCRAFT),
    uncertaintyLevel: z.enum([uncertaintyLevels[0], ...uncertaintyLevels.slice(1)] as [string, ...string[]]),
    seed: z.number().int(),
    timeHorizonMinutes: z.number().positive(),
  }),
  ranges: z.record(rangeSchema),
  uncertaintyScales: z.record(z.object({ etaDelta: z.number(), paramDelta: z.number() })),
  runwayDefaults: z.array(
    z.object({
      runway_id: z.string(),
      available_from: z.number(),
      available_until: z.number(),
      status: z.enum(["AVAILABLE", "CLOSED", "MAINTENANCE"]),
    }),
  ),
  ga: z.object({
    population_size: z.number().int().positive(),
    generations: z.number().int().positive(),
    crossover_rate: z.number().min(0).max(1),
    mutation_rate: z.number().min(0).max(1),
    elitism_count: z.number().int().min(0),
  }),
  qubo: z.object({
    penalty_assignment: z.number(),
    penalty_position: z.number(),
    penalty_separation: z.number(),
    penalty_priority: z.number(),
  }),
  persistence: z.object({
    maxSavedScenarios: z.number().int().positive(),
    storageKey: z.string(),
  }),
  disclaimer: z.string(),
});

const criterionSchema = z.object({
  key: z.string(),
  label: z.string(),
  weight: z.number().min(0).max(1),
  direction: z.enum(["benefit", "cost"]),
});

export const criteriaSchema = z.object({
  criteria: z.array(criterionSchema).refine((arr) => {
    const s = arr.reduce((acc, c) => acc + c.weight, 0);
    return Math.abs(s - 1.0) < 1e-9;
  }, "TOPSIS criterion weights must sum to exactly 1.00"),
  disclaimer: z.string(),
});

const labelOrEmergency = z.enum([
  "Low", "Medium", "High", "Very High",
  "Normal", "Elevated", "Critical",
]);

export const fuzzyRulesSchema = z.object({
  membershipBreakpoints: z.record(
    z.record(z.array(z.number()).length(4).refine((arr) => {
      for (let i = 1; i < arr.length; i++) if (arr[i] < arr[i - 1]) return false;
      return true;
    }, "Breakpoints must be monotonic ascending")),
  ),
  priorityLabelThresholds: z.object({
    Low: z.number(),
    Medium: z.number(),
    High: z.number(),
    "Very High": z.number(),
  }),
  rules: z.array(
    z.object({
      rule_id: z.string(),
      antecedents: z.array(z.object({ input: z.string(), label: labelOrEmergency })).min(1),
      consequent: z.enum(["Low", "Medium", "High", "Very High"]),
      description: z.string().optional(),
    }),
  ),
  defuzzification: z.object({
    outputRange: z.tuple([z.number(), z.number()]),
    sampleCount: z.number().int().positive(),
  }),
  disclaimer: z.string(),
});
