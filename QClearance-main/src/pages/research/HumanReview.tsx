import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  History,
  Info,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  UserCheck,
  XCircle,
} from "lucide-react";
import ResearchAppLayout from "@/components/ResearchAppLayout";
import PipelineStepper from "@/components/research/PipelineStepper";
import ScheduleGantt from "@/components/research/ScheduleGantt";
import { useResearch } from "@/contexts/ResearchPipelineContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { validateAndComputeMetrics } from "@/algorithms/sequenceMetrics";
import type { SequenceMethod } from "@/types/sequencing";

export default function HumanReview() {
  const {
    currentScenario,
    prioritizedAircraft,
    baselineResults,
    optimizationResults,
    humanReviewState,
    humanAdjustedResult,
    initHumanReview,
    moveFlightInReview,
    swapFlightsInReview,
    setHumanNotes,
    acceptHumanReview,
    resetHumanReview,
    rejectHumanReview,
  } = useResearch();

  const [activeReason, setActiveReason] = useState<string>("Manual operational reordering");
  const [selectedBaseMethod, setSelectedBaseMethod] = useState<SequenceMethod>("GA");

  // Available algorithm sequences that can be reviewed
  const availableCandidates = useMemo(() => {
    return [...optimizationResults, ...baselineResults];
  }, [optimizationResults, baselineResults]);

  // Initialize review if not yet started
  useEffect(() => {
    if (!humanReviewState && availableCandidates.length > 0) {
      const feasibleCandidates = availableCandidates.filter((candidate) => candidate.feasible);
      const pool = feasibleCandidates.length > 0 ? feasibleCandidates : availableCandidates;
      const best = [...pool].sort((a, b) => a.objective_value - b.objective_value)[0];
      if (best) {
        setSelectedBaseMethod(best.method);
        initHumanReview();
      }
    }
  }, [humanReviewState, availableCandidates, initHumanReview]);

  // Compute live real-time metrics for current human sequence
  const currentMetrics = useMemo(() => {
    if (!humanReviewState || !currentScenario) return null;
    const map = Object.fromEntries(prioritizedAircraft.map((a) => [a.aircraft_id, a]));
    return validateAndComputeMetrics(humanReviewState.currentSequence, map);
  }, [humanReviewState, currentScenario, prioritizedAircraft]);

  const baseResult = availableCandidates.find(
    (c) => c.method === (humanReviewState?.baseMethod ?? selectedBaseMethod)
  );

  const delayDelta = currentMetrics && baseResult
    ? currentMetrics.total_delay - baseResult.total_delay
    : 0;

  const aircraftMap = useMemo(() => {
    return new Map(prioritizedAircraft.map((a) => [a.aircraft_id, a]));
  }, [prioritizedAircraft]);

  return (
    <ResearchAppLayout subtitle="Phase 6 — Interactive Controller Review & Sequence Override">
      <div className="space-y-6 max-w-7xl mx-auto">
        <PipelineStepper currentStep={6} />

        {/* Header section */}
        <section className="flex flex-wrap items-end justify-between gap-4 bg-card/60 backdrop-blur border border-border/80 rounded-xl p-6 shadow-sm">
          <div>
            <div className="flex items-center gap-2 text-primary font-semibold text-sm mb-1">
              <ClipboardCheck className="w-4 h-4 text-emerald-400" />
              <span>Module 6 • Human-in-the-Loop Supervision</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight">Controller Review & Manual Reordering</h2>
            <p className="mt-1 text-sm text-muted-foreground max-w-2xl">
              Inspect algorithmically optimized landing sequences, adjust aircraft positions manually,
              record operational justifications, and approve the sequence for downstream evaluation.
            </p>
          </div>

          {humanReviewState && (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={resetHumanReview}
                className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Order
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => rejectHumanReview(activeReason)}
                className="gap-1.5 text-xs"
              >
                <XCircle className="w-3.5 h-3.5" />
                Reject
              </Button>
              <Button
                size="sm"
                onClick={() => acceptHumanReview(activeReason)}
                className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {humanAdjustedResult ? "Update & Save" : "Accept & Save Sequence"}
              </Button>
            </div>
          )}
        </section>

        {/* Empty state if no sequences available */}
        {availableCandidates.length === 0 ? (
          <Card className="glass-panel-dark border-white/10">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 py-8">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-6 h-6 text-amber-400" />
                <div>
                  <p className="text-sm font-semibold">No algorithmic sequences available to review</p>
                  <p className="text-xs text-muted-foreground">
                    Run the baselines in Module 4 or the optimizers in Module 5 before entering human review.
                  </p>
                </div>
              </div>
              <Button asChild>
                <Link to="/research/sequencing">
                  Run Baseline Comparison
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {/* Algorithm Base Selector & Status bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-muted/40 border border-border">
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-muted-foreground">Starting Base Algorithm:</span>
                <div className="flex items-center gap-1.5">
                  {availableCandidates.map((c) => (
                    <Button
                      key={c.method}
                      size="sm"
                      variant={humanReviewState?.baseMethod === c.method ? "default" : "outline"}
                      className="text-xs h-7 px-2.5"
                      onClick={() => {
                        setSelectedBaseMethod(c.method);
                        initHumanReview(c.method);
                      }}
                    >
                      {c.method}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs">
                {humanReviewState?.status === "accepted" ? (
                  <Badge className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 gap-1 text-xs">
                    <UserCheck className="w-3.5 h-3.5" /> Accepted by Controller
                  </Badge>
                ) : humanReviewState?.status === "rejected" ? (
                  <Badge variant="destructive" className="gap-1 text-xs">
                    <XCircle className="w-3.5 h-3.5" /> Rejected
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-amber-400 border-amber-400/30 gap-1 text-xs">
                    <SlidersHorizontal className="w-3.5 h-3.5" /> In Review (Draft)
                  </Badge>
                )}

                <span className="text-muted-foreground">
                  Modifications: <strong>{humanReviewState?.actionLogs.filter((l) => l.action === "MOVE" || l.action === "SWAP").length ?? 0}</strong>
                </span>
              </div>
            </div>

            {/* Live Metrics Comparison Panel */}
            {currentMetrics && baseResult && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="glass-panel-dark border-white/10">
                  <CardHeader className="pb-1">
                    <span className="text-[11px] text-muted-foreground font-semibold uppercase tracking-wider">Total Delay</span>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-bold font-mono text-foreground">
                        {currentMetrics.total_delay.toFixed(1)} <span className="text-xs font-normal">min</span>
                      </span>
                      <span className={`text-xs font-mono font-semibold ${delayDelta > 0.05 ? "text-amber-400" : delayDelta < -0.05 ? "text-emerald-400" : "text-muted-foreground"}`}>
                        {delayDelta > 0 ? `+${delayDelta.toFixed(1)}m` : delayDelta < 0 ? `${delayDelta.toFixed(1)}m` : "±0m"}
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1">vs {baseResult.method} baseline ({baseResult.total_delay.toFixed(1)}m)</p>
                  </CardContent>
                </Card>

                <Card className="glass-panel-dark border-white/10">
                  <CardHeader className="pb-1">
                    <span className="text-[11px] text-muted-foreground font-semibold uppercase tracking-wider">Priority Satisfaction</span>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-bold font-mono text-primary">
                        {currentMetrics.priority_satisfaction.toFixed(0)}%
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Base: {baseResult.priority_satisfaction.toFixed(0)}%
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1">Concordance with TOPSIS ranking</p>
                  </CardContent>
                </Card>

                <Card className="glass-panel-dark border-white/10">
                  <CardHeader className="pb-1">
                    <span className="text-[11px] text-muted-foreground font-semibold uppercase tracking-wider">Makespan (Completion)</span>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-bold font-mono text-foreground">
                        {currentMetrics.makespan.toFixed(1)} <span className="text-xs font-normal">min</span>
                      </span>
                      <span className="text-xs text-muted-foreground font-mono">
                        Base: {baseResult.makespan.toFixed(1)}m
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1">Total runway occupancy span</p>
                  </CardContent>
                </Card>

                <Card className="glass-panel-dark border-white/10">
                  <CardHeader className="pb-1">
                    <span className="text-[11px] text-muted-foreground font-semibold uppercase tracking-wider">Feasibility & Violations</span>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-baseline justify-between">
                      <Badge
                        variant="outline"
                        className={currentMetrics.feasible ? "text-emerald-400 border-emerald-400/40 text-xs" : "text-destructive border-destructive text-xs"}
                      >
                        {currentMetrics.feasible ? "Feasible Schedule" : "Violations Present"}
                      </Badge>
                      <span className={`text-xs font-mono font-bold ${currentMetrics.violations > 0 ? "text-destructive" : "text-emerald-400"}`}>
                        {currentMetrics.violations} errors
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1">Separation & window constraints</p>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Interactive Flight Sequence Queue */}
            <Card className="glass-panel-dark border-white/10">
              <CardHeader className="pb-3 border-b border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <CardTitle className="text-base flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-primary" />
                      Runway Slot Queue (Interactive Reordering)
                    </CardTitle>
                    <CardDescription>
                      Click ⬆️ or ⬇️ to shift positions. Metrics update instantaneously.
                    </CardDescription>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Reason for moves:</span>
                    <input
                      type="text"
                      value={activeReason}
                      onChange={(e) => setActiveReason(e.target.value)}
                      placeholder="e.g. Prioritize emergency fuel"
                      className="px-2.5 py-1 text-xs rounded-md bg-black/40 border border-white/20 text-foreground w-64"
                    />
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-4 space-y-2">
                {humanReviewState?.currentSequence.map((aircraftId, index) => {
                  const flight = aircraftMap.get(aircraftId);
                  const scheduledRow = currentMetrics?.rows[index];
                  const isFirst = index === 0;
                  const isLast = index === humanReviewState.currentSequence.length - 1;

                  return (
                    <div
                      key={aircraftId}
                      className="flex items-center justify-between gap-3 p-3 rounded-lg border border-white/10 bg-white/[0.02] hover:bg-white/[0.04] transition-colors"
                    >
                      {/* Slot index and Call sign */}
                      <div className="flex items-center gap-3 min-w-[180px]">
                        <span className="w-7 h-7 rounded-md bg-muted/60 flex items-center justify-center font-mono font-bold text-xs text-muted-foreground shrink-0">
                          {index + 1}
                        </span>
                        <div>
                          <p className="font-mono font-bold text-sm text-foreground">{aircraftId}</p>
                          <p className="text-[10px] text-muted-foreground">
                            {flight?.flight_number ?? "Flight"} • {flight?.wake_vortex_category ?? "Medium"}
                          </p>
                        </div>
                      </div>

                      {/* Flight Urgency Indicators */}
                      <div className="hidden sm:flex items-center gap-4 text-xs">
                        <div>
                          <p className="text-[10px] text-muted-foreground">TOPSIS Score</p>
                          <p className="font-mono font-semibold text-primary">
                            {(flight?.topsis_score ?? 0).toFixed(3)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-muted-foreground">Fuel Criticality</p>
                          <p className="font-mono font-semibold text-foreground">
                            {flight?.fuel_criticality ?? 5}/10
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-muted-foreground">Emergency Level</p>
                          <p className="font-mono font-semibold text-foreground">
                            {flight?.emergency_level ?? 0}
                          </p>
                        </div>
                      </div>

                      {/* Scheduled Time & Delay */}
                      <div className="text-right min-w-[120px]">
                        <p className="font-mono font-semibold text-xs text-foreground">
                          T+{scheduledRow?.scheduled_time.toFixed(1)}m
                        </p>
                        <p className="text-[10px] font-mono">
                          {scheduledRow && scheduledRow.delay > 0.05 ? (
                            <span className="text-amber-400">+{scheduledRow.delay.toFixed(1)}m delay</span>
                          ) : (
                            <span className="text-emerald-400">On-time</span>
                          )}
                        </p>
                      </div>

                      {/* Reorder Buttons */}
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={isFirst}
                          onClick={() => moveFlightInReview(index, index - 1, activeReason)}
                          className="h-8 w-8 text-muted-foreground hover:text-foreground"
                          title="Move earlier"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={isLast}
                          onClick={() => moveFlightInReview(index, index + 1, activeReason)}
                          className="h-8 w-8 text-muted-foreground hover:text-foreground"
                          title="Move later"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Runway Gantt Timeline of Human Sequence */}
            {currentMetrics?.rows && (
              <Card className="glass-panel-dark border-white/10">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Clock className="w-4 h-4 text-emerald-400" />
                    Human-Adjusted Landing Schedule Timeline
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ScheduleGantt rows={currentMetrics.rows} />
                </CardContent>
              </Card>
            )}

            {/* Controller Operational Notes & Audit Trail */}
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Notes */}
              <Card className="glass-panel-dark border-white/10">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">Controller Operational Justification</CardTitle>
                  <CardDescription>
                    Add supervisory remarks explaining why manual reordering was applied.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Textarea
                    placeholder="Enter operational rationale for sequence modification (e.g., flight DXB204 reported low fuel reserve; swapped ahead of cargo flight)..."
                    value={humanReviewState?.notes ?? ""}
                    onChange={(e) => setHumanNotes(e.target.value)}
                    className="min-h-[120px] bg-black/30 text-xs"
                  />
                  <div className="flex justify-between items-center text-[11px] text-muted-foreground">
                    <span>Logged with final clearance dispatch</span>
                    <span>{humanReviewState?.notes.length ?? 0} characters</span>
                  </div>
                </CardContent>
              </Card>

              {/* Action Log / Audit Trail */}
              <Card className="glass-panel-dark border-white/10">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <History className="w-4 h-4 text-primary" />
                      Review Audit Trail
                    </CardTitle>
                    <Badge variant="outline" className="text-[10px]">
                      {humanReviewState?.actionLogs.length ?? 0} events
                    </Badge>
                  </div>
                  <CardDescription>
                    Complete immutable log of manual overrides and approvals.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="max-h-[150px] overflow-y-auto">
                    <Table>
                      <TableHeader className="bg-muted/40">
                        <TableRow>
                          <TableHead className="text-[11px]">Time</TableHead>
                          <TableHead className="text-[11px]">Action</TableHead>
                          <TableHead className="text-[11px]">Details</TableHead>
                          <TableHead className="text-[11px]">Reason</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {humanReviewState?.actionLogs.map((log) => (
                          <TableRow key={log.id} className="text-xs">
                            <TableCell className="font-mono text-[10px] text-muted-foreground">{log.timestamp}</TableCell>
                            <TableCell>
                              <Badge variant="secondary" className="text-[9px] py-0">
                                {log.action}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-[11px]">{log.aircraft_id ?? "—"}</TableCell>
                            <TableCell className="text-muted-foreground text-[11px] truncate max-w-[150px]">
                              {log.reason ?? "Manual override"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Bottom Navigation */}
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-card/60 border border-border">
              <div>
                <p className="text-sm font-semibold">Advance to Final Evaluation (Module 7)</p>
                <p className="text-xs text-muted-foreground">
                  Compare all models (FCFS, Greedy, GA, QUBO, and Human-Adjusted) across delay, throughput, and uncertainty.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <Button asChild className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-sm">
                  <Link to="/research/evaluation">
                    Final Evaluation & Visualizations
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
