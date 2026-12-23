import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";
import { useFlightData } from "@/contexts/FlightDataContext";
import { useResearch } from "@/contexts/ResearchPipelineContext";
import { cn } from "@/lib/utils";
import { BarChart3, BookOpen, Brain, ClipboardCheck, Cpu, FileSpreadsheet, LayoutDashboard, ListOrdered, Lock, Radio, Scale, Server, Settings2, Shield } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";

type Mode = "operations" | "research";

const modeFromPath = (p: string): Mode => (p.startsWith("/research") ? "research" : "operations");

export interface ResearchSidebarProps {
  compact?: boolean;
}

const RESEARCH_NAV: Array<{
  to: string;
  label: string;
  icon: React.ReactNode;
  available: boolean;
  phase: string;
}> = [
  { to: "/research/phase2", label: "Phase-II Workbench", icon: <Server className="w-4 h-4" />, available: true, phase: "API" },
  { to: "/research", label: "Research Overview", icon: <LayoutDashboard className="w-4 h-4" />, available: true, phase: "Intro" },
  { to: "/research/scenarios", label: "Scenario Generator", icon: <FileSpreadsheet className="w-4 h-4" />, available: true, phase: "M1" },
  { to: "/research/fuzzy", label: "Fuzzy Prioritization", icon: <Brain className="w-4 h-4" />, available: true, phase: "M2" },
  { to: "/research/topsis", label: "TOPSIS Ranking", icon: <Scale className="w-4 h-4" />, available: true, phase: "M3" },
  { to: "/research/sequencing", label: "Baseline Sequencing", icon: <ListOrdered className="w-4 h-4" />, available: true, phase: "M4" },
  { to: "/research/optimization", label: "GA + QUBO", icon: <Cpu className="w-4 h-4" />, available: true, phase: "M5" },
  { to: "/research/review", label: "Human Review", icon: <ClipboardCheck className="w-4 h-4" />, available: true, phase: "M6" },
  { to: "/research/evaluation", label: "Model Evaluation", icon: <BarChart3 className="w-4 h-4" />, available: true, phase: "M7" },
  { to: "/research/methodology", label: "Methodology", icon: <BookOpen className="w-4 h-4" />, available: true, phase: "Doc" },
];

export default function Sidebar() {
  const loc = useLocation();
  const mode = modeFromPath(loc.pathname);
  const { user, logout } = useAuth();
  const { lastUpdate, clearances } = useFlightData();
  const { currentScenario, baselineResults, optimizationResults, evaluationReady } = useResearch();

  return (
    <TooltipProvider delayDuration={150}>
      <aside className="w-16 md:w-64 glass-panel-dark flex flex-col shrink-0 border-r border-border h-screen sticky top-0 overflow-y-auto">
        {/* Brand */}
        <div className="px-3 md:px-5 py-4 border-b border-border flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-emerald-500 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4 text-primary-foreground" />
          </div>
          <div className="hidden md:block min-w-0">
            <p className="text-sm font-bold text-gradient leading-tight">QClearance</p>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Research Framework</p>
          </div>
        </div>

        {/* Mode switch */}
        <div className="px-3 md:px-5 py-3 grid grid-cols-2 gap-1">
          <NavLink
            to="/dashboard"
            className={({ isActive }) =>
              cn(
                "text-[10px] md:text-xs font-medium rounded-lg py-2 text-center transition-colors uppercase tracking-wider",
                !modeFromPath(window.location.pathname).startsWith("research") || isActive
                  ? "bg-primary/15 text-primary border border-primary/30"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted border border-transparent",
              )
            }
          >
            <Radio className="w-3 h-3 mx-auto md:inline md:mr-1.5 md:align-middle" />
            <span className="md:align-middle">Ops</span>
          </NavLink>
          <NavLink
            to="/research"
            className={({ isActive }) =>
              cn(
                "text-[10px] md:text-xs font-medium rounded-lg py-2 text-center transition-colors uppercase tracking-wider",
                isActive
                  ? "bg-emerald-500/15 text-emerald-400 border border-emerald-400/30"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted border border-transparent",
              )
            }
          >
            <Brain className="w-3 h-3 mx-auto md:inline md:mr-1.5 md:align-middle" />
            <span className="md:align-middle">Research</span>
          </NavLink>
        </div>

        {/* Nav list */}
        <nav className="px-2 md:px-3 py-2 flex-1 flex flex-col gap-1">
          {mode === "research" ? (
            RESEARCH_NAV.map((item) => {
              const gatedAvailable = item.available
                || (item.to === "/research/evaluation" && (evaluationReady || optimizationResults.length > 0 || baselineResults.length > 0 || currentScenario !== null));
              const gateText = item.to === "/research/evaluation" ? "Complete TOPSIS ranking first" : "Create scenario first";
              const content = (
                <NavLink
                  key={item.to}
                  to={gatedAvailable ? item.to : "#"}
                  end={item.to === "/research"}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 rounded-lg py-2 md:py-2.5 px-2 md:px-3 text-xs md:text-sm transition-colors group",
                      gatedAvailable
                        ? isActive
                          ? "bg-primary/15 text-primary border border-primary/30"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted border border-transparent"
                        : "text-muted-foreground/50 cursor-not-allowed border border-transparent",
                    )
                  }
                  onClick={(e) => !gatedAvailable && e.preventDefault()}
                >
                  <span
                    className={cn(
                      "w-8 h-8 md:w-7 md:h-7 rounded-lg flex items-center justify-center shrink-0",
                      gatedAvailable ? "bg-muted" : "bg-muted opacity-60",
                    )}
                  >
                    {item.icon}
                  </span>
                  <div className="hidden md:flex flex-col min-w-0 flex-1">
                    <span className="font-medium truncate">{item.label}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {gatedAvailable ? `Phase ${item.phase}` : `Phase ${item.phase} • ${item.available ? "Coming Soon" : "Locked"}`}
                    </span>
                  </div>
                  {!gatedAvailable && (
                    <Lock className="w-3 h-3 text-muted-foreground/60 hidden md:block shrink-0" />
                  )}
                </NavLink>
              );
              return gatedAvailable ? (
                <div key={item.to}>{content}</div>
              ) : (
                <Tooltip key={item.to}>
                  <TooltipTrigger asChild className="w-full">{content}</TooltipTrigger>
                  <TooltipContent side="right">
                    {item.available ? `Module reserved for Phase ${item.phase}` : gateText}
                  </TooltipContent>
                </Tooltip>
              );
            })
          ) : (
            <div className="px-3 py-6 text-center text-muted-foreground text-xs">
              <p className="mb-2 text-foreground/80 font-medium">Operations mode</p>
              <p>Navigate via top tabs on the dashboard.</p>
              <p className="mt-4 text-[10px] uppercase tracking-widest">Modules in this mode</p>
              <ul className="text-left mt-2 space-y-1 text-[11px] text-muted-foreground/80">
                <li>• Live Queue</li>
                <li>• Slot Requests</li>
                <li>• Agent Analysis</li>
                <li>• Quantum Check</li>
                <li>• Decisions</li>
                <li>• Audit Trail</li>
              </ul>
            </div>
          )}
        </nav>

        {/* Footer / user */}
        <div className="px-3 md:px-5 py-3 border-t border-border space-y-2">
          {mode !== "research" && (
            <div className="hidden md:block text-[10px] text-muted-foreground space-y-0.5">
              <div className="flex justify-between">
                <span>Last Update</span>
                <span className="text-foreground/80">{lastUpdate.toLocaleTimeString()}</span>
              </div>
              <div className="flex justify-between">
                <span>Active Clearances</span>
                <span className="text-primary font-medium">{clearances.filter((c) => c.status !== "completed").length}</span>
              </div>
            </div>
          )}
          {user && (
              <div className="flex items-center gap-2 pt-2 border-t border-border">
              <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center shrink-0">
                <span className="text-[10px] font-bold uppercase">{user.name.split(" ").map((s) => s[0]).join("").slice(0, 2)}</span>
              </div>
              <div className="hidden md:block text-xs min-w-0 flex-1">
                <p className="font-medium truncate">{user.name}</p>
                <p className="text-[10px] text-muted-foreground capitalize">{user.role} • {user.badge}</p>
              </div>
              <NavLink
                to="/research/settings"
                className={({ isActive }) =>
                  cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center transition-colors",
                    isActive
                      ? "bg-primary/15 text-primary"
                      : "bg-secondary/50 text-muted-foreground hover:bg-primary/10 hover:text-primary",
                  )
                }
                title="Research Settings"
                aria-label="Research Settings"
              >
                <Settings2 className="w-3.5 h-3.5" />
              </NavLink>
              <button
                onClick={logout}
                className="ml-auto w-8 h-8 rounded-lg bg-secondary/50 hover:bg-destructive/20 flex items-center justify-center transition-colors group shrink-0"
                title="Sign Out"
              >
                <Lock className="w-3.5 h-3.5 text-muted-foreground group-hover:text-destructive rotate-90" />
              </button>
            </div>
          )}
        </div>
      </aside>
    </TooltipProvider>
  );
}
