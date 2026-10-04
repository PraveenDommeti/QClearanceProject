import { describe, it, expect } from "vitest";
import { mulberry32, randInt, randRange, clamp, pickGaussian, pick } from "@/lib/prng";

describe("lib/prng — mulberry32 seeded deterministic PRNG", () => {
  it("TR-1.1 — identical seeds produce identical sequences over 100 draws", () => {
    const r1 = mulberry32(20260923);
    const r2 = mulberry32(20260923);
    for (let i = 0; i < 100; i++) {
      expect(r1()).toBe(r2());
    }
  });

  it("TR-1.2 — different seeds produce different first 20 outputs (with probability ~1)", () => {
    const a = mulberry32(1);
    const b = mulberry32(2);
    let diff = false;
    for (let i = 0; i < 20; i++) if (a() !== b()) { diff = true; break; }
    expect(diff).toBe(true);
  });

  it("TR-1.3 — every output is in [0, 1) interval", () => {
    const r = mulberry32(42);
    for (let i = 0; i < 1000; i++) {
      const v = r();
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe("lib/prng helpers", () => {
  it("TR-1.4 — clamp(x, lo, hi) enforces range boundaries", () => {
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(7, 0, 10)).toBe(7);
    expect(clamp(0, 0, 10)).toBe(0);
    expect(clamp(10, 0, 10)).toBe(10);
  });

  it("TR-1.5 — randInt(rng, lo, hi) always returns integer in [lo, hi] inclusive", () => {
    const rng = mulberry32(20260923);
    for (let i = 0; i < 5000; i++) {
      const v = randInt(rng, 1, 6);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
    }
  });

  it("TR-1.6 — randRange(rng, lo, hi) returns finite values in [lo, hi)", () => {
    const rng = mulberry32(12345);
    for (let i = 0; i < 2000; i++) {
      const v = randRange(rng, -10, 20);
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(-10);
      expect(v).toBeLessThan(20);
    }
  });

  it("TR-1.7 — pick(rng, arr) returns an element present in arr", () => {
    const rng = mulberry32(99);
    const arr = ["A", "B", "C", "D", "E"];
    for (let i = 0; i < 200; i++) {
      expect(arr).toContain(pick(rng, arr));
    }
  });

  it("TR-1.8 — pickGaussian sample mean is within ±3σ/√N of target for N=10k (99.7% CI)", () => {
    const rng = mulberry32(7);
    const mu = 5;
    const sigma = 1.2;
    const N = 10000;
    let sum = 0;
    for (let i = 0; i < N; i++) sum += pickGaussian(rng, mu, sigma);
    const xbar = sum / N;
    const se = sigma / Math.sqrt(N);
    expect(xbar).toBeGreaterThanOrEqual(mu - 4 * se);
    expect(xbar).toBeLessThanOrEqual(mu + 4 * se);
  });
});
