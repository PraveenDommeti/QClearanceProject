import ResearchAppLayout from "@/components/ResearchAppLayout";
import { useResearch } from "@/contexts/ResearchPipelineContext";
import { SCENARIO_LABELS } from "@/types/scenario";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowRight, Brain, CircleCheck, Plane, Plus, Settings2 } from "lucide-react";
import { Link } from "react-router-dom";

export default function ResearchHome() {
  const { currentScenario, prioritizedAircraft, fuzzyStatus, topsisStatus, generate, runFuzzyAll, runTOPSIS } = useResearch();
  const flights = prioritizedAircraft;

  const startPrioritization = () => {
    if (!currentScenario) return;
    if (fuzzyStatus !== "done") runFuzzyAll();
    runTOPSIS();
  };

  return (
    <ResearchAppLayout subtitle="Build a flight scenario, then rank flights by urgency">
      <div className="space-y-5">
        <section className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold">Runway sequencing workspace</h2>
            <p className="mt-1 text-sm text-muted-foreground">Create an uncertain traffic scenario and prepare it for runway sequencing.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary" className="gap-2"><Link to="/research/phase2">Open Phase-II Backend Workbench<ArrowRight className="h-4 w-4" /></Link></Button>
            <Button onClick={generate} className="gap-2"><Plus className="h-4 w-4" />Create scenario</Button>
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <Card className="glass-panel-dark border-white/10">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">1</span>
                  <div><CardTitle className="text-base">Create a scenario</CardTitle><CardDescription>Set traffic, uncertainty, weather, and runway availability.</CardDescription></div>
                </div>
                <Badge variant="outline">Scenario setup</Badge>
              </div>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <Button asChild variant="secondary" className="gap-2"><Link to="/research/scenarios"><Settings2 className="h-4 w-4" />Configure scenario</Link></Button>
              {currentScenario && <span className="text-xs text-muted-foreground">Current scenario: {SCENARIO_LABELS[currentScenario.scenario_type]}</span>}
            </CardContent>
          </Card>

          <Card className="glass-panel-dark border-white/10">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">2</span>
                  <div><CardTitle className="text-base">Prioritize flights</CardTitle><CardDescription>Fuzzy scoring and TOPSIS rank flights by emergency priority.</CardDescription></div>
                </div>
                {topsisStatus === "done" ? <CircleCheck className="h-5 w-5 text-emerald-400" /> : <Brain className="h-5 w-5 text-muted-foreground" />}
              </div>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <Button onClick={startPrioritization} disabled={!currentScenario} className="gap-2">Run prioritization<ArrowRight className="h-4 w-4" /></Button>
              <span className="text-xs text-muted-foreground">{fuzzyStatus === "done" && topsisStatus === "done" ? "Rankings ready" : "Runs fuzzy analysis and TOPSIS"}</span>
            </CardContent>
          </Card>
        </section>

        <Card className="glass-panel-dark border-white/10">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><CardTitle className="flex items-center gap-2 text-base"><Plane className="h-4 w-4 text-primary" />Scenario flights</CardTitle><CardDescription>Flight and uncertainty data in the active scenario.</CardDescription></div>
              {currentScenario && <Badge variant="outline">{flights.length} flights · {currentScenario.uncertainty_level} uncertainty</Badge>}
            </div>
          </CardHeader>
          <CardContent>
            {!currentScenario ? (
              <div className="rounded-lg border border-dashed border-white/15 px-4 py-10 text-center">
                <p className="text-sm font-medium">No scenario created yet</p><p className="mt-1 text-xs text-muted-foreground">Create a scenario to load flight and runway data here.</p>
                <Button onClick={generate} variant="secondary" className="mt-4 gap-2"><Plus className="h-4 w-4" />Create scenario</Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead><tr className="border-b border-white/10 text-xs text-muted-foreground"><th className="px-3 py-2 font-medium">Flight</th><th className="px-3 py-2 font-medium">Aircraft</th><th className="px-3 py-2 font-medium">ETA window</th><th className="px-3 py-2 font-medium">Weather</th><th className="px-3 py-2 font-medium">Fuel</th><th className="px-3 py-2 font-medium">Emergency</th><th className="px-3 py-2 font-medium">Priority rank</th></tr></thead>
                  <tbody>{flights.map((flight) => (
                    <tr key={flight.aircraft_id} className="border-b border-white/5 last:border-0">
                      <td className="px-3 py-3 font-medium">{flight.flight_number}</td><td className="px-3 py-3">{flight.aircraft_type}</td>
                      <td className="px-3 py-3 tabular-nums">{flight.arrival_lower}–{flight.arrival_upper} min</td><td className="px-3 py-3">{flight.weather_condition}</td>
                      <td className="px-3 py-3 tabular-nums">{flight.fuel_remaining}%</td><td className="px-3 py-3">{flight.emergency_level}</td>
                      <td className="px-3 py-3">{flight.topsis_rank ? `#${flight.topsis_rank}` : "—"}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-dashed border-white/15 bg-transparent shadow-none">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div><p className="text-sm font-medium">Next phase: runway sequence comparison</p><p className="mt-1 text-xs text-muted-foreground">Use the priority order with QUBO, FCFS, GA, and Greedy, then compare runway sequences.</p></div>
            <Badge variant="outline">Sequencing phase</Badge>
          </CardContent>
        </Card>
      </div>
    </ResearchAppLayout>
  );
}
