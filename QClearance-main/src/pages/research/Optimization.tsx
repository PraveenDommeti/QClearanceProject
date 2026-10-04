import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Atom,
  BarChart3,
  CalendarClock,
  Cpu,
  Dna,
  Lock,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  TrendingDown,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import ResearchAppLayout from "@/components/ResearchAppLayout";
import PipelineStepper from "@/components/research/PipelineStepper";
import ScheduleGantt from "@/components/research/ScheduleGantt";
import { useResearch } from "@/contexts/ResearchPipelineContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function Optimization() {
  const {
    currentScenario,
    approvedBaseline,
    optimizationResults,
    runOptimizers,
    evaluationReady,
    gaOptions,
    setGaOptions,
    gaConvergenceHistory,
    quboDetails,
  } = useResearch();

  const [activeTab, setActiveTab] = useState<string>("comparison");
  const [showConfig, setShowConfig] = useState<boolean>(false);
  const [selectedMethod, setSelectedMethod] = useState<"GA" | "QUBO">("GA");

  const gaResult = optimizationResults.find((r) => r.method === "GA");
  const quboResult = optimizationResults.find((r) => r.method === "QUBO");
  const selectedResult = optimizationResults.find((r) => r.method === selectedMethod) || optimizationResults[0];

  return (
    <ResearchAppLayout subtitle="Phase 5 — Genetic Algorithm & QUBO Mathematical Optimization">
      <div className="space-y-6 max-w-7xl mx-auto">
        <PipelineStepper currentStep={5} />

        {/* Header section */}
        <section className="flex flex-wrap items-end justify-between gap-4 bg-card/60 backdrop-blur border border-border/80 rounded-xl p-6 shadow-sm">
          <div>
            <div className="flex items-center gap-2 text-primary font-semibold text-sm mb-1">
              <Cpu className="w-4 h-4 text-violet-400" />
              <span>Module 5 • Metaheuristic & Quantum-Inspired Optimization</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight">Genetic Algorithm & QUBO Sequencing</h2>
            <p className="mt-1 text-sm text-muted-foreground max-w-2xl">
              Solves the combinatorial runway sequencing problem globally using permutation-based Genetic Algorithms
              and Quadratic Unconstrained Binary Optimization (QUBO).
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowConfig(!showConfig)}
              className="gap-2 text-xs"
            >
              <Settings className="w-3.5 h-3.5" />
              {showConfig ? "Hide GA Parameters" : "Configure GA"}
            </Button>

            <Button
              onClick={runOptimizers}
              disabled={!approvedBaseline}
              size="lg"
              className="gap-2 bg-gradient-to-r from-violet-600 to-primary hover:opacity-90 font-semibold shadow-md text-white"
            >
              <Play className="h-4 w-4 fill-current" />
              {optimizationResults.length > 0 ? "Re-optimize (GA + QUBO)" : "Run Optimizers (GA + QUBO)"}
            </Button>
          </div>
        </section>

        {/* Lock notice if no approved baseline */}
        {!approvedBaseline ? (
          <Card className="border-amber-500/30 bg-amber-500/5">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 py-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center shrink-0">
                  <Lock className="h-5 w-5 text-amber-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold">Module 5 is awaiting an approved baseline</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Per the specification, Genetic Algorithm and QUBO solvers require an approved baseline (FCFS or Greedy) as their initial seed.
                  </p>
                </div>
              </div>
              <Button asChild variant="secondary" className="gap-2">
                <Link to="/research/sequencing">
                  Review & Approve Baseline
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Approved Initial Solution: <strong className="text-foreground">{approvedBaseline.method}</strong></span>
              <span className="text-muted-foreground">({approvedBaseline.sequence.length} aircraft)</span>
            </div>
            <div className="text-muted-foreground truncate max-w-md hidden md:block">
              Seed: {approvedBaseline.sequence.slice(0, 5).join(" → ")}...
            </div>
          </div>
        )}

        {/* Configurable GA Hyperparameters Card */}
        {showConfig && (
          <Card className="glass-panel-dark border-primary/30">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <Settings className="w-4 h-4 text-primary" />
                Genetic Algorithm Hyperparameters
              </CardTitle>
              <CardDescription>
                Customize population size, mutation rates, and convergence generations.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <Label>Population Size</Label>
                  <span className="font-mono text-muted-foreground">{gaOptions.populationSize}</span>
                </div>
                <Slider
                  min={8}
                  max={64}
                  step={4}
                  value={[gaOptions.populationSize ?? 24]}
                  onValueChange={([val]) => setGaOptions({ populationSize: val })}
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <Label>Generations</Label>
                  <span className="font-mono text-muted-foreground">{gaOptions.generations}</span>
                </div>
                <Slider
                  min={10}
                  max={100}
                  step={5}
                  value={[gaOptions.generations ?? 40]}
                  onValueChange={([val]) => setGaOptions({ generations: val })}
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <Label>Mutation Rate</Label>
                  <span className="font-mono text-muted-foreground">{((gaOptions.mutationRate ?? 0.2) * 100).toFixed(0)}%</span>
                </div>
                <Slider
                  min={0.05}
                  max={0.5}
                  step={0.05}
                  value={[gaOptions.mutationRate ?? 0.2]}
                  onValueChange={([val]) => setGaOptions({ mutationRate: val })}
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <Label>Crossover Rate</Label>
                  <span className="font-mono text-muted-foreground">{((gaOptions.crossoverRate ?? 0.85) * 100).toFixed(0)}%</span>
                </div>
                <Slider
                  min={0.5}
                  max={0.95}
                  step={0.05}
                  value={[gaOptions.crossoverRate ?? 0.85]}
                  onValueChange={([val]) => setGaOptions({ crossoverRate: val })}
                />
              </div>
            </CardContent>
          </Card>
        )}

        {/* Methodology explanation cards */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="glass-panel-dark border-white/10 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-violet-500" />
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Dna className="w-4 h-4 text-violet-400" />
                Permutation Genetic Algorithm (GA)
              </CardTitle>
              <CardDescription>Order Crossover (OX) & Adaptive Mutation</CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground leading-relaxed space-y-1.5">
              <p>
                Maintains a population of chromosome permutations. Employs <strong>Order Crossover (OX)</strong> to preserve sub-sequences without duplicate flights, combined with swap mutation and elitism.
              </p>
              <p className="text-[11px] text-muted-foreground/80 font-mono">
                Population: {gaOptions.populationSize} • Generations: {gaOptions.generations} • Seeded with {approvedBaseline?.method ?? "Baseline"}
              </p>
            </CardContent>
          </Card>

          <Card className="glass-panel-dark border-white/10 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-cyan-500" />
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Atom className="w-4 h-4 text-cyan-400" />
                QUBO Formulation & Solver
              </CardTitle>
              <CardDescription>Quadratic Unconstrained Binary Optimization</CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground leading-relaxed space-y-1.5">
              <p>
                Encodes sequencing as N × N binary decision variables x(i,p) in [0, 1]. Quadratic penalties enforce single-flight assignment and separation, solved via classical Simulated Annealing.
              </p>
              <p className="text-[11px] text-muted-foreground/80 font-mono">
                Variables: {(currentScenario?.aircraft_count ?? 0) ** 2} binary qubits • Solver: {quboDetails?.solverUsed ?? "Simulated Annealing"}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Optimization Results */}
        {optimizationResults.length > 0 && (
          <div className="space-y-6">
            {/* Quick Metrics Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {optimizationResults.map((result) => {
                const baselineDelay = approvedBaseline?.total_delay ?? 1;
                const improvement = baselineDelay > 0
                  ? (((baselineDelay - result.total_delay) / baselineDelay) * 100).toFixed(1)
                  : "0.0";
                const isPositive = Number(improvement) >= 0;

                return (
                  <Card
                    key={result.method}
                    className={`glass-panel-dark transition-all cursor-pointer ${
                      selectedMethod === result.method
                        ? "border-primary/60 ring-1 ring-primary/40"
                        : "border-white/10 hover:border-white/20"
                    }`}
                    onClick={() => setSelectedMethod(result.method as "GA" | "QUBO")}
                  >
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold flex items-center gap-1.5">
                          {result.method === "GA" ? <Dna className="w-4 h-4 text-violet-400" /> : <Atom className="w-4 h-4 text-cyan-400" />}
                          {result.method}
                        </span>
                        <Badge
                          variant="outline"
                          className={isPositive ? "text-emerald-400 border-emerald-400/30" : "text-amber-400 border-amber-400/30"}
                        >
                          {isPositive ? `+${improvement}% vs Base` : `${improvement}% vs Base`}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <p className="text-muted-foreground text-[10px]">Total Delay</p>
                          <p className="text-base font-bold font-mono text-foreground">{result.total_delay.toFixed(1)} <span className="text-xs font-normal">min</span></p>
                        </div>
                        <div>
                          <p className="text-muted-foreground text-[10px]">Priority Score</p>
                          <p className="text-sm font-semibold font-mono text-primary">{result.priority_satisfaction.toFixed(0)}%</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground text-[10px]">Makespan</p>
                          <p className="text-sm font-semibold font-mono text-foreground">{result.makespan.toFixed(1)} min</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground text-[10px]">Runtime</p>
                          <p className="text-sm font-semibold font-mono text-muted-foreground">{result.runtime_ms.toFixed(1)} ms</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}

              {/* QUBO Metadata Card */}
              {quboDetails && (
                <Card className="glass-panel-dark border-white/10">
                  <CardHeader className="pb-2">
                    <span className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">QUBO Energy & Size</span>
                  </CardHeader>
                  <CardContent className="space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Binary Variables:</span>
                      <span className="font-mono font-bold text-foreground">{quboDetails.numVariables} (N²)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Hamiltonian Energy:</span>
                      <span className="font-mono text-cyan-400 font-semibold">{quboDetails.energy.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Solver Engine:</span>
                      <span className="font-mono text-muted-foreground text-[11px] truncate max-w-[120px]">{quboDetails.solverUsed}</span>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* GA Convergence Summary */}
              {gaConvergenceHistory.length > 0 && (
                <Card className="glass-panel-dark border-white/10">
                  <CardHeader className="pb-2">
                    <span className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">GA Evolution Summary</span>
                  </CardHeader>
                  <CardContent className="space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Generations Ran:</span>
                      <span className="font-mono font-bold text-foreground">{gaConvergenceHistory.length}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Initial Fitness:</span>
                      <span className="font-mono text-muted-foreground">{gaConvergenceHistory[0]?.bestFitness.toFixed(1)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Final Best Fitness:</span>
                      <span className="font-mono text-violet-400 font-bold">{gaConvergenceHistory[gaConvergenceHistory.length - 1]?.bestFitness.toFixed(1)}</span>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Live GA Convergence Chart */}
            {gaConvergenceHistory.length > 0 && (
              <Card className="glass-panel-dark border-white/10">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <TrendingDown className="w-4 h-4 text-violet-400" />
                      Genetic Algorithm Convergence Curve
                    </span>
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {gaConvergenceHistory.length} Generations
                    </Badge>
                  </CardTitle>
                  <CardDescription>
                    Tracking Best Fitness and Population Average Fitness over successive reproduction generations.
                  </CardDescription>
                </CardHeader>
                <CardContent className="h-64 pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={gaConvergenceHistory} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="gaBestGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                      <XAxis dataKey="generation" stroke="#888" fontSize={11} label={{ value: "Generation", position: "insideBottom", offset: -2 }} />
                      <YAxis stroke="#888" fontSize={11} domain={["auto", "auto"]} />
                      <Tooltip contentStyle={{ backgroundColor: "#1e1e2d", borderColor: "#444", borderRadius: 8, fontSize: 12 }} />
                      <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
                      <Area type="monotone" dataKey="bestFitness" stroke="#a78bfa" strokeWidth={2} fillOpacity={1} fill="url(#gaBestGradient)" name="Best Fitness" />
                      <Area type="monotone" dataKey="avgFitness" stroke="#38bdf8" strokeWidth={1.5} strokeDasharray="3 3" fill="none" name="Pop. Average" />
                    </AreaChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            )}

            {/* Detailed Tabs */}
            <Card className="glass-panel-dark border-white/10">
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <CardHeader className="pb-3 border-b border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <TabsList className="bg-black/30">
                      <TabsTrigger value="comparison" className="text-xs gap-1.5">
                        <BarChart3 className="w-3.5 h-3.5" /> Full Performance Comparison
                      </TabsTrigger>
                      <TabsTrigger value="timeline" className="text-xs gap-1.5">
                        <CalendarClock className="w-3.5 h-3.5" /> Runway Gantt Timeline
                      </TabsTrigger>
                    </TabsList>

                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">Inspecting:</span>
                      <Badge variant="secondary" className="font-mono text-xs">
                        {selectedResult?.method}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-4">
                  <TabsContent value="comparison" className="m-0 space-y-4">
                    <div className="overflow-x-auto rounded-lg border border-white/10">
                      <Table>
                        <TableHeader className="bg-muted/40">
                          <TableRow>
                            <TableHead className="font-semibold">Method</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Feasible</TableHead>
                            <TableHead className="text-right">Total Delay (min)</TableHead>
                            <TableHead className="text-right">Avg Delay (min)</TableHead>
                            <TableHead className="text-right">Priority Score</TableHead>
                            <TableHead className="text-right">Makespan (min)</TableHead>
                            <TableHead className="text-right">Runtime (ms)</TableHead>
                            <TableHead className="text-right">Violations</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {/* Baseline Reference row */}
                          {approvedBaseline && (
                            <TableRow className="bg-muted/20 opacity-80">
                              <TableCell className="font-semibold">{approvedBaseline.method} (Baseline)</TableCell>
                              <TableCell><Badge variant="outline" className="text-[10px]">Reference</Badge></TableCell>
                              <TableCell><Badge variant="outline" className="text-[10px] text-emerald-400">Yes</Badge></TableCell>
                              <TableCell className="text-right font-mono">{approvedBaseline.total_delay.toFixed(2)}</TableCell>
                              <TableCell className="text-right font-mono">{approvedBaseline.average_delay.toFixed(2)}</TableCell>
                              <TableCell className="text-right font-mono">{approvedBaseline.priority_satisfaction.toFixed(1)}%</TableCell>
                              <TableCell className="text-right font-mono">{approvedBaseline.makespan.toFixed(2)}</TableCell>
                              <TableCell className="text-right font-mono">{approvedBaseline.runtime_ms.toFixed(1)} ms</TableCell>
                              <TableCell className="text-right font-mono">0</TableCell>
                            </TableRow>
                          )}

                          {optimizationResults.map((result) => (
                            <TableRow key={result.method} className={selectedMethod === result.method ? "bg-white/[0.04]" : ""}>
                              <TableCell className="font-bold flex items-center gap-2">
                                {result.method === "GA" ? <Dna className="w-3.5 h-3.5 text-violet-400" /> : <Atom className="w-3.5 h-3.5 text-cyan-400" />}
                                {result.method}
                              </TableCell>
                              <TableCell>
                                <Badge variant="secondary" className="text-[10px]">
                                  {result.method === "GA" ? "Genetic Permutation" : "Quantum-Inspired QUBO"}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className={result.feasible ? "text-emerald-400 border-emerald-400/30" : "text-destructive"}>
                                  {result.feasible ? "Yes" : "No"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right font-mono font-medium text-emerald-400">{result.total_delay.toFixed(2)}</TableCell>
                              <TableCell className="text-right font-mono">{result.average_delay.toFixed(2)}</TableCell>
                              <TableCell className="text-right font-mono font-semibold text-primary">{result.priority_satisfaction.toFixed(1)}%</TableCell>
                              <TableCell className="text-right font-mono">{result.makespan.toFixed(2)}</TableCell>
                              <TableCell className="text-right font-mono text-muted-foreground">{result.runtime_ms.toFixed(1)} ms</TableCell>
                              <TableCell className="text-right font-mono">{result.constraint_violations}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>

                  <TabsContent value="timeline" className="m-0 space-y-4">
                    {selectedResult?.rows && (
                      <ScheduleGantt
                        rows={selectedResult.rows}
                        title={`${selectedResult.method} Landing Timeline`}
                      />
                    )}
                  </TabsContent>
                </CardContent>
              </Tabs>
            </Card>

            {/* Bottom Next Action Navigation */}
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-card/60 border border-border">
              <div>
                <p className="text-sm font-semibold">Proceed to Module 6: Human-in-the-Loop Review</p>
                <p className="text-xs text-muted-foreground">
                  The instructor / controller can inspect the proposed optimized sequence, reorder flights manually, and approve the final landing order.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <Button asChild className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-sm">
                  <Link to="/research/review">
                    Continue to Human Review
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ResearchAppLayout>
  );
}
