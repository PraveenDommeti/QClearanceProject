import ResearchAppLayout from "@/components/ResearchAppLayout";
import PipelineStepper from "@/components/research/PipelineStepper";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRunwayResults } from "@/contexts/RunwayResultsContext";
import { useResearch } from "@/contexts/ResearchPipelineContext";
import type { AlgorithmResult } from "@/types/runway";
import type { ScenarioType } from "@/types/scenario";
import {
  AlertTriangle,
  ArrowRight,
  Atom,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Cog,
  Database,
  Dna,
  Flag,
  Info,
  Loader2,
  Plane,
  RefreshCw,
} from "lucide-react";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

const SCENARIO_OPTIONS = [
  { id: "S1", label: "S1 – Normal Operations" },
  { id: "S2", label: "S2 – Low Visibility / Fog" },
  { id: "S3", label: "S3 – Heavy Traffic" },
  { id: "S4", label: "S4 – Fuel-Critical Arrivals" },
  { id: "S5", label: "S5 – Declared Emergency" },
  { id: "S6", label: "S6 – Runway Unavailable" },
];

interface CardTheme {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  border: string;
  headerBg: string;
  accentText: string;
  planeColor: string;
  lineColor: string;
}

const CARD_THEMES: Record<string, CardTheme> = {
  FCFS: {
    title: "FCFS",
    subtitle: "Sequencing Order (Arrival-based)",
    icon: <Plane className="w-6 h-6 text-blue-500 -rotate-12" />,
    border: "border-blue-200",
    headerBg: "bg-blue-50/80",
    accentText: "text-blue-700",
    planeColor: "text-blue-600",
    lineColor: "bg-blue-500",
  },
  GREEDY: {
    title: "Greedy",
    subtitle: "Sequencing Order (Priority-based)",
    icon: <Cog className="w-6 h-6 text-violet-600" />,
    border: "border-violet-200",
    headerBg: "bg-violet-50/80",
    accentText: "text-violet-700",
    planeColor: "text-violet-600",
    lineColor: "bg-violet-500",
  },
  GA: {
    title: "Genetic Algorithm (GA)",
    subtitle: "Sequencing Order (Optimized Search)",
    icon: <Dna className="w-6 h-6 text-emerald-600" />,
    border: "border-emerald-200",
    headerBg: "bg-emerald-50/80",
    accentText: "text-emerald-700",
    planeColor: "text-emerald-600",
    lineColor: "bg-emerald-500",
  },
  QUBO: {
    title: "QUBO-SA",
    subtitle: "Sequencing Order (Energy Optimized)",
    icon: <Atom className="w-6 h-6 text-amber-500" />,
    border: "border-amber-200",
    headerBg: "bg-amber-50/80",
    accentText: "text-amber-700",
    planeColor: "text-amber-500",
    lineColor: "bg-amber-500",
  },
};

const ALGO_ORDER = ["FCFS", "GREEDY", "GA", "QUBO"] as const;

export default function SequencingResults() {
  const navigate = useNavigate();
  const { currentScenario } = useResearch();
  const { scenarioId, aircraftCount, seed, experiment, loading, error, runForCurrentScenario } = useRunwayResults();

  useEffect(() => {
    if (!currentScenario && !loading) {
      void runForCurrentScenario();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleScenarioChange = (nextId: string) => {
    void runForCurrentScenario(nextId as ScenarioType);
  };

  const resultsByAlgo = new Map<string, AlgorithmResult>();
  experiment?.algorithm_results.forEach((r) => {
    if (!resultsByAlgo.has(r.algorithm)) resultsByAlgo.set(r.algorithm, r);
  });

  return (
    <ResearchAppLayout subtitle="Phase II — Independent Runway Sequencing Results">
      <div className="space-y-5 max-w-[1400px] mx-auto">
        <PipelineStepper currentStep={3} />

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center">
              <Flag className="w-6 h-6 text-slate-800" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900">
                Runway Sequencing Results
              </h1>
              <p className="text-sm text-slate-500">
                Each algorithm has independently generated its landing sequence.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
            <button
              onClick={() => void runForCurrentScenario()}
              disabled={loading}
              className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Re-run
            </button>
          </div>
        </div>

        {/* Shared-input info banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50 border border-blue-200 px-4 py-2.5 text-sm text-blue-900">
          <div className="flex items-center gap-2.5">
            <Info className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              All four algorithms used the same input: Aircraft data, TOPSIS priority scores, and runway constraints.
            </span>
          </div>
          <span className="text-xs font-mono font-semibold text-blue-700">
            {scenarioId} · {aircraftCount} aircraft · Seed {seed}
          </span>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Loading state */}
        {loading && !experiment ? (
          <div className="grid gap-5 md:grid-cols-2">
            {ALGO_ORDER.map((k) => (
              <div key={k} className="h-64 rounded-2xl border border-slate-200 bg-white animate-pulse p-5" />
            ))}
          </div>
        ) : (
          /* 2×2 Algorithm Cards */
          <div className="grid gap-5 md:grid-cols-2">
            {ALGO_ORDER.map((algoKey) => {
              const theme = CARD_THEMES[algoKey];
              const res = resultsByAlgo.get(algoKey);
              const displayed = res?.assignments.slice(0, 6) ?? [];
              const extraCount = res ? Math.max(0, res.assignments.length - displayed.length) : 0;

              const isFeasible = res?.validation.is_feasible ?? false;
              const isRawFallback =
                algoKey === "QUBO" &&
                res?.recommended_assignments_source === "best_feasible_sa";

              return (
                <div
                  key={algoKey}
                  className={`rounded-2xl border-2 ${theme.border} bg-white shadow-sm overflow-hidden flex flex-col`}
                >
                  {/* Card header */}
                  <div className={`${theme.headerBg} px-5 py-3.5 flex items-center justify-between border-b ${theme.border}`}>
                    <div className="flex items-center gap-2.5">
                      {theme.icon}
                      <h2 className={`text-xl font-bold ${theme.accentText}`}>{theme.title}</h2>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {loading ? "Running..." : "Completed"}
                    </span>
                  </div>

                  {/* Body */}
                  <div className="p-5 flex-1 flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-slate-800">{theme.subtitle}</p>
                      {extraCount > 0 && (
                        <span className="text-[11px] font-medium text-slate-400">
                          Showing first 6 of {res?.assignments.length}
                        </span>
                      )}
                    </div>

                    {/* Horizontal aircraft timeline */}
                    {displayed.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-6 text-center text-xs text-slate-500">
                        {experiment?.runway_status === "BLOCKED"
                          ? "Runway unavailable across planning horizon (no landing slots)."
                          : "No schedule assignments returned."}
                      </div>
                    ) : (
                      <div className="relative pt-2 pb-1">
                        <div className={`absolute left-2 right-2 top-[43px] h-[2px] ${theme.lineColor} opacity-80`} />
                        <div className="grid grid-flow-col auto-cols-fr gap-1 relative z-10">
                          {displayed.map((a) => (
                            <div key={a.aircraft_id} className="flex flex-col items-center">
                              <Plane className={`w-5 h-5 ${theme.planeColor} mb-0.5`} />
                              <span className="text-xs font-bold text-slate-800">{a.aircraft_id}</span>
                              <div className={`w-2.5 h-2.5 rounded-full ${theme.lineColor} my-1 ring-2 ring-white`} />
                              <span className="text-[11px] font-medium text-slate-600 tabular-nums">
                                {a.landing_time_min} min
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Summary metrics table */}
                    <div className="rounded-xl border border-slate-200 divide-y divide-slate-200 text-sm mt-auto">
                      <div className="flex items-center justify-between px-4 py-2 bg-slate-50/70">
                        <span className="text-slate-600 font-medium">Total Delay</span>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {res ? `${res.metrics.total_waiting_delay_min.toFixed(2)} min` : "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between px-4 py-2">
                        <span className="text-slate-600 font-medium">Average Delay</span>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {res ? `${res.metrics.average_waiting_delay_min.toFixed(2)} min` : "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between px-4 py-2 bg-slate-50/70">
                        <span className="text-slate-600 font-medium">Feasibility</span>
                        {isFeasible && !isRawFallback ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            Yes
                          </span>
                        ) : isRawFallback ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 text-xs">
                            <AlertTriangle className="w-4 h-4 text-amber-500" />
                            Best Feasible SA (Raw Infeasible)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 text-xs">
                            <AlertTriangle className="w-4 h-4 text-amber-500" />
                            No ({res?.metrics.constraint_violation_count ?? 0} violation(s))
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Next Step CTA Banner */}
        <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 via-indigo-50/70 to-blue-50 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
              <ArrowRight className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Next Step: Performance Evaluation</h3>
              <p className="text-xs text-slate-600">
                Compare all algorithms using the same performance metrics.
              </p>
            </div>
          </div>
          <button
            onClick={() => navigate("/research/evaluation")}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm px-5 py-2.5 shadow-sm transition-colors"
          >
            <BarChart3 className="w-4 h-4" />
            Run Evaluation
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </ResearchAppLayout>
  );
}
