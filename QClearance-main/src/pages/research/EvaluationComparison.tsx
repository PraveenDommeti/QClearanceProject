import ResearchAppLayout from "@/components/ResearchAppLayout";
import PipelineStepper from "@/components/research/PipelineStepper";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRunwayResults } from "@/contexts/RunwayResultsContext";
import { useResearch } from "@/contexts/ResearchPipelineContext";
import type { ScenarioType } from "@/types/scenario";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Database,
  Lightbulb,
  Loader2,
  Plane,
  Scale,
  Star,
  Timer,
  Trophy,
} from "lucide-react";
import { useEffect } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const SCENARIO_OPTIONS = [
  { id: "S1", label: "S1 – Normal Operations" },
  { id: "S2", label: "S2 – Low Visibility / Fog" },
  { id: "S3", label: "S3 – Heavy Traffic" },
  { id: "S4", label: "S4 – Fuel-Critical Arrivals" },
  { id: "S5", label: "S5 – Declared Emergency" },
  { id: "S6", label: "S6 – Runway Unavailable" },
];

const BAR_COLORS: Record<string, string> = {
  FCFS: "#3b82f6",
  Greedy: "#8b5cf6",
  GA: "#22c55e",
  QUBO: "#f59e0b",
};

const DISPLAY_LABEL: Record<string, string> = {
  FCFS: "FCFS",
  GREEDY: "Greedy",
  GA: "GA",
  QUBO: "QUBO",
};

const TABLE_LABEL: Record<string, string> = {
  FCFS: "FCFS",
  GREEDY: "Greedy",
  GA: "GA",
  QUBO: "QUBO-SA",
};

export default function EvaluationComparison() {
  const { currentScenario } = useResearch();
  const { scenarioId, experiment, loading, runForCurrentScenario } = useRunwayResults();

  useEffect(() => {
    if (!currentScenario && !loading) {
      void runForCurrentScenario();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleScenarioChange = (nextId: string) => {
    void runForCurrentScenario(nextId as ScenarioType);
  };

  const results = experiment?.algorithm_results ?? [];
  const totalAircraft = experiment?.traffic_instance.aircraft.length ?? 0;
  const minSeparation = experiment?.traffic_instance.runway_config.minimum_separation_min ?? 0;
  const totalRuntimeMs = results.reduce((sum, r) => sum + r.runtime_ms, 0);
  const allFeasible = results.length > 0 && results.every((r) => r.validation.is_feasible);

  const avgDelayData = results.map((r) => ({
    name: DISPLAY_LABEL[r.algorithm] ?? r.algorithm,
    value: Number(r.metrics.average_waiting_delay_min.toFixed(2)),
  }));
  const weightedDelayData = results.map((r) => ({
    name: DISPLAY_LABEL[r.algorithm] ?? r.algorithm,
    value: Number(r.metrics.weighted_total_delay.toFixed(1)),
  }));
  const emergencyDelayData = results.map((r) => ({
    name: DISPLAY_LABEL[r.algorithm] ?? r.algorithm,
    value: Number((r.metrics.emergency_delay_min ?? 0).toFixed(2)),
  }));
  const runtimeData = results.map((r) => ({
    name: DISPLAY_LABEL[r.algorithm] ?? r.algorithm,
    value: Number(r.runtime_ms.toFixed(1)),
  }));

  const rec = experiment?.recommendation;
  const winnerName =
    rec?.selected_algorithm === "GA"
      ? "Genetic Algorithm (GA)"
      : rec?.selected_algorithm === "GREEDY"
        ? "Greedy"
        : rec?.selected_algorithm === "QUBO"
          ? "QUBO-SA"
          : rec?.selected_algorithm === "FCFS"
            ? "FCFS"
            : rec?.status ?? "Pending";

  return (
    <ResearchAppLayout subtitle="Phase II — Performance Evaluation & Comparison">
      <div className="space-y-5 max-w-[1400px] mx-auto">
        <PipelineStepper currentStep={4} />

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900">
              Performance Evaluation &amp; Comparison
            </h1>
            <p className="text-sm text-slate-500">
              Comparative analysis of all runway sequencing approaches
            </p>
          </div>
          <div className="flex items-center gap-2 bg-slate-100 border border-slate-200 rounded-xl px-3 py-1.5">
            <Database className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="text-xs font-medium text-slate-500">Scenario:</span>
            <Select value={scenarioId} onValueChange={handleScenarioChange} disabled={loading}>
              <SelectTrigger className="h-7 border-0 bg-transparent shadow-none text-xs font-semibold text-slate-900 p-0 pr-1 focus:ring-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SCENARIO_OPTIONS.map((opt) => (
                  <SelectItem key={opt.id} value={opt.id}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* 4 Pastel KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 flex items-center gap-3.5">
            <Plane className="w-8 h-8 text-blue-500 -rotate-12 shrink-0" />
            <div>
              <p className="text-xs font-medium text-slate-600">Total Aircraft</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{totalAircraft || "—"}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-4 flex items-center gap-3.5">
            <Clock className="w-8 h-8 text-violet-500 shrink-0" />
            <div>
              <p className="text-xs font-medium text-slate-600">Runway Separation</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{minSeparation ? `${minSeparation} min` : "—"}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-center gap-3.5">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 shrink-0" />
            <div>
              <p className="text-xs font-medium text-slate-600">Evaluation Completed</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {loading ? "..." : results.length > 0 ? "100%" : "0%"}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 flex items-center gap-3.5">
            <Timer className="w-8 h-8 text-amber-500 shrink-0" />
            <div>
              <p className="text-xs font-medium text-slate-600">Analysis Time</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {results.length > 0 ? `${Math.round(totalRuntimeMs)} ms` : "—"}
              </p>
            </div>
          </div>
        </div>

        {loading && !experiment ? (
          <div className="flex items-center justify-center py-16 text-slate-500 gap-2 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
            Running live sequencing evaluation...
          </div>
        ) : (
          <>
            {/* 2×2 Charts Grid */}
            <div className="grid gap-4 lg:grid-cols-2">
              <MetricBarCard
                title="Average Landing Delay"
                icon={<BarChart3 className="w-5 h-5 text-blue-600" />}
                yLabel="Delay (minutes)"
                data={avgDelayData}
              />
              <MetricBarCard
                title="Weighted Delay (Priority Aware)"
                icon={<Star className="w-5 h-5 text-amber-500 fill-amber-400" />}
                yLabel="Weighted Delay"
                data={weightedDelayData}
              />
              <MetricBarCard
                title="Emergency Aircraft Delay"
                icon={<AlertTriangle className="w-5 h-5 text-amber-500" />}
                yLabel="Delay (minutes)"
                data={emergencyDelayData}
              />
              <MetricBarCard
                title="Computation Time"
                icon={<Timer className="w-5 h-5 text-blue-600" />}
                yLabel="Time (ms)"
                data={runtimeData}
              />
            </div>

            {/* Bottom Split: Detailed Comparison Table + Recommended Schedule */}
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
                  <Scale className="w-5 h-5 text-blue-600" />
                  <h2 className="text-base font-bold text-slate-900">Detailed Comparison</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
                        <th className="text-left px-4 py-2.5 font-semibold">Algorithm</th>
                        <th className="text-right px-3 py-2.5 font-semibold">Avg. Delay (min) ↓</th>
                        <th className="text-right px-3 py-2.5 font-semibold">Weighted Delay ↓</th>
                        <th className="text-right px-3 py-2.5 font-semibold">Emergency Delay ↓</th>
                        <th className="text-right px-3 py-2.5 font-semibold">Violations</th>
                        <th className="text-right px-3 py-2.5 font-semibold">Time (ms) ↓</th>
                        <th className="text-center px-4 py-2.5 font-semibold">Feasible</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {results.map((r) => {
                        const isWinner =
                          rec?.selected_algorithm === r.algorithm &&
                          rec?.selected_strategy === r.strategy;
                        return (
                          <tr key={r.algorithm} className={isWinner ? "bg-emerald-50/80" : "hover:bg-slate-50"}>
                            <td className="px-4 py-2.5 font-bold text-slate-900">
                              {TABLE_LABEL[r.algorithm] ?? r.algorithm}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-800">
                              {r.metrics.average_waiting_delay_min.toFixed(2)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-800">
                              {r.metrics.weighted_total_delay.toFixed(1)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-800">
                              {r.metrics.emergency_delay_min != null
                                ? r.metrics.emergency_delay_min.toFixed(2)
                                : "N/A"}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                              {r.metrics.constraint_violation_count}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                              {r.runtime_ms.toFixed(1)}
                            </td>
                            <td className="px-4 py-2.5 text-center">
                              {r.validation.is_feasible ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold text-xs">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Yes
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-amber-700 font-semibold text-xs">
                                  <AlertTriangle className="w-4 h-4 text-amber-500" /> No
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Recommended Schedule Card */}
              <div className="rounded-2xl border-2 border-emerald-200 bg-white shadow-sm overflow-hidden flex flex-col">
                <div className="px-5 py-3.5 bg-emerald-50/70 border-b border-emerald-200 flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  <h2 className="text-base font-bold text-slate-900">Recommended Schedule</h2>
                </div>
                <div className="p-5 space-y-4 flex-1">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                    </div>
                    <div>
                      <p className="text-lg font-bold text-slate-900 leading-tight">{winnerName}</p>
                      <p className="text-xs text-slate-500">
                        Lowest weighted delay with full constraint compliance.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                      <Lightbulb className="w-4 h-4 text-amber-500" />
                      Key Insights
                    </div>
                    <ul className="space-y-2 text-xs text-slate-700">
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{winnerName} achieved the best balance of delay and feasibility.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>
                          {allFeasible
                            ? "All algorithms satisfied the runway constraints."
                            : "Infeasible schedules were excluded from recommendation."}
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>QUBO-SA provides competitive energy-optimized sequencing via classical SA.</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </ResearchAppLayout>
  );
}

function MetricBarCard({
  title,
  icon,
  yLabel,
  data,
}: {
  title: string;
  icon: React.ReactNode;
  yLabel: string;
  data: Array<{ name: string; value: number }>;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-4">
      <div className="flex items-center gap-2 mb-3">
        {icon}
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      </div>
      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 20, right: 16, left: 4, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="name" stroke="#64748b" fontSize={12} tickLine={false} axisLine={{ stroke: "#cbd5e1" }} />
            <YAxis
              stroke="#64748b"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: "#cbd5e1" }}
              label={{ value: yLabel, angle: -90, position: "insideLeft", style: { fontSize: 11, fill: "#64748b" } }}
            />
            <Tooltip
              cursor={{ fill: "#f1f5f9" }}
              contentStyle={{ backgroundColor: "#ffffff", borderColor: "#cbd5e1", borderRadius: 10, fontSize: 12 }}
            />
            <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={56}>
              {data.map((entry) => (
                <Cell key={entry.name} fill={BAR_COLORS[entry.name] ?? "#3b82f6"} />
              ))}
              <LabelList dataKey="value" position="top" style={{ fontSize: 12, fontWeight: 700, fill: "#1e293b" }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
