import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Clock,
  ListOrdered,
  Play,
  ShieldAlert,
  Zap,
} from "lucide-react";
import ResearchAppLayout from "@/components/ResearchAppLayout";
import PipelineStepper from "@/components/research/PipelineStepper";
import ScheduleGantt from "@/components/research/ScheduleGantt";
import { useResearch } from "@/contexts/ResearchPipelineContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function Sequencing() {
  const {
    currentScenario,
    topsisStatus,
    baselineResults,
    optimizationResults,
    approvedBaseline,
    approveBaseline,
    runBaselineComparison,
  } = useResearch();

  const [activeTab, setActiveTab] = useState<string>("comparison");
  const [selectedMethod, setSelectedMethod] = useState<"FCFS" | "GREEDY">("GREEDY");

  const canRun = Boolean(
    currentScenario &&
    topsisStatus === "done" &&
    currentScenario.runways.some((runway) => runway.status === "AVAILABLE")
  );

  const selectedResult = baselineResults.find((r) => r.method === selectedMethod) || baselineResults[0];

  return (
    <ResearchAppLayout subtitle="Phase 4 — FCFS and Greedy Baseline Schedulers">
      <div className="space-y-6 max-w-7xl mx-auto">
        <PipelineStepper currentStep={4} />

        {/* Header section */}
        <section className="flex flex-wrap items-end justify-between gap-4 bg-card/60 backdrop-blur border border-border/80 rounded-xl p-6 shadow-sm">
          <div>
            <div className="flex items-center gap-2 text-primary font-semibold text-sm mb-1">
              <ListOrdered className="w-4 h-4" />
              <span>Module 4 • Baseline Sequencing</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight">Runway Slot Baseline Schedulers</h2>
            <p className="mt-1 text-sm text-muted-foreground max-w-2xl">
              Generates foundational sequences using First-Come First-Served (FCFS) and Urgency-Aware Greedy dispatch.
              These serve as benchmarks for the optimization algorithms.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button
              onClick={runBaselineComparison}
              disabled={!canRun}
              size="lg"
              className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-md"
            >
              <Play className="h-4 w-4 fill-current" />
              {baselineResults.length > 0 ? "Re-run Baselines" : "Compute Baselines"}
            </Button>
          </div>
        </section>

        {/* Validation notices if prerequisites not met */}
        {!currentScenario ? (
          <Notice
            text="Prerequisite missing: Please generate or load an airport scenario in Module 1 first."
            link="/research/scenarios"
            linkText="Go to Scenario Generator"
          />
        ) : topsisStatus !== "done" ? (
          <Notice
            text="Prerequisite missing: Run TOPSIS Multi-Criteria Ranking in Module 3 first to generate urgency weights."
            link="/research/topsis"
            linkText="Run TOPSIS Ranking"
          />
        ) : !canRun ? (
          <Notice text="Warning: All runways in this scenario are marked unavailable. Update runway status to continue." />
        ) : null}

        {/* Scenario Overview info pill */}
        {currentScenario && (
          <div className="flex flex-wrap items-center gap-4 px-4 py-2.5 rounded-lg bg-muted/40 border border-border text-xs text-muted-foreground">
            <span>Scenario: <strong className="text-foreground">{currentScenario.scenario_id}</strong></span>
            <span>Aircraft: <strong className="text-foreground">{currentScenario.aircraft_count} flights</strong></span>
            <span>Uncertainty: <strong className="text-foreground capitalize">{currentScenario.uncertainty_level}</strong></span>
            <span>Runways: <strong className="text-foreground">{currentScenario.runways.filter(r => r.status === "AVAILABLE").length} Active</strong></span>
            {approvedBaseline && (
              <span className="ml-auto flex items-center gap-1.5 text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Baseline Approved: {approvedBaseline.method}
              </span>
            )}
          </div>
        )}

        {/* Algorithm Explanations */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="glass-panel-dark border-white/10 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-blue-500" />
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-400" />
                FCFS (First-Come, First-Served)
              </CardTitle>
              <CardDescription>Natural temporal arrival sequencing</CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground leading-relaxed">
              Aircraft are dispatched in strict ascending order of their nominal estimated arrival time (ETA),
              preserving separation standards and runway occupancy limits. Acts as the zero-intelligence operational baseline.
            </CardContent>
          </Card>

          <Card className="glass-panel-dark border-white/10 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500" />
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Zap className="w-4 h-4 text-emerald-400" />
                Greedy Priority-Aware Dispatch
              </CardTitle>
              <CardDescription>Urgency-weighted local optimization</CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground leading-relaxed">
              At each successive runway slot, the dispatcher selects the available aircraft with the lowest immediate penalty,
              balancing aircraft fuel urgency, TOPSIS priority score, and required wake vortex separation.
            </CardContent>
          </Card>
        </div>

        {/* Unified sequence output: the four methods consume the same scenario and priorities. */}
        {(baselineResults.length > 0 || optimizationResults.length > 0) && (
          <Card className="glass-panel-dark border-white/10">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base">Recommended Sequences</CardTitle>
                  <CardDescription>
                    Each method receives the same scenario and TOPSIS priorities. The sequence is the primary output;
                    detailed metrics are shown below.
                  </CardDescription>
                </div>
                <Button asChild variant="outline" size="sm" className="gap-2">
                  <Link to="/research/evaluation">
                    Compare performance <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border border-white/10">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead>Method</TableHead>
                      <TableHead>Recommended sequence</TableHead>
                      <TableHead>Feasible</TableHead>
                      <TableHead className="text-right">Priority adherence</TableHead>
                      <TableHead className="text-right">Runtime</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {[...baselineResults, ...optimizationResults].map((result) => (
                      <TableRow key={`sequence-${result.method}`}>
                        <TableCell className="font-semibold">{result.method}</TableCell>
                        <TableCell className="font-mono text-xs whitespace-nowrap">
                          {result.sequence.join(" → ")}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={result.feasible
                              ? "text-emerald-400 border-emerald-400/30"
                              : "text-destructive border-destructive/30"}
                          >
                            {result.feasible ? "Yes" : "No"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {result.priority_satisfaction.toFixed(1)}%
                        </TableCell>
                        <TableCell className="text-right font-mono text-muted-foreground">
                          {result.runtime_ms.toFixed(1)} ms
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {optimizationResults.length === 0 && (
                <p className="mt-3 text-xs text-muted-foreground">
                  GA and QUBO sequences appear after the optimization run. FCFS and Greedy remain available as
                  baseline references.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Results section */}
        {baselineResults.length > 0 && (
          <div className="space-y-6">
            {/* Quick Metrics Comparison Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {baselineResults.map((result) => {
                const isApproved = approvedBaseline?.method === result.method;
                return (
                  <Card
                    key={result.method}
                    className={`glass-panel-dark transition-all cursor-pointer ${
                      selectedMethod === result.method
                        ? "border-primary/60 ring-1 ring-primary/40"
                        : "border-white/10 hover:border-white/20"
                    }`}
                    onClick={() => setSelectedMethod(result.method as "FCFS" | "GREEDY")}
                  >
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold flex items-center gap-1.5">
                          {result.method === "FCFS" ? <Clock className="w-4 h-4 text-blue-400" /> : <Zap className="w-4 h-4 text-emerald-400" />}
                          {result.method}
                        </span>
                        {isApproved ? (
                          <Badge className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[10px]">
                            Approved
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px]">
                            {result.feasible ? "Feasible" : "Infeasible"}
                          </Badge>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <p className="text-muted-foreground text-[10px]">Total Delay</p>
                          <p className="text-base font-bold font-mono text-foreground">{result.total_delay.toFixed(1)} <span className="text-xs font-normal">min</span></p>
                        </div>
                        <div>
                          <p className="text-muted-foreground text-[10px]">Avg Delay</p>
                          <p className="text-base font-bold font-mono text-foreground">{result.average_delay.toFixed(1)} <span className="text-xs font-normal">min</span></p>
                        </div>
                        <div>
                          <p className="text-muted-foreground text-[10px]">Priority Score</p>
                          <p className="text-sm font-semibold font-mono text-primary">{result.priority_satisfaction.toFixed(0)}%</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground text-[10px]">Violations</p>
                          <p className={`text-sm font-semibold font-mono ${result.constraint_violations > 0 ? "text-destructive" : "text-emerald-400"}`}>
                            {result.constraint_violations}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                        <Button
                          size="sm"
                          variant={isApproved ? "secondary" : "outline"}
                          className="w-full text-xs h-7 gap-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            approveBaseline(result.method);
                          }}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isApproved ? "Approved Baseline" : `Approve ${result.method}`}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {/* Tabs for Detailed Inspection */}
            <Card className="glass-panel-dark border-white/10">
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <CardHeader className="pb-3 border-b border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <TabsList className="bg-black/30">
                      <TabsTrigger value="comparison" className="text-xs gap-1.5">
                        <BarChart3 className="w-3.5 h-3.5" /> Metrics Table
                      </TabsTrigger>
                      <TabsTrigger value="timeline" className="text-xs gap-1.5">
                        <CalendarClock className="w-3.5 h-3.5" /> Runway Gantt Timeline
                      </TabsTrigger>
                      <TabsTrigger value="slots" className="text-xs gap-1.5">
                        <ListOrdered className="w-3.5 h-3.5" /> Flight Slot Breakdown
                      </TabsTrigger>
                    </TabsList>

                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">Showing:</span>
                      <Badge variant="secondary" className="font-mono text-xs">
                        {selectedResult?.method}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-4">
                  {/* Tab 1: Comparison Table */}
                  <TabsContent value="comparison" className="m-0 space-y-4">
                    <div className="overflow-x-auto rounded-lg border border-white/10">
                      <Table>
                        <TableHeader className="bg-muted/40">
                          <TableRow>
                            <TableHead className="font-semibold">Method</TableHead>
                            <TableHead>Feasible</TableHead>
                            <TableHead className="text-right">Total Delay (min)</TableHead>
                            <TableHead className="text-right">Avg Delay (min)</TableHead>
                            <TableHead className="text-right">Max Delay (min)</TableHead>
                            <TableHead className="text-right">Priority Adherence</TableHead>
                            <TableHead className="text-right">Makespan (min)</TableHead>
                            <TableHead className="text-right">Violations</TableHead>
                            <TableHead className="text-right">Runtime</TableHead>
                            <TableHead className="text-center">Status</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {baselineResults.map((result) => {
                            const isApproved = approvedBaseline?.method === result.method;
                            return (
                              <TableRow key={result.method} className={selectedMethod === result.method ? "bg-white/[0.04]" : ""}>
                                <TableCell className="font-bold flex items-center gap-2">
                                  {result.method}
                                  {isApproved && <Badge className="bg-emerald-500/20 text-emerald-400 text-[10px] px-1 py-0">Approved</Badge>}
                                </TableCell>
                                <TableCell>
                                  <Badge variant="outline" className={result.feasible ? "text-emerald-400 border-emerald-400/30" : "text-destructive border-destructive/30"}>
                                    {result.feasible ? "Yes" : "No"}
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-right font-mono font-medium">{result.total_delay.toFixed(2)}</TableCell>
                                <TableCell className="text-right font-mono">{result.average_delay.toFixed(2)}</TableCell>
                                <TableCell className="text-right font-mono">{result.max_delay.toFixed(2)}</TableCell>
                                <TableCell className="text-right font-mono font-medium text-primary">{result.priority_satisfaction.toFixed(1)}%</TableCell>
                                <TableCell className="text-right font-mono">{result.makespan.toFixed(2)}</TableCell>
                                <TableCell className="text-right font-mono">
                                  <span className={result.constraint_violations > 0 ? "text-destructive font-bold" : "text-muted-foreground"}>
                                    {result.constraint_violations}
                                  </span>
                                </TableCell>
                                <TableCell className="text-right font-mono text-muted-foreground">{result.runtime_ms.toFixed(1)} ms</TableCell>
                                <TableCell className="text-center">
                                  <Button
                                    size="sm"
                                    variant={isApproved ? "secondary" : "outline"}
                                    className="h-7 text-xs"
                                    onClick={() => approveBaseline(result.method)}
                                  >
                                    {isApproved ? "Approved" : "Select"}
                                  </Button>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>

                  {/* Tab 2: Gantt Chart */}
                  <TabsContent value="timeline" className="m-0 space-y-4">
                    {selectedResult?.rows && (
                      <ScheduleGantt
                        rows={selectedResult.rows}
                        title={`${selectedResult.method} Runway Occupancy & Separation Schedule`}
                      />
                    )}
                  </TabsContent>

                  {/* Tab 3: Slot Details */}
                  <TabsContent value="slots" className="m-0 space-y-4">
                    <div className="overflow-x-auto rounded-lg border border-white/10">
                      <Table>
                        <TableHeader className="bg-muted/40">
                          <TableRow>
                            <TableHead className="w-16">Slot</TableHead>
                            <TableHead>Flight ID</TableHead>
                            <TableHead className="text-right">Nominal ETA</TableHead>
                            <TableHead className="text-right">Scheduled Landing</TableHead>
                            <TableHead className="text-right">Delay (min)</TableHead>
                            <TableHead className="text-right">Separation Gap</TableHead>
                            <TableHead className="text-right">Occupancy</TableHead>
                            <TableHead className="text-right">Priority Score</TableHead>
                            <TableHead className="text-center">Status</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {selectedResult?.rows?.map((row, idx) => (
                            <TableRow key={row.aircraft_id}>
                              <TableCell className="font-mono text-muted-foreground font-semibold">{idx + 1}</TableCell>
                              <TableCell className="font-mono font-bold text-foreground">{row.aircraft_id}</TableCell>
                              <TableCell className="text-right font-mono">T+{row.nominal_eta.toFixed(1)}m</TableCell>
                              <TableCell className="text-right font-mono font-medium text-primary">T+{row.scheduled_time.toFixed(1)}m</TableCell>
                              <TableCell className="text-right font-mono">
                                <span className={row.delay > 0.05 ? "text-amber-400 font-semibold" : "text-muted-foreground"}>
                                  +{row.delay.toFixed(2)}m
                                </span>
                              </TableCell>
                              <TableCell className="text-right font-mono text-muted-foreground">{row.separation_gap.toFixed(1)}m</TableCell>
                              <TableCell className="text-right font-mono text-muted-foreground">{row.runway_occupancy.toFixed(1)}m</TableCell>
                              <TableCell className="text-right font-mono text-primary">{(row.priority_score ?? 0).toFixed(3)}</TableCell>
                              <TableCell className="text-center">
                                {row.violation ? (
                                  <Badge variant="destructive" className="text-[10px]">Violation</Badge>
                                ) : (
                                  <Badge variant="outline" className="text-[10px] text-emerald-400 border-emerald-400/30">OK</Badge>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>
                </CardContent>
              </Tabs>
            </Card>

            {/* Bottom Next Action Navigation */}
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-card/60 border border-border">
              <div>
                <p className="text-sm font-semibold">Ready for Module 5 & 6</p>
                <p className="text-xs text-muted-foreground">
                  You can now unlock Genetic Algorithm and QUBO optimization or proceed directly to controller review.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <Button asChild variant="outline" className="gap-2">
                  <Link to="/research/review">
                    Human Review
                  </Link>
                </Button>
                <Button asChild className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-sm">
                  <Link to="/research/optimization">
                    Advance to Optimization (GA + QUBO)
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

function Notice({ text, link, linkText }: { text: string; link?: string; linkText?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-amber-500/30 bg-amber-500/5 p-6 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
        <p className="text-sm text-foreground/90">{text}</p>
      </div>
      {link && linkText && (
        <Button asChild size="sm" variant="outline" className="text-xs">
          <Link to={link}>{linkText} <ArrowRight className="w-3.5 h-3.5 ml-1" /></Link>
        </Button>
      )}
    </div>
  );
}
