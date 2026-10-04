import { fuzzyRulesConfig } from "@/config";
import type { Aircraft } from "@/types/aircraft";
import type {
  ActivatedRule,
  AllInputMemberships,
  FuzzyInputKey,
  FuzzyResult,
  FuzzyRule,
  InputMemberships,
  LinguisticLabel,
} from "@/types/fuzzy";

export function triangular(x: number, a: number, b: number, c: number): number {
  if (x < a || x > c) return 0;
  if (x === b) return 1;
  if (a === b && x <= b) return 1;
  if (b === c && x >= b) return 1;
  if (x < b) return (x - a) / (b - a);
  return (c - x) / (c - b);
}

export function trapezoidal(x: number, a: number, b: number, c: number, d: number): number {
  if (x < a || x > d) return 0;
  if (x >= b && x <= c) return 1;
  if (x < b) {
    if (a === b) return 1;
    return (x - a) / (b - a);
  }
  if (c === d) return 1;
  return (d - x) / (d - c);
}

export function membershipFromBreakpoints(
  x: number,
  bps: number[],
): number {
  if (bps.length === 3) return triangular(x, bps[0], bps[1], bps[2]);
  return trapezoidal(x, bps[0], bps[1], bps[2], bps[3]);
}

const FUZZY_INPUT_KEYS: FuzzyInputKey[] = [
  "risk",
  "fuel_criticality",
  "emergency_level",
  "complexity",
  "weather_severity",
];

export function fuzzifyInputs(
  aircraft: Aircraft,
  breakpointsMap: Record<string, Record<string, number[]>>,
): AllInputMemberships {
  const out: AllInputMemberships = {
    risk: {},
    fuel_criticality: {},
    emergency_level: {},
    complexity: {},
    weather_severity: {},
  };
  for (const input of FUZZY_INPUT_KEYS) {
    const x = aircraft[input] as unknown as number;
    const labels = breakpointsMap[input] ?? {};
    const inputOut: InputMemberships = {};
    for (const [label, bps] of Object.entries(labels)) {
      inputOut[label] = Math.max(0, Math.min(1, membershipFromBreakpoints(x, bps)));
    }
    out[input] = inputOut;
  }
  return out;
}

function antecedentStrength(
  memberships: AllInputMemberships,
  rule: FuzzyRule,
): number {
  let min = Infinity;
  for (const ant of rule.antecedents) {
    const m = memberships[ant.input]?.[ant.label] ?? 0;
    if (m < min) min = m;
  }
  return min === Infinity ? 0 : min;
}

export function evaluateRules(
  memberships: AllInputMemberships,
  rules: FuzzyRule[],
): ActivatedRule[] {
  const activated: ActivatedRule[] = [];
  for (const rule of rules) {
    const strength = antecedentStrength(memberships, rule);
    if (strength > 1e-9) {
      activated.push({
        rule_id: rule.rule_id,
        id: rule.id ?? rule.rule_id,
        strength,
        consequent: rule.consequent,
        description: rule.description,
      });
    }
  }
  return activated.sort((a, b) => b.strength - a.strength);
}

const FALLBACK_OUTPUT: Record<string, LinguisticLabel> = {
  Low: "Low", Normal: "Low",
  Medium: "Medium", Elevated: "Medium",
  High: "High", Critical: "Very High",
  "Very High": "Very High",
};

function evaluateFallbackRules(memberships: AllInputMemberships): ActivatedRule[] {
  const outputOrder: Record<LinguisticLabel, number> = { Low: 0, Medium: 1, High: 2, "Very High": 3 };
  const activated: ActivatedRule[] = [];
  for (const [input, values] of Object.entries(memberships)) {
    const best = Object.entries(values)
      .filter(([label, strength]) => strength > 0 && FALLBACK_OUTPUT[label])
      .sort((a, b) => {
        const strengthDelta = b[1] - a[1];
        return strengthDelta || outputOrder[FALLBACK_OUTPUT[b[0]]] - outputOrder[FALLBACK_OUTPUT[a[0]]];
      })[0];
    if (!best) continue;
    const [label, strength] = best;
    const ruleId = `FALLBACK-${input}-${label.replace(/ /g, "-")}`;
    activated.push({
      rule_id: ruleId,
      id: ruleId,
      strength,
      consequent: FALLBACK_OUTPUT[label],
      description: `Fallback: ${input} is ${label}; no configured rule matched this flight.`,
    });
  }
  return activated;
}

export function aggregateConsequents(
  activated: ActivatedRule[],
  outputBreakpoints: Record<string, number[]>,
): Map<LinguisticLabel, number> {
  const agg = new Map<LinguisticLabel, number>();
  for (const rule of activated) {
    const existing = agg.get(rule.consequent) ?? 0;
    agg.set(rule.consequent, Math.max(existing, rule.strength));
  }
  // Include zero-strength labels for completeness (for visualization)
  for (const label of Object.keys(outputBreakpoints)) {
    if (!agg.has(label as LinguisticLabel)) agg.set(label as LinguisticLabel, 0);
  }
  return agg;
}

export function centroidDefuzzify(
  aggregated: Map<LinguisticLabel, number>,
  outputBreakpoints: Record<string, number[]>,
  outputRange: [number, number],
  sampleCount = 200,
): { score: number; samples: { x: number; y: number }[] } {
  const [lo, hi] = outputRange;
  const step = (hi - lo) / (sampleCount - 1);
  const samples: { x: number; y: number }[] = [];
  let num = 0;
  let den = 0;
  for (let i = 0; i < sampleCount; i++) {
    const x = lo + i * step;
    let y = 0;
    for (const [label, strength] of aggregated.entries()) {
      if (strength <= 0) continue;
      const bps = outputBreakpoints[label];
      if (!bps) continue;
      const raw = membershipFromBreakpoints(x, bps);
      const clipped = Math.min(raw, strength);
      if (clipped > y) y = clipped;
    }
    samples.push({ x, y });
    num += x * y * step;
    den += y * step;
  }
  const score = den <= 1e-12 ? (lo + hi) / 2 : num / den;
  return { score: Math.min(hi, Math.max(lo, score)), samples };
}

export function labelFromScore(
  score: number,
  thresholds: { Low: number; Medium: number; High: number; "Very High": number },
): LinguisticLabel {
  if (score <= thresholds.Low) return "Low";
  if (score <= thresholds.Medium) return "Medium";
  if (score <= thresholds.High) return "High";
  return "Very High";
}

export interface FuzzyEngineConfig {
  rules: FuzzyRule[];
  inputBreakpoints: Record<string, Record<string, number[]>>;
  outputBreakpoints: Record<string, number[]>;
  thresholds: { Low: number; Medium: number; High: number; "Very High": number };
  outputRange: [number, number];
  sampleCount: number;
  keepSamples?: boolean;
  // Test-compatibility / unified access aliases
  membershipBreakpoints: Record<string, Record<string, number[]>>;
  defuzz: { outputRange: [number, number]; sampleCount: number };
}

export const DEFAULT_FUZZY_CONFIG: FuzzyEngineConfig = (() => {
  const raw = fuzzyRulesConfig.membershipBreakpoints as Record<
    string,
    Record<string, number[]>
  >;
  const inputBreakpoints: Record<string, Record<string, number[]>> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k === "output_priority") continue;
    inputBreakpoints[k] = v;
  }
  const outputBreakpoints = raw.output_priority as Record<string, number[]>;
  const thresholds = fuzzyRulesConfig.priorityLabelThresholds as {
    Low: number;
    Medium: number;
    High: number;
    "Very High": number;
  };
  const outputRange = fuzzyRulesConfig.defuzzification.outputRange as [number, number];
  const sampleCount = fuzzyRulesConfig.defuzzification.sampleCount;
  return {
    rules: fuzzyRulesConfig.rules.map((r: FuzzyRule) => ({
      ...r,
      id: (r as unknown as { id?: string }).id ?? r.rule_id,
      strength: (r as unknown as { strength?: number }).strength ?? 1,
    })),
    inputBreakpoints,
    outputBreakpoints,
    thresholds,
    outputRange,
    sampleCount,
    keepSamples: true,
    // Unified test-compatible aliases
    membershipBreakpoints: raw,
    defuzz: { outputRange, sampleCount },
  };
})();

export function calculateFuzzy(aircraft: Aircraft, cfg: FuzzyEngineConfig = DEFAULT_FUZZY_CONFIG): FuzzyResult {
  const memberships = fuzzifyInputs(aircraft, cfg.inputBreakpoints);
  const configuredRules = evaluateRules(memberships, cfg.rules);
  const activated = configuredRules.length > 0 ? configuredRules : evaluateFallbackRules(memberships);
  if (activated.length === 0) {
    throw new Error(`Fuzzy rule base did not cover aircraft ${aircraft.aircraft_id}`);
  }
  const aggregated = aggregateConsequents(activated, cfg.outputBreakpoints);
  const { score, samples } = centroidDefuzzify(
    aggregated,
    cfg.outputBreakpoints,
    cfg.outputRange,
    cfg.sampleCount,
  );
  const priority_label = labelFromScore(score, cfg.thresholds);
  return {
    aircraft_id: aircraft.aircraft_id,
    memberships,
    activated_rules: activated,
    priority_score: Math.round(score * 100) / 100,
    priority_label,
    defuzzification_samples: cfg.keepSamples ? samples : undefined,
  };
}

export function calculateFuzzyBatch(
  aircraft: Aircraft[],
  cfg: FuzzyEngineConfig = DEFAULT_FUZZY_CONFIG,
): FuzzyResult[] {
  return aircraft.map((a) => calculateFuzzy(a, cfg));
}
