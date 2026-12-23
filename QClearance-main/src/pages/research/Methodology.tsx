import ResearchAppLayout from "@/components/ResearchAppLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  FileSpreadsheet, Brain, Scale, ListOrdered, Cpu, ClipboardCheck, BarChart3,
  ArrowRight, ChevronRight, Info, Hash, Sigma, GitBranch,
} from "lucide-react";
import { NavLink } from "react-router-dom";

const PIPELINE = [
  { k: "1",  title: "Scenario Engine",         link: "/research/scenarios",    icon: <FileSpreadsheet className="w-5 h-5" />, tag: "Live", tagCls: "bg-emerald-500/10 text-emerald-400 border-emerald-400/30", phase: "Phase 1" },
  { k: "2",  title: "Fuzzy Prioritization",    link: "/research/fuzzy",        icon: <Brain className="w-5 h-5" />,           tag: "Live", tagCls: "bg-emerald-500/10 text-emerald-400 border-emerald-400/30", phase: "Phase 2" },
  { k: "3",  title: "TOPSIS Ranking",          link: "/research/topsis",       icon: <Scale className="w-5 h-5" />,           tag: "Live", tagCls: "bg-emerald-500/10 text-emerald-400 border-emerald-400/30", phase: "Phase 3" },
  { k: "4",  title: "Baseline Sequencing",     link: "/research/sequencing",   icon: <ListOrdered className="w-5 h-5" />,     tag: "Live", tagCls: "bg-emerald-500/10 text-emerald-400 border-emerald-400/30", phase: "Phase 4" },
  { k: "5",  title: "Optimization GA+QUBO",    link: "/research/optimization", icon: <Cpu className="w-5 h-5" />,             tag: "Live", tagCls: "bg-emerald-500/10 text-emerald-400 border-emerald-400/30", phase: "Phases 5–6" },
  { k: "6",  title: "Human-in-the-Loop",       link: "/research/review",       icon: <ClipboardCheck className="w-5 h-5" />,  tag: "Live", tagCls: "bg-emerald-500/10 text-emerald-400 border-emerald-400/30", phase: "Phase 7" },
  { k: "7",  title: "Evaluation &amp; Reports",link: "/research/evaluation",   icon: <BarChart3 className="w-5 h-5" />,       tag: "Live", tagCls: "bg-emerald-500/10 text-emerald-400 border-emerald-400/30", phase: "Phases 8–9" },
];

export default function Methodology() {
  return (
    <ResearchAppLayout subtitle="Methodology &amp; pipeline reference">
      <div className="space-y-6">
        <Card className="glass-panel-dark border-white/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg md:text-xl flex items-center gap-2">
              <GitBranch className="w-5 h-5 text-primary" />
              Research Pipeline Overview
            </CardTitle>
            <CardDescription>
              End-to-end flow from scenario specification through final evaluated sequencing. Click any live module to open it.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="relative">
              <div className="hidden md:block absolute left-6 right-6 top-8 h-0.5 bg-white/5" aria-hidden />
              <ol className="grid grid-cols-1 md:grid-cols-7 gap-4 relative">
                {PIPELINE.map((step, i) => (
                  <li key={step.k} className="relative">
                    <NavLink
                      to={step.link}
                      onClick={(e) => step.tag !== "Live" && e.preventDefault()}
                      className="block"
                    >
                      <div className={`glass-panel-dark border rounded-xl p-3 h-full transition-all ${
                        step.tag === "Live"
                          ? "border-primary/30 hover:border-primary/60 hover:bg-white/[0.03] cursor-pointer"
                          : "border-white/5 opacity-75 cursor-not-allowed"
                      }`}>
                        <div className="flex items-center justify-between mb-2">
                          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                            step.tag === "Live" ? "bg-primary/15 text-primary" : "bg-white/5 text-muted-foreground"
                          }`}>
                            {step.icon}
                          </div>
                          <Badge variant="outline" className={`text-[10px] ${step.tagCls}`}>{step.tag}</Badge>
                        </div>
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">{step.phase} • Step {step.k}</div>
                        <div className="text-sm font-semibold leading-tight text-foreground/90" dangerouslySetInnerHTML={{ __html: step.title }} />
                        {i < PIPELINE.length - 1 && (
                          <ChevronRight className="hidden md:block absolute -right-2 top-8 w-4 h-4 text-muted-foreground/50 z-10" />
                        )}
                      </div>
                    </NavLink>
                  </li>
                ))}
              </ol>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <MethodCard
            k="M1"
            title="Scenario Generator"
            accent="emerald"
            icon={<FileSpreadsheet className="w-4 h-4" />}
            openLink="/research/scenarios"
            summary="Six base templates (S1 nominal → S6 mixed-disturbance), ETA interval arithmetic, and uncertainty-aware attribute sampling driven by mulberry32 for reproducibility."
            bullets={[
              "S1 Nominal balanced fleet, LOW/MED/HIGH etaDelta ∈ {±20s, ±60s, ±150s}",
              "S4 Fuel-critical enforces ≥ 30% aircraft with fuel_criticality ≥ 8",
              "S5 Emergency forces ≥ 2 aircraft with emergency_level ≥ 7 (priority)",
              "Arrival interval = [estimate − etaDelta, estimate + etaDelta], uniform noise",
              "Validation allows 1–500 aircraft, requires unique IDs, and rejects out-of-range attributes",
            ]}
            formulas={[
              "arrival_lower  = clamp(estimate − Δ_eta + ε, 0, T_max)",
              "arrival_upper  = estimate + Δ_eta + ε'",
              "P(attr | S_k)  = mixture( base_dist, bias_dist(S_k), w_bias_k )",
            ]}
          />

          <MethodCard
            k="M2"
            title="Fuzzy Prioritization (Mamdani)"
            accent="primary"
            icon={<Brain className="w-4 h-4" />}
            openLink="/research/fuzzy"
            summary="Five-input Mamdani inference over 12 rules. Membership functions are trapezoidal/triangular 4-vectors from config; rule-AND uses min; consequent aggregation uses max; defuzzification is centroid-integrated over 200 samples on [0,10]."
            bullets={[
              "Inputs: risk, fuel_criticality, emergency_level, complexity, weather_severity",
              "Linguistic labels: {Low, Medium, High, VeryHigh}, emergency has {Normal, Elevated, Critical}",
              "Centroid x̄ = ∫ x·μ_agg(x) dx / ∫ μ_agg(x) dx discretized with sampleCount = 200",
              "All activated rules list reported with firing strength α ∈ (0,1]",
            ]}
            formulas={[
              "α_R = min( μ_in1(w_R1), μ_in2(w_R2), ..., μ_in5(w_R5) )",
              "μ_conseq_R(y) = min( α_R, μ_out(y | w_Rout) )",
              "μ_agg(y)    = max_R μ_conseq_R(y)",
              "priority    = Σ y_k · μ_agg(y_k) / Σ μ_agg(y_k)   (centroid, k=1..200)",
            ]}
          />

          <MethodCard
            k="M3"
            title="TOPSIS MCDM Ranking"
            accent="violet"
            icon={<Scale className="w-4 h-4" />}
            openLink="/research/topsis"
            summary="Canonical 9-step TOPSIS over six criteria. Vector-normalized columns satisfy Σ r² = 1; weighted distances S+ and S− to ideal solutions; closeness coefficient Ci = S−/(S++S−) ∈ [0,1]."
            bullets={[
              "Criteria: Risk(0.20), Fuel(0.25), Emergency(0.20), Complexity(0.10), Weather(0.10), Training(0.15)",
              "All six are benefit-direction by default; per-criterion cost-toggle live in UI",
              "Duplicate keys and Σ weight ≠ 1 throw TOPSISValidationError before math runs",
              "Rank tie-break: stable sort by aircraft_id ascending for reproducibility",
            ]}
            formulas={[
              "r_ij = x_ij / √Σ_i x_ij²         (vector norm, per column j)",
              "v_ij = w_j · r_ij                 (weighted normalized)",
              "A⁺_j = max_i v_ij (benefit)  or  min_i v_ij (cost)",
              "S⁺_i = √Σ_j (v_ij − A⁺_j)² ;   S⁻_i = √Σ_j (v_ij − A⁻_j)²",
              "C_i  = S⁻_i / (S⁺_i + S⁻_i)   ∈ [0, 1]",
            ]}
          />
        </div>

        <Card className="glass-panel-dark border-white/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <Info className="w-4 h-4 text-muted-foreground" />
              Mathematical hygiene &amp; non-regression guarantees
            </CardTitle>
            <CardDescription>
              The rules codified in <code className="text-primary font-mono">updateplan.md</code> Section 3 (12 AI-Agent rules) enforced in code.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <HygieneCard
              icon={<Hash className="w-4 h-4 text-emerald-400" />}
              title="No hard-coded outputs"
              body="Every module (scenario, fuzzy, TOPSIS) recomputes from inputs deterministically. No canned fixtures are ever returned as the algorithm result. Unit tests verify two independent runs of identical inputs are byte-identical."
            />
            <HygieneCard
              icon={<Sigma className="w-4 h-4 text-primary" />}
              title="Config-driven math"
              body="All tunables — membership breakpoints, rule weights, TOPSIS weights, simulation ranges, uncertainty scales — live as JSON under /config. Parsed + validated through zod at import; no magic numbers in algorithm source files."
            />
            <HygieneCard
              icon={<GitBranch className="w-4 h-4 text-violet-400" />}
              title="Separation of concerns"
              body="Pure algorithm modules under src/algorithms take typed inputs and return typed results (no React, no DOM, no storage). React Context only orchestrates UI-state, persistence calls, and invalidation of downstream stages."
            />
          </CardContent>
        </Card>

        <Card className="glass-panel-dark border-emerald-500/25 bg-emerald-500/5">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-lg">Phase-II Aircraft-Level Backend Workbench (FastAPI + SQLite)</CardTitle>
                <CardDescription className="mt-1">
                  Research simulation and decision-support prototype only — not an operational ATC system, certified safety system, or automatic aircraft-control system.
                </CardDescription>
              </div>
              <Button asChild size="sm">
                <NavLink to="/research/phase2">Open Phase-II Workbench <ArrowRight className="w-4 h-4 ml-1" /></NavLink>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-muted-foreground">
            <div className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-1">
              <p className="font-semibold text-foreground/90">Aircraft Model Separation</p>
              <p>S1–S6 remain operating-condition templates. Phase-II generates distinct <code className="font-mono text-primary">AircraftInput</code> records scored on fuel urgency (0.30), weather impact (0.20), delay urgency (0.20), and emergency severity (0.30); <code className="font-mono">training_value</code> is excluded.</p>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-1">
              <p className="font-semibold text-foreground/90">Priority &amp; Fair Comparison</p>
              <p>Default <code className="font-mono text-primary">topsis_only</code> sets <code className="font-mono">priority_score = topsis_score</code> and <code className="font-mono">priority_weight = 1 + 9 × priority_score</code>; fuzzy output is explanatory. Optional <code className="font-mono">blended</code> exposes <code className="font-mono">alpha</code>. FCFS, Greedy (priority-first / incremental-cost), GA, and QUBO run independently.</p>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-1">
              <p className="font-semibold text-foreground/90">QUBO-SA &amp; Shared Validator</p>
              <p>Uses a custom classical simulated annealing solver (<code className="font-mono">custom_classical_sa</code>, not D-Wave Ocean or quantum hardware). Raw lowest-energy feasibility and best feasible SA states are reported separately. One shared validator checks assignment, readiness, horizon, closure, and separation.</p>
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-3 justify-end">
          <Button asChild variant="secondary">
            <NavLink to="/research">Back to overview <ArrowRight className="w-4 h-4 ml-1" /></NavLink>
          </Button>
          <Button asChild>
            <NavLink to="/research/scenarios">Open Scenario Engine <ArrowRight className="w-4 h-4 ml-1" /></NavLink>
          </Button>
        </div>
      </div>
    </ResearchAppLayout>
  );
}

function MethodCard({
  k, title, summary, bullets, formulas, accent, icon, openLink,
}: {
  k: string; title: string; summary: string; bullets: string[]; formulas: string[];
  accent: "emerald" | "primary" | "violet"; icon: React.ReactNode; openLink: string;
}) {
  const accentCls = {
    emerald: "from-emerald-500/20 border-emerald-400/30 text-emerald-400",
    primary: "from-primary/20 border-primary/30 text-primary",
    violet:  "from-violet-500/20 border-violet-400/30 text-violet-400",
  }[accent];
  return (
    <Card className={`glass-panel-dark border-white/5 h-full flex flex-col overflow-hidden bg-gradient-to-b ${accentCls.replace(/^from-(\S+?)\/\d+.*$/, (_, c) => `from-${c}/[0.04]`)} to-transparent`}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <div className={`w-8 h-8 rounded-lg border bg-black/20 flex items-center justify-center ${accentCls.split(" ").slice(1).join(" ")}`}>{icon}</div>
            <div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{k}</div>
              <CardTitle className="text-sm md:text-base">{title}</CardTitle>
            </div>
          </div>
          <Button asChild size="sm" variant="secondary" className="text-[11px] h-7">
            <NavLink to={openLink}>Open <ArrowRight className="w-3.5 h-3.5 ml-1" /></NavLink>
          </Button>
        </div>
        <CardDescription className="mt-2 leading-relaxed">{summary}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-xs flex-1">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5">Key behaviour</div>
          <ul className="list-disc pl-4 space-y-1 text-muted-foreground leading-relaxed">
            {bullets.map((b, i) => <li key={i}>{b}</li>)}
          </ul>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5">Formulas</div>
          <div className="rounded-lg bg-black/30 border border-white/5 p-3 font-mono text-[11px] text-foreground/80 space-y-1.5 overflow-x-auto whitespace-pre">
            {formulas.map((f, i) => <div key={i}>{f}</div>)}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function HygieneCard({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="rounded-xl border border-white/5 bg-white/[0.02] p-3 space-y-1.5">
      <div className="flex items-center gap-2">
        {icon}
        <div className="text-sm font-semibold text-foreground/90">{title}</div>
      </div>
      <p className="text-muted-foreground leading-relaxed">{body}</p>
    </div>
  );
}
