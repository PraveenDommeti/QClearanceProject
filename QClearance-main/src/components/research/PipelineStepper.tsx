import { useResearch } from "@/contexts/ResearchPipelineContext";
import { cn } from "@/lib/utils";
import { CheckCircle2, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

interface PipelineStepperProps {
  currentStep: 1 | 2 | 3 | 4 | 5 | 6 | 7;
}

const STEPS = [
  { step: 1, label: "Scenarios", path: "/research/scenarios", desc: "Uncertainty Model" },
  { step: 2, label: "Fuzzy Logic", path: "/research/fuzzy", desc: "Priority Scoring" },
  { step: 3, label: "TOPSIS", path: "/research/topsis", desc: "MCDM Ranking" },
  { step: 4, label: "Baselines", path: "/research/sequencing", desc: "FCFS & Greedy" },
  { step: 5, label: "Optimization", path: "/research/optimization", desc: "GA & QUBO" },
  { step: 6, label: "Human Review", path: "/research/review", desc: "HITL Override" },
  { step: 7, label: "Evaluation", path: "/research/evaluation", desc: "Compare & Export" },
];

export default function PipelineStepper({ currentStep }: PipelineStepperProps) {
  const {
    currentScenario,
    fuzzyStatus,
    topsisStatus,
    baselineResults,
    optimizationResults,
    humanReviewState,
    allEvaluationResults,
  } = useResearch();

  const isStepDone = (s: number): boolean => {
    switch (s) {
      case 1:
        return currentScenario !== null;
      case 2:
        return fuzzyStatus === "done";
      case 3:
        return topsisStatus === "done";
      case 4:
        return baselineResults.length >= 2;
      case 5:
        return optimizationResults.length >= 2;
      case 6:
        return humanReviewState?.status === "accepted";
      case 7:
        return allEvaluationResults.length >= 4;
      default:
        return false;
    }
  };

  return (
    <div className="w-full overflow-x-auto pb-2 mb-6">
      <nav aria-label="Pipeline Progress" className="flex items-center min-w-[700px] bg-card/60 backdrop-blur-md border border-border/80 rounded-xl p-2.5 shadow-sm">
        {STEPS.map((s, idx) => {
          const active = s.step === currentStep;
          const completed = isStepDone(s.step);

          return (
            <div key={s.step} className="flex items-center flex-1">
              <Link
                to={s.path}
                className={cn(
                  "flex items-center gap-2.5 px-3 py-1.5 rounded-lg transition-all text-xs font-medium w-full group",
                  active
                    ? "bg-primary/15 text-primary border border-primary/30 shadow-sm"
                    : completed
                    ? "text-emerald-400 hover:bg-muted/70"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                )}
              >
                <div
                  className={cn(
                    "w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : completed
                      ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {completed && !active ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    s.step
                  )}
                </div>
                <div className="min-w-0">
                  <p className={cn("truncate font-semibold leading-tight", active && "text-primary")}>
                    {s.label}
                  </p>
                  <p className="text-[10px] text-muted-foreground truncate hidden sm:block">
                    {s.desc}
                  </p>
                </div>
              </Link>

              {idx < STEPS.length - 1 && (
                <ChevronRight className="w-4 h-4 text-muted-foreground/30 shrink-0 mx-1" />
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );
}
