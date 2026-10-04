import settingsRaw from "./settings.json";
import criteriaRaw from "./criteria.json";
import fuzzyRulesRaw from "./fuzzy_rules.json";
import { criteriaSchema, fuzzyRulesSchema, settingsSchema } from "./schemas";
import type { Criterion } from "@/types/topsis";
import type { FuzzyRule } from "@/types/fuzzy";

export const settings = settingsSchema.parse(settingsRaw);
export const criteriaConfig = criteriaSchema.parse(criteriaRaw);
export const fuzzyRulesConfig = fuzzyRulesSchema.parse(fuzzyRulesRaw);

export const defaultCriteria: Criterion[] = criteriaConfig.criteria as Criterion[];

// Export transformed rules with both `id` and `rule_id` for compatibility + default `strength=1`.
// The raw rules use `rule_id`; tests and some consumers prefer `id`.
const _rules = fuzzyRulesConfig.rules as Array<
  FuzzyRule & { id?: string; strength?: number }
>;
export const defaultFuzzyRules: FuzzyRule[] = _rules.map((r) => ({
  ...r,
  id: r.id ?? r.rule_id,
  strength: r.strength ?? 1,
})) as unknown as FuzzyRule[];

export type Settings = typeof settings;
