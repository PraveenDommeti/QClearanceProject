import ResearchAppLayout from "@/components/ResearchAppLayout";
import PipelineStepper from "@/components/research/PipelineStepper";
import ScheduleGantt from "@/components/research/ScheduleGantt";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useResearch } from "@/contexts/ResearchPipelineContext";
import {
    Award,
    BarChart3,
    CalendarClock,
    Clock,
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
import { useMemo, useState } from "react";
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

export default function Evaluation() {
  const {
    currentScenario,
    baselineResults,
    optimizationResults,
    humanAdjustedResult,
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

  // Determine top-performing models across different criteria
  const winners = useMemo(() => {
    if (allEvaluationResults.length === 0) return null;

    const feasible = allEvaluationResults.filter((r) => r.feasible);
    const pool = feasible.length > 0 ? feasible : allEvaluationResults;

    const lowestDelay = [...pool].sort((a, b) => a.total_delay - b.total_delay)[0];
    const highestPriority = [...pool].sort((a, b) => b.priority_satisfaction - a.priority_satisfaction)[0];
    const shortestMakespan = [...pool].sort((a, b) => a.makespan - b.makespan)[0];
    const fastest = [...allEvaluationResults].sort((a, b) => a.runtime_ms - b.runtime_ms)[0];
    const bestOverall = [...pool].sort((a, b) => a.objective_value - b.objective_value)[0];

    return { lowestDelay, highestPriority, shortestMakespan, fastest, bestOverall };
  }, [allEvaluationResults]);

  // Format data for Recharts Bar Chart
  const barChartData = useMemo(() => {
    return allEvaluationResults.map((r) => ({
      name: r.method,
      "Total Delay (min)": Number(r.total_delay.toFixed(1)),
      "Avg Delay (min)": Number(r.average_delay.toFixed(1)),
      "Makespan (min)": Number(r.makespan.toFixed(1)),
      "Priority (%)": Number(r.priority_satisfaction.toFixed(0)),
      runtime_ms: r.runtime_ms,
    }));
  }, [allEvaluationResults]);

  // Format data for Recharts Radar Chart (Normalized scores 0-100)
  const radarData = useMemo(() => {
    if (allEvaluationResults.length === 0) return [];

    const maxDelay = Math.max(...allEvaluationResults.map((r) => r.total_delay), 1);
    const maxMakespan = Math.max(...allEvaluationResults.map((r) => r.makespan), 1);
    const maxRuntime = Math.max(...allEvaluationResults.map((r) => r.runtime_ms), 1);

    const dimensions = [
      { key: "delayEfficiency", label: "Delay Efficiency" },
      { key: "priorityAdherence", label: "Priority Adherence" },
      { key: "throughputSpeed", label: "Makespan Compactness" },
      { key: "safetyFeasibility", label: "Feasibility Score" },
      { key: "algorithmSpeed", label: "Runtime Efficiency" },
    ];

    return dimensions.map(({ label, key }) => {
      const point: Record<string, string | number> = { dimension: label };
      allEvaluationResults.forEach((r) => {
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
  }, [allEvaluationResults]);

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
    if (allEvaluationResults.length === 0) return;
    const headers = [
      "Method",
      "Feasible",
      "Total Delay (min)",
      "Avg Delay (min)",
      "Max Delay (min)",
      "Priority Satisfaction (%)",
      "Makespan (min)",
      "Violations",
      "Runtime (ms)",
      "Objective Value",
    ];
    const rows = allEvaluationResults.map((r) => [
      r.method,
      r.feasible ? "Yes" : "No",
      r.total_delay.toFixed(2),
      r.average_delay.toFixed(2),
      r.max_delay.toFixed(2),
      r.priority_satisfaction.toFixed(1),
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
    if (allEvaluationResults.length === 0) return;
    const dataStr =
      "data:text/json;charset=utf-8," +
      encodeURIComponent(
        JSON.stringify(
          {
            scenario: currentScenario,
            evaluationDate: new Date().toISOString(),
            models: allEvaluationResults,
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
    allEvaluationResults.find((r) => r.method === selectedTimelineMethod) ||
    allEvaluationResults[0];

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
              {isEvaluating ? "Analyzing Models..." : allEvaluationResults.length > 0 ? "Re-run Four Models" : "Run Four Models"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCSV}
              disabled={allEvaluationResults.length === 0}
              className="gap-1.5 text-xs"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportJSON}
              disabled={allEvaluationResults.length === 0}
              className="gap-1.5 text-xs"
            >
              <Download className="w-3.5 h-3.5 text-blue-400" />
              Export JSON
            </Button>
            <Button
              size="sm"
              onClick={handleRunMonteCarlo}
              disabled={allEvaluationResults.length === 0 || isSimulating}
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
        {allEvaluationResults.length === 0 ? (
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
                      <Sparkles className="w-3 h-3" /> Best Overall Model
                    </span>
                  </CardHeader>
                  <CardContent>
                    <div className="text-xl font-bold font-mono text-foreground flex items-center gap-2">
                      {winners.bestOverall.method}
                      <Badge className="bg-emerald-500/20 text-emerald-400 text-[10px]">Leader</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Objective Score: <strong className="text-foreground">{winners.bestOverall.objective_value.toFixed(1)}</strong>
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
                      {winners.lowestDelay.method}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Total Delay: <strong className="text-blue-400">{winners.lowestDelay.total_delay.toFixed(1)} min</strong>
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
                      {winners.highestPriority.method}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Concordance: <strong className="text-violet-400">{winners.highestPriority.priority_satisfaction.toFixed(0)}%</strong>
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
                      {winners.fastest.method}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Execution: <strong className="text-amber-400">{winners.fastest.runtime_ms.toFixed(1)} ms</strong>
                    </p>
                  </CardContent>
                </Card>
              </div>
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
                      {allEvaluationResults.length} Models Evaluated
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
                          {allEvaluationResults.map((r, i) => {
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
                        {allEvaluationResults.map((r) => (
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
                      {allEvaluationResults.map((result) => {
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
                              {result.method === winners?.bestOverall.method && (
                                <Badge className="bg-amber-500/20 text-amber-400 text-[10px] px-1.5 py-0">★ Best</Badge>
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
