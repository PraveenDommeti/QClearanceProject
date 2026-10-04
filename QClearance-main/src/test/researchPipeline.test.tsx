import { act, renderHook } from "@testing-library/react";
import { ResearchPipelineProvider, useResearch } from "@/contexts/ResearchPipelineContext";

describe("research pipeline integration", () => {
  it("runs fuzzy scoring and TOPSIS through the provider without recursion", () => {
    const { result } = renderHook(() => useResearch(), { wrapper: ResearchPipelineProvider });
    let scenario;
    let fuzzyResults;
    let ranked;

    act(() => { scenario = result.current.generate(); });
    expect(scenario).not.toBeNull();

    act(() => { fuzzyResults = result.current.runFuzzyAll(); });
    expect(fuzzyResults).toHaveLength(scenario!.aircraft_count);
    expect(fuzzyResults!.every((item) => Number.isFinite(item.priority_score)
      && item.priority_score >= 0 && item.priority_score <= 10
      && item.activated_rules.length > 0)).toBe(true);
    expect(result.current.fuzzyStatus).toBe("done");

    act(() => { ranked = result.current.runTOPSIS(); });
    expect(ranked).toHaveLength(scenario!.aircraft_count);
    expect(result.current.topsisStatus).toBe("done");
    expect(ranked!.every((item) => Number.isFinite(item.score) && item.rank > 0)).toBe(true);

    let baselines;
    act(() => { baselines = result.current.runBaselineComparison(); });
    expect(baselines).toHaveLength(2);
    expect(result.current.approvedBaseline).toBeNull();

    let blockedOptimizers;
    act(() => { blockedOptimizers = result.current.runOptimizers(); });
    expect(blockedOptimizers).toHaveLength(0);

    act(() => { result.current.approveBaseline("FCFS"); });
    let optimized;
    act(() => { optimized = result.current.runOptimizers(); });
    expect(optimized).toHaveLength(2);
    expect(result.current.evaluationReady).toBe(true);
  });
});
