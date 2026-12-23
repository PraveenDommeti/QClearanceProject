import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { runwayApi } from "@/services/runwayApi";
import type {
  ExperimentRecord,
  GreedyCompareOption,
  PriorityMode,
  TrafficInstance,
} from "@/types/runway";
import { AlertTriangle, Atom, CheckCircle2, Cpu, Play, XCircle } from "lucide-react";
import { useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

interface ComparativeSequencingPanelProps {
  trafficInstance: TrafficInstance | null;
  weights: Record<string, number>;
  priorityMode: PriorityMode;
  blendAlpha: number;
  emergencyThreshold: number;
  experiment: ExperimentRecord | null;
  onCompleted: (record: ExperimentRecord) => void;
  onNextTab: () => void;
}

export default function ComparativeSequencingPanel({
  trafficInstance,
  weights,
  priorityMode,
  blendAlpha,
  emergencyThreshold,
  experiment,
  onCompleted,
  onNextTab,
}: ComparativeSequencingPanelProps) {
  const [runFcfs, setRunFcfs] = useState(true);
  const [runGreedy, setRunGreedy] = useState(true);
  const [greedyStrategy, setGreedyStrategy] = useState<GreedyCompareOption>("both");
  const [runGa, setRunGa] = useState(true);
  const [runQubo, setRunQubo] = useState(true);

  const [gaPop, setGaPop] = useState(48);
  const [gaGens, setGaGens] = useState(80);
  const [quboPenaltyMode, setQuboPenaltyMode] = useState<"adaptive" | "fixed">("adaptive");
  const [fixedA, setFixedA] = useState(50);
  const [fixedB, setFixedB] = useState(50);
  const [quboReads, setQuboReads] = useState(8);
  const [quboSweeps, setQuboSweeps] = useState(450);

  const [busy, setBusy] = useState(false);

  const handleRunCompare = async () => {
    if (!trafficInstance) return;
    if (!runFcfs && !runGreedy && !runGa && !runQubo) {
      toast.warning("Select at least one algorithm to run.");
      return;
    }
    setBusy(true);
    try {
      const record = await runwayApi.compareSequencing({
        traffic_instance_id: trafficInstance.traffic_instance_id,
        operating_scenario_id: trafficInstance.operating_scenario_id,
        random_seed: trafficInstance.random_seed,
        runway: trafficInstance.runway_config,
        aircraft: trafficInstance.aircraft,
        algorithms: {
          fcfs: runFcfs,
          greedy: runGreedy,
          greedy_strategy: greedyStrategy,
          ga: runGa,
          qubo: runQubo,
          ga_params: {
            population_size: gaPop,
            generations: gaGens,
            seed: trafficInstance.random_seed,
          },
          qubo_params: {
            penalty_mode: quboPenaltyMode,
            fixed_penalty_a: fixedA,
            fixed_penalty_b: fixedB,
            num_reads: quboReads,
            sweeps_per_read: quboSweeps,
            seed: trafficInstance.random_seed,
          },
        },
        priority_weights: weights,
        priority_mode: priorityMode,
        blend_alpha: blendAlpha,
        emergency_threshold: emergencyThreshold,
        persist: true,
      });
      onCompleted(record);
      toast.success(`Comparison complete (${record.run_id})`, {
        description:
          record.recommendation.status === "PENDING_REVIEW"
            ? `Recommended: ${record.recommendation.selected_algorithm} (${record.recommendation.selected_strategy})`
            : `Recommendation status: ${record.recommendation.status}`,
      });
    } catch (err) {
      toast.error("Sequencing comparison failed", { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const gaResult = experiment?.algorithm_results.find((r) => r.algorithm === "GA");
  const quboResult = experiment?.algorithm_results.find((r) => r.algorithm === "QUBO");

  return (
    <div className="space-y-4">
      <Card className="glass-panel-dark border-white/10">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Cpu className="h-4 w-4 text-violet-400" />
                C. Independent Comparative Sequencing
              </CardTitle>
              <CardDescription className="mt-1">
                Every selected algorithm runs independently on the exact same immutable traffic instance and priority scores,
                then passes through the single shared feasibility checker and metric evaluator.
              </CardDescription>
            </div>
            <Button onClick={handleRunCompare} disabled={!trafficInstance || busy} className="gap-2">
              <Play className="h-4 w-4" />
              {busy ? "Running Solvers..." : "Run Comparison & Save"}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <Checkbox id="alg-fcfs" checked={runFcfs} onCheckedChange={(v) => setRunFcfs(Boolean(v))} />
                <Label htmlFor="alg-fcfs" className="text-xs font-semibold">FCFS Baseline</Label>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Strict readiness-time order with ID tie-break. Intentionally ignores TOPSIS priority scores.
              </p>
            </div>

            <div className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <Checkbox id="alg-greedy" checked={runGreedy} onCheckedChange={(v) => setRunGreedy(Boolean(v))} />
                <Label htmlFor="alg-greedy" className="text-xs font-semibold">Greedy Family</Label>
              </div>
              <Select
                value={greedyStrategy}
                onValueChange={(v) => setGreedyStrategy(v as GreedyCompareOption)}
                disabled={!runGreedy}
              >
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="both">Both strategies (5-method paper view)</SelectItem>
                  <SelectItem value="priority_first">priority_first (default)</SelectItem>
                  <SelectItem value="incremental_cost">incremental_cost</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <Checkbox id="alg-ga" checked={runGa} onCheckedChange={(v) => setRunGa(Boolean(v))} />
                <Label htmlFor="alg-ga" className="text-xs font-semibold">Genetic Algorithm</Label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-[10px]">Pop Size</Label>
                  <Input
                    type="number"
                    min={4}
                    max={200}
                    value={gaPop}
                    onChange={(e) => setGaPop(Math.max(4, Number(e.target.value) || 24))}
                    className="h-7 text-xs font-mono"
                    disabled={!runGa}
                  />
                </div>
                <div>
                  <Label className="text-[10px]">Generations</Label>
                  <Input
                    type="number"
                    min={1}
                    max={500}
                    value={gaGens}
                    onChange={(e) => setGaGens(Math.max(1, Number(e.target.value) || 40))}
                    className="h-7 text-xs font-mono"
                    disabled={!runGa}
                  />
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <Checkbox id="alg-qubo" checked={runQubo} onCheckedChange={(v) => setRunQubo(Boolean(v))} />
                <Label htmlFor="alg-qubo" className="text-xs font-semibold">QUBO (Classical SA)</Label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="col-span-2">
                  <Select
                    value={quboPenaltyMode}
                    onValueChange={(v) => setQuboPenaltyMode(v as "adaptive" | "fixed")}
                    disabled={!runQubo}
                  >
                    <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="adaptive">Adaptive penalty (min(A,B) &gt; J_ref)</SelectItem>
                      <SelectItem value="fixed">Fixed penalty (paper mode A=B=50)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {quboPenaltyMode === "fixed" ? (
                  <>
                    <div>
                      <Label className="text-[10px]">Penalty A</Label>
                      <Input type="number" value={fixedA} onChange={(e) => setFixedA(Number(e.target.value) || 50)} className="h-7 text-xs font-mono" />
                    </div>
                    <div>
                      <Label className="text-[10px]">Penalty B</Label>
                      <Input type="number" value={fixedB} onChange={(e) => setFixedB(Number(e.target.value) || 50)} className="h-7 text-xs font-mono" />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <Label className="text-[10px]">Reads</Label>
                      <Input type="number" min={1} max={30} value={quboReads} onChange={(e) => setQuboReads(Math.max(1, Number(e.target.value) || 6))} className="h-7 text-xs font-mono" />
                    </div>
                    <div>
                      <Label className="text-[10px]">Sweeps</Label>
                      <Input type="number" min={20} max={2000} value={quboSweeps} onChange={(e) => setQuboSweeps(Math.max(20, Number(e.target.value) || 250))} className="h-7 text-xs font-mono" />
                    </div>
                  </>
                )}
              </div>
              <p className="text-[10px] text-muted-foreground">
                Solver: custom classical SA (not D-Wave Ocean or quantum hardware).
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {experiment && (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="text-xs text-muted-foreground">
              Run <code className="font-mono text-foreground">{experiment.run_id}</code> · Runway:{" "}
              <Badge variant={experiment.runway_status === "BLOCKED" ? "destructive" : "outline"} className="text-[10px]">
                {experiment.runway_status}
              </Badge>
            </div>
            <Button size="sm" onClick={onNextTab} className="text-xs">
              Open Performance Dashboard →
            </Button>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {experiment.algorithm_results.map((res) => (
              <Card key={`${res.algorithm}-${res.strategy}`} className="glass-panel-dark border-white/10">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-sm">{res.display_name}</CardTitle>
                      <CardDescription className="font-mono text-[11px]">{res.strategy}</CardDescription>
                    </div>
                    <div className="flex gap-1.5 flex-wrap justify-end">
                      <Badge
                        variant={res.validation.is_feasible ? "outline" : "destructive"}
                        className={`text-[10px] gap-1 ${res.validation.is_feasible ? "text-emerald-400 border-emerald-500/40" : ""}`}
                      >
                        {res.validation.is_feasible ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {res.validation.is_feasible ? "Feasible" : "Infeasible"}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {res.runtime_ms.toFixed(1)} ms
                      </Badge>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <p className="text-muted-foreground text-[11px]">{res.status_note}</p>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded bg-black/25 p-2">
                      <div className="text-[10px] text-muted-foreground">Weighted Delay</div>
                      <div className="font-mono font-bold">{res.metrics.weighted_total_delay.toFixed(2)}</div>
                    </div>
                    <div className="rounded bg-black/25 p-2">
                      <div className="text-[10px] text-muted-foreground">Avg Wait (min)</div>
                      <div className="font-mono font-bold">{res.metrics.average_waiting_delay_min.toFixed(2)}</div>
                    </div>
                    <div className="rounded bg-black/25 p-2">
                      <div className="text-[10px] text-muted-foreground">Seed / Source</div>
                      <div className="font-mono text-[11px]">
                        {res.seed ?? "det"} · {res.recommended_assignments_source}
                      </div>
                    </div>
                  </div>

                  <div className="max-h-48 overflow-y-auto rounded border border-white/10">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="py-1.5 text-[11px]">#</TableHead>
                          <TableHead className="py-1.5 text-[11px]">Aircraft</TableHead>
                          <TableHead className="py-1.5 text-[11px] text-right">Land (min)</TableHead>
                          <TableHead className="py-1.5 text-[11px] text-right">Wait (min)</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {res.assignments.map((a, idx) => (
                          <TableRow key={`${res.strategy}-${a.aircraft_id}-${idx}`}>
                            <TableCell className="py-1 text-[11px] text-muted-foreground">{idx + 1}</TableCell>
                            <TableCell className="py-1 text-[11px] font-mono font-semibold">{a.aircraft_id}</TableCell>
                            <TableCell className="py-1 text-[11px] font-mono text-right">T+{a.landing_time_min}</TableCell>
                            <TableCell className="py-1 text-[11px] font-mono text-right">
                              {a.delay_min > 0 ? `+${a.delay_min}m` : "0m"}
                            </TableCell>
                          </TableRow>
                        ))}
                        {res.assignments.length === 0 && (
                          <TableRow>
                            <TableCell colSpan={4} className="py-4 text-center text-[11px] text-muted-foreground">
                              No assignments produced.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  {res.validation_errors.length > 0 && (
                    <div className="rounded border border-destructive/40 bg-destructive/10 p-2 text-[11px] text-destructive space-y-0.5">
                      {res.validation_errors.slice(0, 4).map((e, i) => (
                        <div key={i}>• {e}</div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          {quboResult?.qubo_details && (
            <Card className="glass-panel-dark border-violet-500/30 bg-violet-500/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Atom className="h-4 w-4 text-violet-400" />
                  QUBO Raw State vs Best Feasible SA State Transparency
                </CardTitle>
                <CardDescription className="text-xs">
                  Solver backend: <code className="font-mono">{quboResult.qubo_details.solver_backend}</code> ·
                  Mode: <code className="font-mono">{quboResult.qubo_details.penalty_mode}</code>{" "}
                  (A={quboResult.qubo_details.penalty_a}, B={quboResult.qubo_details.penalty_b}) ·
                  Variables: {quboResult.qubo_details.num_variables} ·
                  Fallback used: <strong>{quboResult.fallback_used ? "Yes" : "No"}</strong>
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-2 text-xs">
                <div className="rounded-lg border border-white/10 bg-black/25 p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Raw Lowest-Energy State</span>
                    <Badge variant={quboResult.qubo_details.raw_state_feasible ? "outline" : "destructive"} className="text-[10px]">
                      {quboResult.qubo_details.raw_state_feasible ? "Raw Feasible" : "Raw Infeasible"}
                    </Badge>
                  </div>
                  <p className="font-mono text-[11px]">
                    Energy: {quboResult.qubo_details.raw_lowest_energy ?? "—"} · Violations:{" "}
                    {quboResult.qubo_details.raw_state_validation?.total_violations ?? "—"}
                  </p>
                  {quboResult.qubo_details.raw_unassigned_aircraft.length > 0 && (
                    <p className="text-destructive text-[11px] flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" />
                      Unassigned: {quboResult.qubo_details.raw_unassigned_aircraft.join(", ")}
                    </p>
                  )}
                  <p className="font-mono text-[11px] text-muted-foreground break-all">
                    {quboResult.qubo_details.raw_lowest_energy_state
                      .map((a) => `${a.aircraft_id}@T+${a.landing_time_min}`)
                      .join(", ") || "None"}
                  </p>
                </div>

                <div className="rounded-lg border border-white/10 bg-black/25 p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Retained Best Feasible SA State</span>
                    <Badge variant={quboResult.qubo_details.best_feasible_state ? "outline" : "destructive"} className="text-[10px]">
                      {quboResult.qubo_details.best_feasible_state ? "SA Feasible Found" : "None Found"}
                    </Badge>
                  </div>
                  <p className="font-mono text-[11px]">
                    Energy: {quboResult.qubo_details.best_feasible_energy ?? "—"} · Reads:{" "}
                    {quboResult.qubo_details.num_reads} × {quboResult.qubo_details.sweeps_per_read} sweeps
                  </p>
                  <p className="font-mono text-[11px] text-muted-foreground break-all">
                    {quboResult.qubo_details.best_feasible_state
                      ?.map((a) => `${a.aircraft_id}@T+${a.landing_time_min}`)
                      .join(", ") ?? "No feasible state found by SA (no FCFS fallback substituted)."}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {gaResult?.convergence_history && gaResult.convergence_history.length > 0 && (
            <Card className="glass-panel-dark border-white/10">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">GA Convergence History</CardTitle>
                <CardDescription className="text-xs">
                  Tracks best raw fitness vs mean population fitness across {gaResult.convergence_history.length} generation(s).
                </CardDescription>
              </CardHeader>
              <CardContent className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={gaResult.convergence_history}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                    <XAxis dataKey="generation" stroke="#888" fontSize={11} />
                    <YAxis stroke="#888" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: "#181825", borderColor: "#444", fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="best_raw_fitness" name="Best Raw Fitness" stroke="#34d399" dot={false} strokeWidth={2} />
                    <Line type="monotone" dataKey="mean_fitness" name="Mean Fitness" stroke="#60a5fa" dot={false} strokeWidth={1.5} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
