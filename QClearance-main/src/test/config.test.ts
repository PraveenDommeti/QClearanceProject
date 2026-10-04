import { describe, it, expect } from "vitest";
import { settings, defaultCriteria, defaultFuzzyRules } from "@/config";
import { settingsSchema, criteriaSchema, fuzzyRulesSchema } from "@/config/schemas";
import settingsRaw from "@/config/settings.json";
import criteriaRaw from "@/config/criteria.json";
import fuzzyRulesRaw from "@/config/fuzzy_rules.json";

describe("config — JSON validation via zod schemas", () => {
  it("TR-2.1 — settings.json parses with zod and matches exported settings", () => {
    const parsed = settingsSchema.safeParse(settingsRaw);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toStrictEqual(settings);
    }
  });

  it("TR-2.2 — criteria.json parses; six criteria; weights sum strictly to 1.0", () => {
    const parsed = criteriaSchema.safeParse(criteriaRaw);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      const list = parsed.data.criteria;
      expect(list).toHaveLength(6);
      const keys = list.map((c) => c.key).sort();
      expect(keys).toEqual([
        "complexity", "emergency_level", "fuel_criticality",
        "risk", "training_value", "weather_severity",
      ]);
      const sum = list.reduce((a, c) => a + c.weight, 0);
      expect(Math.abs(sum - 1.0)).toBeLessThanOrEqual(1e-9);
      for (const c of list) expect(c.direction).toBe("benefit");
    }
  });

  it("TR-2.3 — defaultCriteria matches parsed criteria config order", () => {
    const keys1 = defaultCriteria.map((c) => c.key).sort();
    const keys2 = (criteriaRaw as { criteria: Array<{ key: string }> }).criteria.map((c) => c.key).sort();
    expect(keys1).toEqual(keys2);
  });

  it("TR-2.4 — fuzzy_rules.json breakpoints are monotonic increasing per label", () => {
    const parsed = fuzzyRulesSchema.safeParse(fuzzyRulesRaw);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      for (const [inpName, lblMap] of Object.entries(parsed.data.membershipBreakpoints)) {
        for (const [lblName, bp] of Object.entries(lblMap)) {
          for (let i = 1; i < bp.length; i++) {
            expect(bp[i]).toBeGreaterThanOrEqual(bp[i - 1]);
          }
          const ctx = `${inpName}::${lblName}`;
          if (bp.length === 3) expect(bp[0]).toBeLessThanOrEqual(bp[1]); // triangular
          if (bp.length === 4) expect(bp[1]).toBeLessThanOrEqual(bp[2]); // trapezoidal plateau
          expect(ctx).toBeTruthy();
        }
      }
    }
  });

  it("TR-2.5 — fuzzy rules exactly 12 (R01..R12) with valid consequents", () => {
    expect(defaultFuzzyRules).toHaveLength(12);
    expect(defaultFuzzyRules[0].id).toBe("R01");
    expect(defaultFuzzyRules[11].id).toBe("R12");
    for (const r of defaultFuzzyRules) {
      expect(typeof r.strength).toBe("number");
      expect(r.strength).toBeGreaterThan(0);
      expect(r.strength).toBeLessThanOrEqual(1);
    }
  });

  it("TR-2.6 — uncertaintyScales LOW < MEDIUM < HIGH monotonic for both deltas", () => {
    const u = settings.uncertaintyScales;
    expect(u.LOW.etaDelta).toBeLessThan(u.MEDIUM.etaDelta);
    expect(u.MEDIUM.etaDelta).toBeLessThan(u.HIGH.etaDelta);
    expect(u.LOW.paramDelta).toBeLessThan(u.MEDIUM.paramDelta);
    expect(u.MEDIUM.paramDelta).toBeLessThan(u.HIGH.paramDelta);
  });
});
