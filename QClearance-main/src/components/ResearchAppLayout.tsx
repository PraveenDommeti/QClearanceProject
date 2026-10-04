import Sidebar from "@/components/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import { useFlightData } from "@/contexts/FlightDataContext";
import { cn } from "@/lib/utils";
import { Brain, LogOut, Radio, Shield, User } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";

interface ResearchAppLayoutProps {
  children: React.ReactNode;
  subtitle?: string;
}

export default function ResearchAppLayout({ children, subtitle }: ResearchAppLayoutProps) {
  const { user, logout } = useAuth();
  const { lastUpdate, clearances } = useFlightData();
  const loc = useLocation();
  const isResearch = loc.pathname.startsWith("/research");

  return (
    <div className="min-h-screen bg-background flex">
      {/* Sidebar - shared mode-aware component */}
      <Sidebar />

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="px-4 md:px-6 py-3 flex items-center justify-between border-b border-border flex-shrink-0 gap-4">
          <div className="flex items-center gap-3 md:gap-4 min-w-0">
            <div className="w-9 md:w-10 h-9 md:h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-primary flex items-center justify-center shrink-0">
              <Shield className="w-4 md:w-5 h-4 md:h-5 text-primary-foreground" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg md:text-2xl font-bold text-gradient leading-tight">
                {isResearch ? "Research Framework" : "QClearance"}
              </h1>
              <p className="text-[10px] md:text-xs text-muted-foreground">
                {subtitle ??
                  (isResearch
                    ? "Academic Prototype — Not Operational Aviation Use"
                    : "Quantum-Enhanced Aviation Safety Monitoring")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 md:gap-4">
            <NavLink
              to="/dashboard"
              className={({ isActive }) =>
                cn(
                  "hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 md:py-2 rounded-lg border text-xs font-medium transition-colors",
                  !isResearch || isActive
                    ? "bg-primary/10 border-primary/30 text-primary"
                    : "border-border text-muted-foreground hover:text-foreground hover:bg-muted",
                )
              }
            >
              <Radio className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Operations</span>
            </NavLink>
            <NavLink
              to="/research"
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 md:py-2 rounded-lg border text-xs font-medium transition-colors",
                  isResearch || isActive
                    ? "bg-emerald-500/10 border-emerald-400/30 text-emerald-400"
                    : "border-border text-muted-foreground hover:text-foreground hover:bg-muted",
                )
              }
              end
            >
              <Brain className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Research</span>
            </NavLink>

            <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 bg-success/10 border border-success/30 rounded-lg">
              <Radio className="w-3.5 h-3.5 text-success animate-pulse" />
              <span className="text-[11px] font-medium text-success">LIVE</span>
            </div>
            <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 bg-primary/10 border border-primary/30 rounded-lg">
              <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              <span className="text-[11px] font-medium text-primary">ADVISORY MODE</span>
            </div>
            <div className="text-right hidden 2xl:block">
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Scenario Status</p>
              <p className="text-xs font-medium text-foreground">
                {isResearch ? "Synthetic Research Data" : "DXB INTL • RWY 08L/26R"}
              </p>
            </div>

            {user && (
              <div className="flex items-center gap-2 md:gap-3 pl-3 md:pl-4 border-l border-border">
                <div className="text-right hidden md:block min-w-0">
                  <p className="text-xs font-medium text-foreground truncate max-w-[120px]">{user.name}</p>
                  <p className="text-[10px] text-muted-foreground capitalize">{user.role} • {user.badge}</p>
                </div>
                <div className="w-8 md:w-9 h-8 md:h-9 rounded-lg bg-secondary flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-muted-foreground" />
                </div>
                <button
                  onClick={logout}
                  className="w-8 md:w-9 h-8 md:h-9 rounded-lg bg-secondary/50 hover:bg-destructive/20 flex items-center justify-center transition-all group shrink-0"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5 text-muted-foreground group-hover:text-destructive" />
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-auto" onClick={() => user?.id && undefined}>
          <div className="max-w-[1800px] mx-auto p-4 md:p-6">{children}</div>
        </main>

        <footer className="px-4 md:px-6 py-2.5 md:py-3 border-t border-border flex flex-wrap items-center justify-between text-[10px] md:text-xs text-muted-foreground flex-shrink-0 gap-2">
          <div className="flex flex-wrap items-center gap-3 md:gap-6">
            <span>Last Update: {lastUpdate.toLocaleTimeString()}</span>
            <span className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-success" />
              All Systems Operational
            </span>
            {!isResearch && (
              <span className="flex items-center gap-2">
                <span>Active Clearances:</span>
                <span className="text-primary font-medium">
                  {clearances.filter((c) => c.status !== "completed").length}
                </span>
              </span>
            )}
            {isResearch && (
              <span className="flex items-center gap-2">
                <span>Framework:</span>
                <span className="text-emerald-400 font-medium">Scenario → Fuzzy → TOPSIS</span>
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 md:gap-6">
            <span>Latency: 24ms</span>
            <span>Session: RSRCH-001</span>
            <span className="text-primary font-medium">Synthetic Data Only</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
