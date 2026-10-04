import ResearchAppLayout from "@/components/ResearchAppLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useResearch } from "@/contexts/ResearchPipelineContext";
import { SCENARIO_LABELS, type Scenario } from "@/types/scenario";
import type { Aircraft, AircraftType, Runway, UncertaintyLevel, WeatherCondition } from "@/types/aircraft";
import { ArrowRight, Check, GitCompare, Minus, Play, Plus, Settings2, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { toast } from "sonner";

const AIRLINES = ["Emirates", "Qatar Airways", "Etihad", "Flydubai", "Air Arabia"];
const WEATHER: WeatherCondition[] = ["Clear", "Cloudy", "Moderate", "Severe", "Extreme"];
const TYPES: AircraftType[] = ["Light", "Medium", "Heavy", "Super"];

function updateScenarioAircraft(scenario: Scenario, aircraft: Aircraft[]): Scenario {
  return { ...scenario, aircraft, aircraft_count: aircraft.length };
}

export default function Dashboard() {
  const { currentScenario, currentConfig, setCurrentConfig, generate, setScenario, fuzzyStatus, topsisStatus } = useResearch();
  const [weather, setWeather] = useState<WeatherCondition>("Clear");
  const [traffic, setTraffic] = useState("Medium");
  const [runwayStatus, setRunwayStatus] = useState<Runway["status"]>("AVAILABLE");
  const [startTime, setStartTime] = useState("08:00");
  const [newAirline, setNewAirline] = useState(AIRLINES[0]);
  const [newFlight, setNewFlight] = useState("QCA-101");
  const [newType, setNewType] = useState<AircraftType>("Medium");

  const aircraft = currentScenario?.aircraft ?? [];
  const runwayCount = currentScenario?.runways.length ?? 0;
  const phase = useMemo(() => ({
    scenario: Boolean(currentScenario),
    prioritization: fuzzyStatus === "done" && topsisStatus === "done",
  }), [currentScenario, fuzzyStatus, topsisStatus]);

  const generateScenario = () => {
    const generated = generate();
    if (!generated) return;
    const severity = WEATHER.indexOf(weather) * 2;
    const trafficOffset = traffic === "High" ? 12 : traffic === "Low" ? -4 : 0;
    const configured = generated.aircraft.map((item, index) => ({
      ...item,
      airline: AIRLINES[index % AIRLINES.length],
      arrival_estimate: Math.max(1, item.arrival_estimate + trafficOffset),
      arrival_lower: Math.max(0, item.arrival_lower + trafficOffset),
      arrival_upper: item.arrival_upper + trafficOffset,
      weather_condition: weather,
      weather_severity: severity,
    }));
    setScenario({ ...generated, aircraft: configured, description: `${SCENARIO_LABELS[generated.scenario_type]} • ${traffic} traffic • ${weather} weather` });
    toast.success("Scenario ready", { description: "Review the flights, then start Phase 2." });
  };

  const addAircraft = () => {
    if (!currentScenario) { toast.warning("Generate a scenario first"); return; }
    const id = `AC-${String(aircraft.length + 1).padStart(2, "0")}`;
    const item: Aircraft = {
      aircraft_id: id, airline: newAirline, flight_number: newFlight || id, aircraft_type: newType,
      arrival_estimate: 30, arrival_lower: 25, arrival_upper: 35, fuel_remaining: 70, fuel_criticality: 4,
      passenger_priority: 5, emergency_level: 2, weather_condition: weather, weather_severity: WEATHER.indexOf(weather) * 2,
      runway_occupancy_time: 2, required_separation: 3, training_value: 5, risk: 4, complexity: 4,
    };
    setScenario(updateScenarioAircraft(currentScenario, [...aircraft, item]));
    setNewFlight(`QCA-${101 + aircraft.length + 1}`);
  };

  const removeAircraft = (id: string) => {
    if (!currentScenario || aircraft.length <= 1) return;
    setScenario(updateScenarioAircraft(currentScenario, aircraft.filter((item) => item.aircraft_id !== id)));
  };

  const applyConditions = () => {
    if (!currentScenario) return;
    setScenario({
      ...currentScenario,
      runways: currentScenario.runways.map((runway) => ({ ...runway, status: runwayStatus })),
      aircraft: aircraft.map((item) => ({ ...item, weather_condition: weather, weather_severity: WEATHER.indexOf(weather) * 2 })),
      description: `${SCENARIO_LABELS[currentScenario.scenario_type]} • ${traffic} traffic • ${weather} weather • starts ${startTime}`,
    });
    toast.success("Scenario conditions updated");
  };

  return (
    <ResearchAppLayout subtitle="Build an uncertainty scenario, prioritize flights, then compare runway sequences">
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div><h2 className="text-2xl font-semibold">Runway sequencing dashboard</h2><p className="text-sm text-muted-foreground mt-1">One workspace for the full scenario-to-sequence workflow.</p></div>
          <Badge variant="outline" className="text-xs">Synthetic data only</Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[["1", "Create scenario", phase.scenario ? "Ready" : "Start here", "bg-primary/15 text-primary"], ["2", "Fuzzy + TOPSIS", phase.prioritization ? "Complete" : "Waiting for Phase 1", "bg-emerald-500/15 text-emerald-400"], ["3", "Algorithms + compare", "FCFS · Greedy · GA · QUBO", "bg-orange-500/15 text-orange-400"]].map(([number, title, status, style]) => <div key={number} className="rounded-xl border border-white/10 bg-card/60 p-4 flex items-center gap-3"><div className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold ${style}`}>{number}</div><div><div className="font-medium text-sm">{title}</div><div className="text-xs text-muted-foreground">{status}</div></div></div>)}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[330px_1fr] gap-4">
          <Card className="glass-panel-dark border-white/5"><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Settings2 className="w-5 h-5 text-primary" /> Scenario setup</CardTitle><CardDescription>Define the conditions that create uncertainty.</CardDescription></CardHeader><CardContent className="space-y-4">
            <div className="space-y-1.5"><Label>Scenario type</Label><Select value={currentConfig.scenarioType} onValueChange={(value) => setCurrentConfig({ scenarioType: value as typeof currentConfig.scenarioType })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{(Object.keys(SCENARIO_LABELS) as Array<keyof typeof SCENARIO_LABELS>).map((key) => <SelectItem key={key} value={key}>{key} · {SCENARIO_LABELS[key]}</SelectItem>)}</SelectContent></Select></div>
            <div className="grid grid-cols-2 gap-3"><div className="space-y-1.5"><Label>Flights</Label><Input type="number" min={1} max={50} value={currentConfig.aircraftCount} onChange={(event) => setCurrentConfig({ aircraftCount: Math.max(1, Math.min(50, Number(event.target.value))) })} /></div><div className="space-y-1.5"><Label>Uncertainty</Label><Select value={currentConfig.uncertaintyLevel} onValueChange={(value) => setCurrentConfig({ uncertaintyLevel: value as UncertaintyLevel })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["LOW", "MEDIUM", "HIGH"].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div></div>
            <div className="grid grid-cols-2 gap-3"><div className="space-y-1.5"><Label>Start time</Label><Input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} /></div><div className="space-y-1.5"><Label>Traffic</Label><Select value={traffic} onValueChange={setTraffic}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["Low", "Medium", "High"].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div></div>
            <div className="space-y-1.5"><Label>Climate / weather</Label><Select value={weather} onValueChange={(value) => setWeather(value as WeatherCondition)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{WEATHER.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-1.5"><Label>Runway availability</Label><Select value={runwayStatus} onValueChange={(value) => setRunwayStatus(value as Runway["status"])}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["AVAILABLE", "CLOSED", "MAINTENANCE"].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div>
            <div className="flex gap-2"><Button className="flex-1 gap-2" onClick={generateScenario}><Play className="w-4 h-4" /> Generate</Button><Button variant="secondary" onClick={applyConditions} disabled={!currentScenario}>Apply changes</Button></div>
          </CardContent></Card>

          <div className="space-y-4"><Card className="glass-panel-dark border-white/5"><CardHeader className="pb-3"><div className="flex items-center justify-between gap-3 flex-wrap"><div><CardTitle className="text-lg">Airlines and flights</CardTitle><CardDescription>{currentScenario ? `${currentScenario.scenario_id} · ${aircraft.length} flights · ${runwayCount} runway(s)` : "Generate a scenario to load the airline data."}</CardDescription></div>{currentScenario && <Badge variant="outline">{currentScenario.uncertainty_level} uncertainty</Badge>}</div></CardHeader><CardContent className="p-0"><div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Airline</TableHead><TableHead>Flight</TableHead><TableHead>Type</TableHead><TableHead>ETA window</TableHead><TableHead>Risk</TableHead><TableHead className="w-12" /></TableRow></TableHeader><TableBody>{aircraft.map((item) => <TableRow key={item.aircraft_id}><TableCell className="font-medium">{item.airline ?? "Synthetic carrier"}</TableCell><TableCell>{item.flight_number}</TableCell><TableCell><Badge variant="outline" className="text-[10px]">{item.aircraft_type}</Badge></TableCell><TableCell className="font-mono text-xs">{item.arrival_lower.toFixed(0)}–{item.arrival_upper.toFixed(0)} min</TableCell><TableCell>{item.risk.toFixed(1)}/10</TableCell><TableCell><Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => removeAircraft(item.aircraft_id)} disabled={aircraft.length <= 1} title="Remove flight"><Trash2 className="w-3.5 h-3.5" /></Button></TableCell></TableRow>)}{!currentScenario && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-10">No scenario loaded.</TableCell></TableRow>}</TableBody></Table></div></CardContent></Card>
            <Card className="glass-panel-dark border-white/5"><CardContent className="pt-5"><div className="flex items-end gap-3 flex-wrap"><div className="space-y-1.5"><Label>Airline</Label><Select value={newAirline} onValueChange={setNewAirline}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent>{AIRLINES.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1.5"><Label>Flight number</Label><Input className="w-32" value={newFlight} onChange={(event) => setNewFlight(event.target.value)} /></div><div className="space-y-1.5"><Label>Aircraft</Label><Select value={newType} onValueChange={(value) => setNewType(value as AircraftType)}><SelectTrigger className="w-32"><SelectValue /></SelectTrigger><SelectContent>{TYPES.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div><Button variant="secondary" className="gap-2" onClick={addAircraft}><Plus className="w-4 h-4" /> Add flight</Button></div></CardContent></Card></div>
        </div>

        <Card className="glass-panel-dark border-white/5"><CardHeader><CardTitle className="text-lg">Run the pipeline</CardTitle><CardDescription>Each phase uses the output from the phase before it.</CardDescription></CardHeader><CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3"><PhaseAction number="1" title="Scenario" detail="Flights + uncertainty inputs" done={phase.scenario} /><PhaseAction number="2" title="Fuzzy + TOPSIS" detail="Emergency priority order" done={phase.prioritization} action={<NavLink to="/research/fuzzy"><Button size="sm" className="gap-1" disabled={!phase.scenario}>Start <ArrowRight className="w-3.5 h-3.5" /></Button></NavLink>} /><PhaseAction number="3" title="Sequence comparison" detail="FCFS, Greedy, GA and QUBO" done={false} action={<NavLink to="/research/sequencing"><Button size="sm" variant="secondary" className="gap-1" disabled={!phase.prioritization}>Open <GitCompare className="w-3.5 h-3.5" /></Button></NavLink>} /></CardContent></Card>
      </div>
    </ResearchAppLayout>
  );
}

function PhaseAction({ number, title, detail, done, action }: { number: string; title: string; detail: string; done: boolean; action?: React.ReactNode }) {
  return <div className="rounded-lg border border-white/10 bg-white/[0.02] p-4"><div className="flex items-center justify-between"><div className="flex items-center gap-2"><div className="w-7 h-7 rounded-md bg-primary/15 text-primary flex items-center justify-center text-sm font-bold">{number}</div><span className="font-medium text-sm">{title}</span></div>{done ? <Check className="w-4 h-4 text-emerald-400" /> : <Minus className="w-4 h-4 text-muted-foreground" />}</div><p className="text-xs text-muted-foreground mt-2">{detail}</p>{action && <div className="mt-3">{action}</div>}</div>;
}
