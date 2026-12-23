import ResearchAppLayout from "@/components/ResearchAppLayout";
import PipelineStepper from "@/components/research/PipelineStepper";
import { Link } from "react-router-dom";
import ScheduleGantt from "@/components/research/ScheduleGantt";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useResearch } from "@/contexts/ResearchPipelineContext";
import { isDeclaredEmergency } from "@/types/aircraft";
import {
    Award,
    BarChart3,
    CalendarClock,
    Clock,
    CheckCircle2,
    Compass,
    Download,
    FileSpreadsheet,
    Gauge,
    Play,
    Radar as RadarIcon,
    ShieldCheck,
    Sparkles,
    TrendingDown,
    Zap
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
    Bar,
    BarChart,
    CartesianGrid,
    Legend,
    PolarAngleAxis,
    PolarGrid,
    PolarRadiusAxis,
    Radar,
    RadarChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";

const EVALUATED_METHODS = ["FCFS", "GREEDY", "GA", "QUBO"] as const;
const METHOD_ORDER: Record<(typeof EVALUATED_METHODS)[number], number> = {
  FCFS: 0,
  GREEDY: 1,
  GA: 2,
  QUBO: 3,
};

export default function Evaluation() {
  const {
    currentScenario,
    baselineResults,
    optimizationResults,
    humanAdjustedResult,
    humanReviewState,
    prioritizedAircraft,
    initHumanReview,
    acceptHumanReview,
    rejectHumanReview,
    allEvaluationResults,
    monteCarloResults,
    runMonteCarlo,
    runAllModels,
  } = useResearch();

  const [activeTab, setActiveTab] = useState<string>("barchart");
  const [selectedTimelineMethod, setSelectedTimelineMethod] = useState<string>("GA");
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [evaluationStage, setEvaluationStage] = useState("Ready to evaluate");

  const reference = baselineResults.find((r) => r.method === "FCFS");
  const comparisonResults = useMemo(
    () => allEvaluationResults
      .filter((result) => EVALUATED_METHODS.includes(result.method as (typeof EVALUATED_METHODS)[number]))
      .sort((a, b) => METHOD_ORDER[a.method as (typeof EVALUATED_METHODS)[number]] - METHOD_ORDER[b.method as (typeof EVALUATED_METHODS)[number]]),
    [allEvaluationResults],
  );
  const hasCompleteFourModelResults = EVALUATED_METHODS.every((method) =>
    comparisonResults.some((result) => result.method === method),
  );

  // Report all metric leaders. Keep tied methods together so display order
  // cannot silently choose a preferred algorithm.
  const winners = useMemo(() => {
    if (comparisonResults.length === 0) return null;

    const feasible = comparisonResults.filter((r) => r.feasible);
    if (feasible.length === 0) return null;
    const tiedLeaders = <T,>(items: T[], metric: (item: T) => number, direction: "min" | "max" = "min") => {
      const values = items.map(metric);
      const best = direction === "min" ? Math.min(...values) : Math.max(...values);
      return items.filter((item) => Math.abs(metric(item) - best) <= 1e-9);
    };
    const rankedFeasible = [...feasible].sort((a, b) => a.objective_value - b.objective_value);
    const bestObjective = rankedFeasible[0].objective_value;
    const bestOverall = rankedFeasible.filter((result) => Math.abs(result.objective_value - bestObjective) <= 1e-9);

    return {
      lowestDelay: tiedLeaders(comparisonResults, (r) => r.total_delay),
      highestPriority: tiedLeaders(comparisonResults, (r) => r.priority_satisfaction, "max"),
      shortestMakespan: tiedLeaders(comparisonResults, (r) => r.makespan),
      fastest: tiedLeaders(comparisonResults, (r) => r.runtime_ms),
      bestOverall,
    };
  }, [comparisonResults]);

  // Format data for Recharts Bar Chart
  const barChartData = useMemo(() => {
    return comparisonResults.map((r) => ({
      name: r.method,
      "Total Delay (min)": Number(r.total_delay.toFixed(1)),
      "Avg Delay (min)": Number(r.average_delay.toFixed(1)),
      "Makespan (min)": Number(r.makespan.toFixed(1)),
      "Priority (%)": Number(r.priority_satisfaction.toFixed(0)),
      runtime_ms: r.runtime_ms,
    }));
  }, [comparisonResults]);

  // Format data for Recharts Radar Chart (Normalized scores 0-100)
  const radarData = useMemo(() => {
    if (comparisonResults.length === 0) return [];

    const maxDelay = Math.max(...comparisonResults.map((r) => r.total_delay), 1);
    const maxMakespan = Math.max(...comparisonResults.map((r) => r.makespan), 1);
    const maxRuntime = Math.max(...comparisonResults.map((r) => r.runtime_ms), 1);

    const dimensions = [
      { key: "delayEfficiency", label: "Delay Efficiency" },
      { key: "priorityAdherence", label: "Priority Adherence" },
      { key: "throughputSpeed", label: "Makespan Compactness" },
      { key: "safetyFeasibility", label: "Feasibility Score" },
      { key: "algorithmSpeed", label: "Runtime Efficiency" },
    ];

    return dimensions.map(({ label, key }) => {
      const point: Record<string, string | number> = { dimension: label };
      comparisonResults.forEach((r) => {
        let score = 50;
        if (key === "delayEfficiency") {
          score = Math.max(10, Math.min(100, 100 - (r.total_delay / maxDelay) * 70));
        } else if (key === "priorityAdherence") {
          score = Math.max(10, Math.min(100, r.priority_satisfaction));
        } else if (key === "throughputSpeed") {
          score = Math.max(10, Math.min(100, 100 - (r.makespan / maxMakespan) * 60));
        } else if (key === "safetyFeasibility") {
          score = r.feasible ? 100 : Math.max(0, 100 - r.constraint_violations * 30);
        } else if (key === "algorithmSpeed") {
          score = Math.max(10, Math.min(100, 100 - (r.runtime_ms / maxRuntime) * 60));
        }
        point[r.method] = Math.round(score);
      });
      return point;
    });
  }, [comparisonResults]);

  const handleRunMonteCarlo = () => {
    setIsSimulating(true);
    setTimeout(() => {
      runMonteCarlo(20);
      setIsSimulating(false);
    }, 400);
  };

  const handleRunEvaluation = async () => {
    setIsEvaluating(true);
    setEvaluationStage("Preparing scenario and TOPSIS priorities...");
    await new Promise((resolve) => setTimeout(resolve, 450));
    setEvaluationStage("Running FCFS and Greedy baselines...");
    await new Promise((resolve) => setTimeout(resolve, 450));
    setEvaluationStage("Running Genetic Algorithm and QUBO...");
    await new Promise((resolve) => setTimeout(resolve, 450));
    runAllModels();
    setEvaluationStage("Comparison ready");
    setIsEvaluating(false);
  };

  const handleExportCSV = () => {
    if (comparisonResults.length === 0) return;
    const headers = [
      "Method",
      "Feasible",
      "Total Delay (min)",
      "Avg Delay (min)",
      "Max Delay (min)",
      "Priority Satisfaction (%)",
      "TOPSIS Priority Inversions",
      "Emergency Priority Violations",
      "Makespan (min)",
      "Violations",
      "Runtime (ms)",
      "Objective Value",
    ];
    const rows = comparisonResults.map((r) => [
      r.method,
      r.feasible ? "Yes" : "No",
      r.total_delay.toFixed(2),
      r.average_delay.toFixed(2),
      r.max_delay.toFixed(2),
      r.priority_satisfaction.toFixed(1),
      r.priority_order_cost,
      r.emergency_priority_violations,
      r.makespan.toFixed(2),
      r.constraint_violations,
      r.runtime_ms.toFixed(1),
      r.objective_value.toFixed(2),
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `qclearance_evaluation_${currentScenario?.scenario_id ?? "report"}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportJSON = () => {
    if (comparisonResults.length === 0) return;
    const dataStr =
      "data:text/json;charset=utf-8," +
      encodeURIComponent(
        JSON.stringify(
          {
            scenario: currentScenario,
            evaluationDate: new Date().toISOString(),
            models: comparisonResults,
            monteCarlo: monteCarloResults,
          },
          null,
          2
        )
      );
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `qclearance_evaluation_${currentScenario?.scenario_id ?? "report"}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const selectedResult =
    comparisonResults.find((r) => r.method === selectedTimelineMethod) ||
    comparisonResults[0];

  useEffect(() => {
    if (!humanReviewState && winners?.bestOverall.length === 1) {
      initHumanReview(winners.bestOverall[0].method);
    }
  }, [humanReviewState, initHumanReview, winners]);

  const emergencyResponse = (result: typeof comparisonResults[number]) => {
    const emergencyIds = new Set(
      prioritizedAircraft
        .filter(isDeclaredEmergency)
        .map((aircraft) => aircraft.aircraft_id),
    );
    return result.rows?.find((row) => emergencyIds.has(row.aircraft_id))?.scheduled_time ?? null;
  };
  const performanceChartData = comparisonResults.map((result) => ({
    method: result.method,
    averageDelay: result.average_delay,
    emergencyResponse: emergencyResponse(result),
    safetyViolations: result.constraint_violations,
    priorityInversions: result.priority_order_cost,
    emergencyPriorityViolations: result.emergency_priority_violations,
    computationTime: result.runtime_ms,
  }));

  const recommended = winners?.bestOverall.length === 1 ? winners.bestOverall[0] : null;
  const recommendedAircraft = recommended
    ? prioritizedAircraft.find((aircraft) => aircraft.aircraft_id === recommended.sequence[0])
    : null;

  return (
    <ResearchAppLayout subtitle="Phase 4 — Four-Model Evaluation & Comparison">
      <div className="space-y-6 max-w-7xl mx-auto">
        <PipelineStepper currentStep={7} />

        {/* Header section */}
        <section className="flex flex-wrap items-end justify-between gap-4 bg-card/60 backdrop-blur border border-border/80 rounded-xl p-6 shadow-sm">
          <div>
            <div className="flex items-center gap-2 text-primary font-semibold text-sm mb-1">
              <BarChart3 className="w-4 h-4 text-emerald-400" />
                <span>Module 4 • Comprehensive Model Evaluation</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight">Compare Four Runway Sequencing Models</h2>
            <p className="mt-1 text-sm text-muted-foreground max-w-2xl">
              Run FCFS, Greedy, Genetic Algorithm, and QUBO on the same scenario, then compare delay,
              throughput, priority adherence, feasibility, and runtime in one evaluation workspace.
              FCFS is the arrival-time baseline; GA and QUBO optimize TOPSIS rank while preserving schedule constraints.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={handleRunEvaluation}
              disabled={!currentScenario || isEvaluating}
              className="gap-1.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {isEvaluating ? "Analyzing Models..." : comparisonResults.length > 0 ? "Re-run Four Models" : "Run Four Models"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCSV}
              disabled={comparisonResults.length === 0}
              className="gap-1.5 text-xs"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportJSON}
              disabled={comparisonResults.length === 0}
              className="gap-1.5 text-xs"
            >
              <Download className="w-3.5 h-3.5 text-blue-400" />
              Export JSON
            </Button>
            <Button
              size="sm"
              onClick={handleRunMonteCarlo}
              disabled={comparisonResults.length === 0 || isSimulating}
              className="gap-1.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {isSimulating ? "Running Realizations..." : "Run Monte Carlo Stress Test"}
            </Button>
          </div>
        </section>

        {isEvaluating && (
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="flex items-center gap-4 py-5">
              <div className="h-9 w-9 rounded-full border-2 border-primary/30 border-t-primary animate-spin shrink-0" />
              <div className="space-y-1 flex-1">
                <p className="text-sm font-semibold">Analyzing scenario</p>
                <p className="text-xs text-muted-foreground">{evaluationStage}</p>
                <div className="h-1.5 w-full max-w-md rounded-full bg-primary/15 overflow-hidden">
                  <div className="h-full w-2/3 rounded-full bg-primary animate-pulse" />
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Empty state check */}
        {comparisonResults.length === 0 ? (
          <Card className="glass-panel-dark border-white/10">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 py-8">
              <div>
                <p className="text-sm font-semibold">Evaluation awaiting sequencing runs</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Run all four models above after completing scenario generation, fuzzy scoring, and TOPSIS ranking.
                </p>
              </div>
              <Button onClick={handleRunEvaluation} disabled={!currentScenario || isEvaluating}>
                <Play className="mr-2 h-4 w-4 fill-current" />
                Start Evaluation
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {/* Top Leaderboard / Winner Highlights */}
            {winners && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="glass-panel-dark border-emerald-500/30 bg-emerald-500/5 relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-3 opacity-15">
                    <Award className="w-16 h-16 text-emerald-400" />
                  </div>
                  <CardHeader className="pb-1">
                    <span className="text-[11px] text-emerald-400 font-semibold uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles className="w-3 h-3" /> Best Feasible Objective
                    </span>
                  </CardHeader>
                  <CardContent>
                    <div className="text-xl font-bold font-mono text-foreground flex items-center gap-2">
                      {winners.bestOverall.map((result) => result.method).join(", ")}
                      <Badge className="bg-emerald-500/20 text-emerald-400 text-[10px]">{winners.bestOverall.length > 1 ? "Tie" : "Best"}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Composite objective: <strong className="text-foreground">{winners.bestOverall[0].objective_value.toFixed(3)}</strong>
                    </p>
                  </CardContent>
                </Card>

                <Card className="glass-panel-dark border-blue-500/30 bg-blue-500/5 relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-3 opacity-15">
                    <TrendingDown className="w-16 h-16 text-blue-400" />
                  </div>
                  <CardHeader className="pb-1">
                    <span className="text-[11px] text-blue-400 font-semibold uppercase tracking-wider flex items-center gap-1.5">
                      <Clock className="w-3 h-3" /> Minimum Delay
                    </span>
                  </CardHeader>
                  <CardContent>
                    <div className="text-xl font-bold font-mono text-foreground flex items-center gap-2">
                      {winners.lowestDelay.map((result) => result.method).join(", ")}{winners.lowestDelay.length > 1 ? " (tie)" : ""}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Total Delay: <strong className="text-blue-400">{winners.lowestDelay[0].total_delay.toFixed(3)} min</strong>
                    </p>
                  </CardContent>
                </Card>

                <Card className="glass-panel-dark border-violet-500/30 bg-violet-500/5 relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-3 opacity-15">
                    <Compass className="w-16 h-16 text-violet-400" />
                  </div>
                  <CardHeader className="pb-1">
                    <span className="text-[11px] text-violet-400 font-semibold uppercase tracking-wider flex items-center gap-1.5">
                      <Compass className="w-3 h-3" /> Highest Priority Alignment
                    </span>
                  </CardHeader>
                  <CardContent>
                    <div className="text-xl font-bold font-mono text-foreground flex items-center gap-2">
                      {winners.highestPriority.map((result) => result.method).join(", ")}{winners.highestPriority.length > 1 ? " (tie)" : ""}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Concordance: <strong className="text-violet-400">{winners.highestPriority[0].priority_satisfaction.toFixed(0)}%</strong>
                    </p>
                  </CardContent>
                </Card>

                <Card className="glass-panel-dark border-amber-500/30 bg-amber-500/5 relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-3 opacity-15">
                    <Zap className="w-16 h-16 text-amber-400" />
                  </div>
                  <CardHeader className="pb-1">
                    <span className="text-[11px] text-amber-400 font-semibold uppercase tracking-wider flex items-center gap-1.5">
                      <Zap className="w-3 h-3" /> Fastest Solver
                    </span>
                  </CardHeader>
                  <CardContent>
                    <div className="text-xl font-bold font-mono text-foreground flex items-center gap-2">
                      {winners.fastest.map((result) => result.method).join(", ")}{winners.fastest.length > 1 ? " (tie)" : ""}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Execution: <strong className="text-amber-400">{winners.fastest[0].runtime_ms.toFixed(2)} ms</strong>
                    </p>
                  </CardContent>
                </Card>
              </div>
            )}

            {recommended && (
              <Card className="glass-panel-dark border-emerald-500/30 bg-emerald-500/5">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <CardTitle className="text-base flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        Human-in-the-Loop Review
                      </CardTitle>
                      <CardDescription>
                        Recommended sequence from the four-model comparison. The controller makes the final decision.
                      </CardDescription>
                    </div>
                    <Badge className="bg-emerald-500/20 text-emerald-400">
                      Recommended: {recommended.method}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-lg border border-white/10 bg-background/30 p-4">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">Recommended sequence</p>
                    <p className="mt-2 font-mono text-sm font-semibold break-words">
                      {recommended.sequence.join(" → ")}
                    </p>
                  </div>
                  <div>
                    <p className="mb-2 text-xs font-semibold text-foreground">Reasons</p>
                    <ul className="grid gap-1.5 text-xs text-muted-foreground md:grid-cols-2">
                      <li>• {recommendedAircraft?.aircraft_id ?? recommended.sequence[0]} is first under the selected objective.</li>
                      <li>• {recommended.feasible ? "Runway separation and ETA constraints are satisfied." : "Constraint violations require controller review."}</li>
                      <li>• Priority adherence: {recommended.priority_satisfaction.toFixed(1)}%.</li>
                      <li>• Average delay: {recommended.average_delay.toFixed(2)} minutes.</li>
                    </ul>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => {
                        if (!humanReviewState) {
                          toast.info("Opening the recommended sequence for controller review");
                          return;
                        }
                        acceptHumanReview("Approved from model evaluation");
                      }}
                      disabled={!humanReviewState}
                      className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-500"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </Button>
                    <Button asChild size="sm" variant="outline" className="gap-1.5">
                      <Link to="/research/review">Modify</Link>
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => rejectHumanReview("Rejected from model evaluation")}
                      disabled={!humanReviewState}
                    >
                      Reject
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {winners && winners.bestOverall.length > 1 && (
              <Card className="glass-panel-dark border-amber-400/30 bg-amber-400/5">
                <CardHeader>
                  <CardTitle className="text-base">No unique best model</CardTitle>
                  <CardDescription>
                    {winners.bestOverall.map((result) => result.method).join(", ")} tie on the best feasible composite objective ({winners.bestOverall[0].objective_value.toFixed(3)}). Review their sequences and metrics before choosing one.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button asChild size="sm" variant="outline"><Link to="/research/review">Open Controller Review</Link></Button>
                </CardContent>
              </Card>
            )}

            {comparisonResults.length > 0 && !winners && (
              <Card className="border-destructive/40 bg-destructive/5">
                <CardHeader>
                  <CardTitle className="text-base text-destructive">No feasible sequence to recommend</CardTitle>
                  <CardDescription>
                    Every evaluated method has schedule constraint violations. Review the violation details and rerun or modify the sequence before approval.
                  </CardDescription>
                </CardHeader>
              </Card>
            )}

            <Card className="glass-panel-dark border-white/10">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Phase 7 • Final Performance Evaluation</CardTitle>
                <CardDescription>
                  Compare actual results from FCFS, Greedy, GA, and QUBO, all evaluated against the current scenario.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {hasCompleteFourModelResults ? <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-muted/40">
                      <TableRow>
                        <TableHead>Method</TableHead>
                        <TableHead className="text-right">Avg Delay (min)</TableHead>
                        <TableHead className="text-right">Emergency Response (min)</TableHead>
                        <TableHead className="text-right">Schedule Violations</TableHead>
                        <TableHead className="text-right">Emergency Priority Violations</TableHead>
                        <TableHead className="text-right">Priority Inversions</TableHead>
                        <TableHead className="text-right">Computation Time (ms)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {comparisonResults.map((result) => (
                        <TableRow key={`metrics-${result.method}`}>
                          <TableCell className="font-semibold">{result.method}</TableCell>
                          <TableCell className="text-right font-mono">{result.average_delay.toFixed(2)}</TableCell>
                          <TableCell className="text-right font-mono">{emergencyResponse(result)?.toFixed(2) ?? "N/A"}</TableCell>
                          <TableCell className="text-right font-mono">{result.constraint_violations}</TableCell>
                          <TableCell className="text-right font-mono">{result.emergency_priority_violations}</TableCell>
                          <TableCell className="text-right font-mono">{result.priority_order_cost}</TableCell>
                          <TableCell className="text-right font-mono">{result.runtime_ms.toFixed(2)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <p className="px-4 py-3 text-[11px] text-muted-foreground">
                  Emergency response is the scheduled service time of the first declared emergency (level 7+) from simulation time zero. Emergency priority violations count ready normal aircraft placed before an emergency; TOPSIS inversions count aircraft pairs out of rank order. Schedule violations count physical and sequence feasibility failures. Runtime is measured in milliseconds.
                </p>
                </> : <div className="px-6 py-10 text-center text-sm text-muted-foreground">
                  Run all four models on the current scenario to populate the final comparison.
                  <Button size="sm" className="ml-3" onClick={handleRunEvaluation} disabled={!currentScenario || isEvaluating}>
                    {isEvaluating ? "Evaluating…" : "Run Four Models"}
                  </Button>
                </div>}
              </CardContent>
            </Card>

            <section aria-labelledby="performance-charts-title" className="space-y-3">
              <div>
                <h3 id="performance-charts-title" className="text-base font-semibold">Performance Metric Comparisons</h3>
                <p className="text-xs text-muted-foreground">Each chart uses the measured result for the same current scenario, including TOPSIS priority inversions.</p>
              </div>
              {!hasCompleteFourModelResults ? (
                <Card className="glass-panel-dark border-white/10">
                  <CardContent className="py-8 text-center text-sm text-muted-foreground">
                    The four charts will appear after FCFS, Greedy, GA, and QUBO have all completed.
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {[
                    { title: "Average Delay", dataKey: "averageDelay", unit: "min", color: "#818cf8", integer: false },
                    { title: "Emergency Response Time", dataKey: "emergencyResponse", unit: "min", color: "#38bdf8", integer: false },
                    { title: "Schedule Constraint Violations", dataKey: "safetyViolations", unit: "violations", color: "#34d399", integer: true },
                    { title: "TOPSIS Priority Inversions", dataKey: "priorityInversions", unit: "inversions", color: "#a78bfa", integer: true },
                    { title: "Emergency Priority Violations", dataKey: "emergencyPriorityViolations", unit: "violations", color: "#fb7185", integer: true },
                    { title: "Computation Time", dataKey: "computationTime", unit: "ms", color: "#f59e0b", integer: false },
                  ].map((chart) => (
                    <Card key={chart.dataKey} className="glass-panel-dark border-white/10">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm">{chart.title}</CardTitle>
                        <CardDescription>Lower values indicate less {chart.title.toLowerCase()}.</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="h-64 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={performanceChartData} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                              <XAxis dataKey="method" stroke="#888" fontSize={11} />
                              <YAxis allowDecimals={!chart.integer} stroke="#888" fontSize={10} />
                              <Tooltip
                                formatter={(value: number | null) => value == null ? ["N/A", chart.title] : [`${value.toFixed(chart.integer ? 0 : 2)} ${chart.unit}`, chart.title]}
                                contentStyle={{ backgroundColor: "#1e1e2d", borderColor: "#444", borderRadius: 8, fontSize: 11 }}
                              />
                              <Bar dataKey={chart.dataKey} name={chart.title} fill={chart.color} radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                        {chart.dataKey === "emergencyResponse" && prioritizedAircraft.every((aircraft) => !isDeclaredEmergency(aircraft)) && (
                          <p className="text-[11px] text-muted-foreground text-center">N/A: this scenario has no emergency aircraft.</p>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </section>

            {hasCompleteFourModelResults && (
              <Card className="glass-panel-dark border-white/10">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Sequences Actually Evaluated</CardTitle>
                  <CardDescription>Returned sequences and metrics from each method’s run on this scenario.</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader className="bg-muted/40">
                        <TableRow>
                          <TableHead>Method</TableHead>
                          <TableHead>Sequence returned</TableHead>
                          <TableHead className="text-right">TOPSIS adherence</TableHead>
                          <TableHead className="text-right">Priority inversions</TableHead>
                          <TableHead className="text-right">Feasible</TableHead>
                          <TableHead className="text-right">Runtime (ms)</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {comparisonResults.map((result) => (
                          <TableRow key={`trace-${result.method}`}>
                            <TableCell className="font-semibold">{result.method}</TableCell>
                            <TableCell className="font-mono text-xs whitespace-nowrap">{result.sequence.join(" → ")}</TableCell>
                            <TableCell className="text-right font-mono">{result.priority_satisfaction.toFixed(1)}%</TableCell>
                            <TableCell className="text-right font-mono">{result.priority_order_cost}</TableCell>
                            <TableCell className="text-right">{result.feasible ? "Yes" : "No"}</TableCell>
                            <TableCell className="text-right font-mono">{result.runtime_ms.toFixed(2)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Interactive Visualizations Container */}
            <Card className="glass-panel-dark border-white/10">
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <CardHeader className="pb-3 border-b border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <TabsList className="bg-black/30">
                      <TabsTrigger value="barchart" className="text-xs gap-1.5">
                        <BarChart3 className="w-3.5 h-3.5" /> Delay & Makespan Comparison
                      </TabsTrigger>
                      <TabsTrigger value="radar" className="text-xs gap-1.5">
                        <RadarIcon className="w-3.5 h-3.5" /> Multi-Criteria Radar
                      </TabsTrigger>
                      <TabsTrigger value="uncertainty" className="text-xs gap-1.5">
                        <Gauge className="w-3.5 h-3.5" /> Monte Carlo Uncertainty
                      </TabsTrigger>
                      <TabsTrigger value="timeline" className="text-xs gap-1.5">
                        <CalendarClock className="w-3.5 h-3.5" /> Runway Slot Visualizer
                      </TabsTrigger>
                    </TabsList>

                    <Badge variant="outline" className="text-xs font-mono">
                      {comparisonResults.length} Models Evaluated
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="pt-6">
                  {/* Visualization 1: Delay & Makespan Bar Chart */}
                  <TabsContent value="barchart" className="m-0 space-y-4">
                    <div className="h-80 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={barChartData} margin={{ top: 20, right: 30, left: 10, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                          <XAxis dataKey="name" stroke="#888" fontSize={12} />
                          <YAxis stroke="#888" fontSize={12} label={{ value: "Minutes", angle: -90, position: "insideLeft" }} />
                          <Tooltip contentStyle={{ backgroundColor: "#1e1e2d", borderColor: "#444", borderRadius: 8, fontSize: 12 }} />
                          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
                          <Bar dataKey="Total Delay (min)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="Avg Delay (min)" fill="#818cf8" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="Makespan (min)" fill="#34d399" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <p className="text-[11px] text-muted-foreground text-center">
                      Lower values indicate superior delay mitigation and tighter runway occupancy compactness.
                    </p>
                  </TabsContent>

                  {/* Visualization 2: Multi-Criteria Radar Chart */}
                  <TabsContent value="radar" className="m-0 space-y-4">
                    <div className="h-80 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <RadarChart data={radarData} outerRadius={110}>
                          <PolarGrid stroke="#444" />
                          <PolarAngleAxis dataKey="dimension" stroke="#aaa" fontSize={11} />
                          <PolarRadiusAxis angle={30} domain={[0, 100]} stroke="#666" fontSize={10} />
                          <Tooltip contentStyle={{ backgroundColor: "#1e1e2d", borderColor: "#444", borderRadius: 8, fontSize: 12 }} />
                          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
                          {comparisonResults.map((r, i) => {
                            const colors = ["#38bdf8", "#34d399", "#a78bfa", "#f59e0b", "#ec4899"];
                            const color = colors[i % colors.length];
                            return (
                              <Radar
                                key={r.method}
                                name={r.method}
                                dataKey={r.method}
                                stroke={color}
                                fill={color}
                                fillOpacity={0.2}
                              />
                            );
                          })}
                        </RadarChart>
                      </ResponsiveContainer>
                    </div>
                    <p className="text-[11px] text-muted-foreground text-center">
                      Normalized 0–100 multi-attribute trade-off analysis. Larger surface area represents balanced performance superiority.
                    </p>
                  </TabsContent>

                  {/* Visualization 3: Monte Carlo Uncertainty Realizations */}
                  <TabsContent value="uncertainty" className="m-0 space-y-4">
                    {monteCarloResults.length === 0 ? (
                      <div className="text-center py-12 space-y-3">
                        <Gauge className="w-10 h-10 text-muted-foreground mx-auto opacity-40" />
                        <p className="text-sm font-semibold">No uncertainty stress-test data generated yet</p>
                        <p className="text-xs text-muted-foreground max-w-md mx-auto">
                          Click below to execute 20 synthetic Monte Carlo realizations testing schedule robustness against stochastic flight arrival delays.
                        </p>
                        <Button
                          onClick={handleRunMonteCarlo}
                          disabled={isSimulating}
                          className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground text-xs"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          Run 20 Realizations Test
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-6">
                        <div className="h-72 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={monteCarloResults.map((m) => ({
                                method: m.method,
                                "Mean Delay (min)": m.mean_delay,
                                "Worst-Case Delay (min)": m.worst_delay,
                                "Std Deviation (min)": m.std_delay,
                                "Violation Rate (%)": m.violation_rate,
                              }))}
                              margin={{ top: 20, right: 30, left: 10, bottom: 5 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                              <XAxis dataKey="method" stroke="#888" fontSize={12} />
                              <YAxis stroke="#888" fontSize={12} label={{ value: "Delay (min)", angle: -90, position: "insideLeft" }} />
                              <Tooltip contentStyle={{ backgroundColor: "#1e1e2d", borderColor: "#444", borderRadius: 8, fontSize: 12 }} />
                              <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
                              <Bar dataKey="Mean Delay (min)" fill="#818cf8" radius={[4, 4, 0, 0]} />
                              <Bar dataKey="Worst-Case Delay (min)" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                              <Bar dataKey="Std Deviation (min)" fill="#fbbf24" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>

                        {/* Summary Table of Monte Carlo results */}
                        <div className="overflow-x-auto rounded-lg border border-white/10">
                          <Table>
                            <TableHeader className="bg-muted/40">
                              <TableRow>
                                <TableHead>Method</TableHead>
                                <TableHead className="text-right">Expected Mean Delay</TableHead>
                                <TableHead className="text-right">Delay Std Dev (σ)</TableHead>
                                <TableHead className="text-right">Worst-Case Delay</TableHead>
                                <TableHead className="text-right">Mean Makespan</TableHead>
                                <TableHead className="text-right">Violation Probability</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {monteCarloResults.map((mc) => (
                                <TableRow key={mc.method}>
                                  <TableCell className="font-bold">{mc.method}</TableCell>
                                  <TableCell className="text-right font-mono font-medium">{mc.mean_delay.toFixed(2)} min</TableCell>
                                  <TableCell className="text-right font-mono text-amber-400">±{mc.std_delay.toFixed(2)} min</TableCell>
                                  <TableCell className="text-right font-mono text-rose-400 font-semibold">{mc.worst_delay.toFixed(2)} min</TableCell>
                                  <TableCell className="text-right font-mono">{mc.mean_makespan.toFixed(2)} min</TableCell>
                                  <TableCell className="text-right font-mono">
                                    <span className={mc.violation_rate > 0 ? "text-destructive font-bold" : "text-emerald-400"}>
                                      {mc.violation_rate}%
                                    </span>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </div>
                    )}
                  </TabsContent>

                  {/* Visualization 4: Runway Slot Timeline Visualizer */}
                  <TabsContent value="timeline" className="m-0 space-y-4">
                    <div className="flex items-center gap-2 pb-2">
                      <span className="text-xs text-muted-foreground">Select Model Sequence:</span>
                      <div className="flex gap-1.5">
                        {comparisonResults.map((r) => (
                          <Button
                            key={r.method}
                            size="sm"
                            variant={selectedTimelineMethod === r.method ? "default" : "outline"}
                            className="text-xs h-7 px-2.5"
                            onClick={() => setSelectedTimelineMethod(r.method)}
                          >
                            {r.method}
                          </Button>
                        ))}
                      </div>
                    </div>

                    {selectedResult?.rows && (
                      <ScheduleGantt
                        rows={selectedResult.rows}
                        title={`${selectedResult.method} Landing Sequence Timeline`}
                      />
                    )}
                  </TabsContent>
                </CardContent>
              </Tabs>
            </Card>

            {/* Master Performance Comparison Table */}
            <Card className="glass-panel-dark border-white/10">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center justify-between">
                  <span>Comprehensive Method Scorecard</span>
                  <Badge variant="outline" className="text-xs">
                    Reference: FCFS
                  </Badge>
                </CardTitle>
                <CardDescription>
                  Direct quantitative benchmark across all evaluated algorithms on scenario {currentScenario?.scenario_id}.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-muted/40">
                      <TableRow>
                        <TableHead className="font-semibold">Model / Algorithm</TableHead>
                        <TableHead>Feasible</TableHead>
                        <TableHead className="text-right">Total Delay (min)</TableHead>
                        <TableHead className="text-right">Improvement vs FCFS</TableHead>
                        <TableHead className="text-right">Avg Delay (min)</TableHead>
                        <TableHead className="text-right">Max Delay (min)</TableHead>
                        <TableHead className="text-right">Priority Concordance</TableHead>
                        <TableHead className="text-right">Makespan (min)</TableHead>
                        <TableHead className="text-right">Stability vs FCFS</TableHead>
                        <TableHead className="text-right">Runtime (ms)</TableHead>
                        <TableHead className="text-right">Composite Objective</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {comparisonResults.map((result) => {
                        const isRef = result.method === "FCFS";
                        const refDelay = reference?.total_delay ?? 1;
                        const deltaPct = refDelay > 0
                          ? (((refDelay - result.total_delay) / refDelay) * 100).toFixed(1)
                          : "0.0";
                        const isPositive = Number(deltaPct) >= 0;

                        return (
                          <TableRow key={result.method}>
                            <TableCell className="font-bold flex items-center gap-2">
                              {result.method}
                              {result.method === "HUMAN_ADJUSTED" && (
                                <Badge className="bg-emerald-500/20 text-emerald-400 text-[10px] px-1.5 py-0">Human</Badge>
                              )}
                              {winners?.bestOverall.some((leader) => result.method === leader.method) && (
                                <Badge className="bg-amber-500/20 text-amber-400 text-[10px] px-1.5 py-0">{winners.bestOverall.length > 1 ? "Tied Best" : "Best"}</Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={result.feasible ? "text-emerald-400 border-emerald-400/30" : "text-destructive border-destructive/30"}
                              >
                                {result.feasible ? "Yes" : "No"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right font-mono font-bold text-foreground">
                              {result.total_delay.toFixed(2)}
                            </TableCell>
                            <TableCell className="text-right font-mono">
                              {isRef ? (
                                <span className="text-muted-foreground text-xs">Reference (0%)</span>
                              ) : (
                                <span className={isPositive ? "text-emerald-400 font-semibold" : "text-amber-400 font-semibold"}>
                                  {isPositive ? `+${deltaPct}%` : `${deltaPct}%`}
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="text-right font-mono text-muted-foreground">{result.average_delay.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-mono text-muted-foreground">{result.max_delay.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-mono font-semibold text-primary">
                              {result.priority_satisfaction.toFixed(1)}%
                            </TableCell>
                            <TableCell className="text-right font-mono text-muted-foreground">{result.makespan.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-mono text-muted-foreground">
                              {result.schedule_stability ? `Δ ${result.schedule_stability.toFixed(1)} slots` : "0 (ref)"}
                            </TableCell>
                            <TableCell className="text-right font-mono text-muted-foreground">{result.runtime_ms.toFixed(1)} ms</TableCell>
                            <TableCell className="text-right font-mono font-medium">{result.objective_value.toFixed(2)}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            {/* Research Conclusion summary card */}
            <Card className="glass-panel-dark border-white/10">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  Synthesis & Research Findings
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground leading-relaxed space-y-2">
                <p>
                  • <strong>Optimization Gain:</strong> Metaheuristic (Genetic Algorithm) and Quantum-Inspired (QUBO)
                  consistently reorder flights to minimize urgency-weighted delay compared to baseline FCFS scheduling,
                  demonstrating substantial improvements under operational congestion.
                </p>
                <p>
                  • <strong>Priority Preservation:</strong> TOPSIS-guided fuzzy weights allow algorithms to balance
                  low-fuel emergencies without causing runway slot starvation for standard scheduled arrivals.
                </p>
                <p>
                  • <strong>Human-in-the-Loop Integrity:</strong> Supervisory review provides safety compliance and
                  real-time situational override while automatically quantifying the exact operational trade-offs of manual interventions.
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </ResearchAppLayout>
  );
}
