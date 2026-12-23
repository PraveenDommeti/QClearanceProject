import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { runwayApi } from "@/services/runwayApi";
import type { ExperimentRecord } from "@/types/runway";
import { Award, Download, FileSpreadsheet, ShieldAlert } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface PerformanceDashboardPanelProps {
  experiment: ExperimentRecord | null;
  onNextTab: () => void;
}

export default function PerformanceDashboardPanel({
  experiment,
  onNextTab,
}: PerformanceDashboardPanelProps) {
  if (!experiment) {
    return (
      <Card className="glass-panel-dark border-white/10">
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          Run a sequencing comparison first (or load a saved run from History) to view performance metrics and charts.
        </CardContent>
      </Card>
    );
  }

  const delayChartData = experiment.algorithm_results.map((r) => ({
    name: `${r.algorithm}${r.algorithm === "GREEDY" ? (r.strategy === "incremental_cost" ? " (Inc)" : " (Pri)") : ""}`,
    "Avg Wait (min)": r.metrics.average_waiting_delay_min,
    "Weighted Delay": r.metrics.weighted_total_delay,
    "Emergency Delay (min)": r.metrics.emergency_delay_min ?? 0,
  }));

  const runtimeChartData = experiment.algorithm_results.map((r) => ({
    name: `${r.algorithm}${r.algorithm === "GREEDY" ? (r.strategy === "incremental_cost" ? " (Inc)" : " (Pri)") : ""}`,
    "Runtime (ms)": r.runtime_ms,
  }));

  const rec = experiment.recommendation;
  const isBlocked = rec.status === "RUNWAY_UNAVAILABLE" || rec.status === "NO_FEASIBLE_SCHEDULE";

  return (
    <div className="space-y-4">
      <Card
        className={`glass-panel-dark ${
          isBlocked ? "border-destructive/50 bg-destructive/10" : "border-emerald-500/40 bg-emerald-500/5"
        }`}
      >
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="text-base flex items-center gap-2">
                {isBlocked ? (
                  <ShieldAlert className="h-5 w-5 text-destructive" />
                ) : (
                  <Award className="h-5 w-5 text-emerald-400" />
                )}
                D. Recommendation:{" "}
                {rec.selected_algorithm
                  ? `${rec.selected_algorithm} (${rec.selected_strategy})`
                  : rec.status}
              </CardTitle>
              <CardDescription className="text-xs max-w-3xl">{rec.reason}</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild className="gap-1.5 text-xs">
                <a href={runwayApi.exportUrl(experiment.run_id, "csv")} download>
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
                  Export CSV
                </a>
              </Button>
              <Button variant="outline" size="sm" asChild className="gap-1.5 text-xs">
                <a href={runwayApi.exportUrl(experiment.run_id, "json")} download>
                  <Download className="h-3.5 w-3.5 text-blue-400" />
                  Export JSON
                </a>
              </Button>
              <Button size="sm" onClick={onNextTab} className="text-xs">
                Review Schedule →
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground space-y-1.5">
          <p>
            <strong>Tie-break policy:</strong> {rec.tie_break_policy}
          </p>
          {Object.keys(rec.ineligible_reasons).length > 0 && (
            <div className="rounded-lg border border-destructive/30 bg-black/25 p-2.5 text-destructive space-y-1">
              <p className="font-semibold text-[11px]">Excluded Ineligible Methods:</p>
              {Object.entries(rec.ineligible_reasons).map(([k, v]) => (
                <p key={k} className="text-[11px]">
                  • <code className="font-mono">{k}</code>: {v}
                </p>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="glass-panel-dark border-white/10">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Method Comparison Scorecard</CardTitle>
          <CardDescription>
            Metrics computed identically by the shared evaluator from returned landing times (waiting delay = landing − readiness; NOT solver energy or fitness).
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Method</TableHead>
                  <TableHead>Feasible</TableHead>
                  <TableHead className="text-right">Avg Wait (m)</TableHead>
                  <TableHead className="text-right">Total Wait (m)</TableHead>
                  <TableHead className="text-right">Weighted Delay</TableHead>
                  <TableHead className="text-right">Emg Mean / Max (m)</TableHead>
                  <TableHead className="text-right">Priority Compl.</TableHead>
                  <TableHead className="text-right">Violations</TableHead>
                  <TableHead className="text-right">Runtime (ms)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {experiment.algorithm_results.map((r) => {
                  const isWinner =
                    rec.selected_algorithm === r.algorithm && rec.selected_strategy === r.strategy;
                  return (
                    <TableRow key={`${r.algorithm}-${r.strategy}`} className={isWinner ? "bg-emerald-500/10" : ""}>
                      <TableCell className="font-semibold text-xs">
                        {r.display_name}
                        {isWinner && (
                          <Badge className="ml-2 bg-emerald-500/20 text-emerald-400 border-emerald-500/40 text-[10px]">
                            Recommended
                          </Badge>
                        )}
                        <div className="text-[10px] font-mono text-muted-foreground">{r.strategy}</div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={r.validation.is_feasible ? "outline" : "destructive"}
                          className={`text-[10px] ${r.validation.is_feasible ? "text-emerald-400 border-emerald-500/40" : ""}`}
                        >
                          {r.validation.is_feasible ? "Yes" : "No"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">{r.metrics.average_waiting_delay_min.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{r.metrics.total_waiting_delay_min.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold text-primary">{r.metrics.weighted_total_delay.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {r.metrics.emergency_delay_min !== null && r.metrics.emergency_delay_min !== undefined
                          ? `${r.metrics.emergency_delay_min.toFixed(2)} / ${r.metrics.emergency_max_delay_min?.toFixed(2) ?? "—"}`
                          : "N/A"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">{r.metrics.priority_order_compliance_pct.toFixed(1)}%</TableCell>
                      <TableCell className="text-right font-mono text-xs">{r.metrics.constraint_violation_count}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{r.runtime_ms.toFixed(2)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="glass-panel-dark border-white/10">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Weighted Delay Comparison</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={delayChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                <XAxis dataKey="name" stroke="#888" fontSize={11} />
                <YAxis stroke="#888" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: "#181825", borderColor: "#444", fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Weighted Delay" fill="#818cf8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="glass-panel-dark border-white/10">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Average Waiting & Emergency Delay (min)</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={delayChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                <XAxis dataKey="name" stroke="#888" fontSize={11} />
                <YAxis stroke="#888" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: "#181825", borderColor: "#444", fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Avg Wait (min)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Emergency Delay (min)" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="glass-panel-dark border-white/10">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Runtime Comparison (ms)</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={runtimeChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                <XAxis dataKey="name" stroke="#888" fontSize={11} />
                <YAxis stroke="#888" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: "#181825", borderColor: "#444", fontSize: 12 }} />
                <Bar dataKey="Runtime (ms)" fill="#34d399" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="glass-panel-dark border-white/10">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Constraint Violation Breakdown by Method</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-[11px]">Method</TableHead>
                    <TableHead className="text-[11px] text-right">Miss/Dup/Unk</TableHead>
                    <TableHead className="text-[11px] text-right">Ready</TableHead>
                    <TableHead className="text-[11px] text-right">Sep</TableHead>
                    <TableHead className="text-[11px] text-right">Closure</TableHead>
                    <TableHead className="text-[11px] text-right">Horizon</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {experiment.algorithm_results.map((r) => {
                    const c = r.metrics.violation_counts_by_type;
                    return (
                      <TableRow key={`v-${r.algorithm}-${r.strategy}`}>
                        <TableCell className="text-xs font-medium">{r.algorithm} ({r.strategy})</TableCell>
                        <TableCell className="text-right font-mono text-xs">{c.missing}/{c.duplicate}/{c.unknown}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{c.readiness}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{c.separation}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{c.closure}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{c.horizon}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
