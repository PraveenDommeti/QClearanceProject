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
import { isDeclaredEmergency, MAX_SCENARIO_AIRCRAFT, type Aircraft, type AircraftType, type Runway, type UncertaintyLevel, type WeatherCondition } from "@/types/aircraft";
import { ArrowRight, Check, CheckCircle2, GitCompare, Lightbulb, Minus, Play, Plus, Settings2, Trash2, UserRound } from "lucide-react";
import { Fragment, useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { toast } from "sonner";

const AIRLINES = ["Emirates", "Qatar Airways", "Etihad", "Flydubai", "Air Arabia"];
const WEATHER: WeatherCondition[] = ["Clear", "Cloudy", "Moderate", "Severe", "Extreme"];
const TYPES: AircraftType[] = ["Light", "Medium", "Heavy", "Super"];

function updateScenarioAircraft(scenario: Scenario, aircraft: Aircraft[]): Scenario {
  return { ...scenario, aircraft, aircraft_count: aircraft.length };
}

export default function Dashboard() {
  const { currentScenario, currentConfig, setCurrentConfig, generate, setScenario, fuzzyStatus, topsisStatus, prioritizedAircraft, baselineResults, optimizationResults, allEvaluationResults, humanReviewState, initHumanReview, acceptHumanReview, rejectHumanReview } = useResearch();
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

  const candidates = useMemo(() => [...optimizationResults, ...baselineResults], [optimizationResults, baselineResults]);
  useEffect(() => {
    if (!humanReviewState && candidates.length > 0) {
      initHumanReview();
    }
  }, [humanReviewState, candidates, initHumanReview]);
  const reviewedSequence = humanReviewState?.currentSequence ?? candidates.find((result) => result.method === "GA")?.sequence ?? candidates.find((result) => result.method === "QUBO")?.sequence ?? candidates[0]?.sequence ?? [];
  const reviewedMethod = humanReviewState?.baseMethod ?? candidates.find((result) => result.method === "GA")?.method ?? candidates.find((result) => result.method === "QUBO")?.method ?? candidates[0]?.method;
  const rationale = useMemo(() => {
    const emergencies = prioritizedAircraft.filter(isDeclaredEmergency).sort((a, b) => b.emergency_level - a.emergency_level);
    const ranked = prioritizedAircraft.slice().sort((a, b) => (b.topsis_score ?? 0) - (a.topsis_score ?? 0));
    return [emergencies[0] ? `${emergencies[0].aircraft_id} has emergency level ${emergencies[0].emergency_level}.` : "No aircraft in this scenario has an emergency flag.", ranked[0] ? `${ranked[0].aircraft_id} ranks first by TOPSIS${ranked[0].topsis_score == null ? "" : ` (score ${ranked[0].topsis_score.toFixed(3)})`}.` : "TOPSIS ranking has not been run.", currentScenario ? `${currentScenario.runways.filter((runway) => runway.status === "AVAILABLE").length} of ${currentScenario.runways.length} runways are available.` : "Runway availability is not configured."];
  }, [prioritizedAircraft, currentScenario]);
  const evaluationResults = useMemo(() => allEvaluationResults.filter((result) => ["FCFS", "GREEDY", "GA", "QUBO"].includes(result.method)), [allEvaluationResults]);
  const emergencyResponse = (result: typeof evaluationResults[number]) => {
    const emergencyIds = new Set(prioritizedAircraft.filter(isDeclaredEmergency).map((flight) => flight.aircraft_id));
    return result.rows?.find((row) => emergencyIds.has(row.aircraft_id))?.scheduled_time ?? null;
  };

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
    if (aircraft.length >= MAX_SCENARIO_AIRCRAFT) { toast.warning(`A scenario can contain at most ${MAX_SCENARIO_AIRCRAFT} aircraft`); return; }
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
            <div className="grid grid-cols-2 gap-3"><div className="space-y-1.5"><Label>Flights (max {MAX_SCENARIO_AIRCRAFT})</Label><Input type="number" min={1} max={MAX_SCENARIO_AIRCRAFT} value={currentConfig.aircraftCount} onChange={(event) => setCurrentConfig({ aircraftCount: Math.max(1, Math.min(MAX_SCENARIO_AIRCRAFT, Number(event.target.value))) })} /></div><div className="space-y-1.5"><Label>Uncertainty</Label><Select value={currentConfig.uncertaintyLevel} onValueChange={(value) => setCurrentConfig({ uncertaintyLevel: value as UncertaintyLevel })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["LOW", "MEDIUM", "HIGH"].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div></div>
            <div className="grid grid-cols-2 gap-3"><div className="space-y-1.5"><Label>Start time</Label><Input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} /></div><div className="space-y-1.5"><Label>Traffic</Label><Select value={traffic} onValueChange={setTraffic}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["Low", "Medium", "High"].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div></div>
            <div className="space-y-1.5"><Label>Climate / weather</Label><Select value={weather} onValueChange={(value) => setWeather(value as WeatherCondition)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{WEATHER.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-1.5"><Label>Runway availability</Label><Select value={runwayStatus} onValueChange={(value) => setRunwayStatus(value as Runway["status"])}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["AVAILABLE", "CLOSED", "MAINTENANCE"].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div>
            <div className="flex gap-2"><Button className="flex-1 gap-2" onClick={generateScenario}><Play className="w-4 h-4" /> Generate</Button><Button variant="secondary" onClick={applyConditions} disabled={!currentScenario}>Apply changes</Button></div>
          </CardContent></Card>

          <div className="space-y-4"><Card className="glass-panel-dark border-white/5"><CardHeader className="pb-3"><div className="flex items-center justify-between gap-3 flex-wrap"><div><CardTitle className="text-lg">Airlines and flights</CardTitle><CardDescription>{currentScenario ? `${currentScenario.scenario_id} · ${aircraft.length} flights · ${runwayCount} runway(s)` : "Generate a scenario to load the airline data."}</CardDescription></div>{currentScenario && <Badge variant="outline">{currentScenario.uncertainty_level} uncertainty</Badge>}</div></CardHeader><CardContent className="p-0"><div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Airline</TableHead><TableHead>Flight</TableHead><TableHead>Type</TableHead><TableHead>ETA window</TableHead><TableHead>Risk</TableHead><TableHead className="w-12" /></TableRow></TableHeader><TableBody>{aircraft.map((item) => <TableRow key={item.aircraft_id}><TableCell className="font-medium">{item.airline ?? "Synthetic carrier"}</TableCell><TableCell>{item.flight_number}</TableCell><TableCell><Badge variant="outline" className="text-[10px]">{item.aircraft_type}</Badge></TableCell><TableCell className="font-mono text-xs">{item.arrival_lower.toFixed(0)}–{item.arrival_upper.toFixed(0)} min</TableCell><TableCell>{item.risk.toFixed(1)}/10</TableCell><TableCell><Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => removeAircraft(item.aircraft_id)} disabled={aircraft.length <= 1} title="Remove flight"><Trash2 className="w-3.5 h-3.5" /></Button></TableCell></TableRow>)}{!currentScenario && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-10">No scenario loaded.</TableCell></TableRow>}</TableBody></Table></div></CardContent></Card>
            <Card className="glass-panel-dark border-white/5"><CardContent className="pt-5"><div className="flex items-end gap-3 flex-wrap"><div className="space-y-1.5"><Label>Airline</Label><Select value={newAirline} onValueChange={setNewAirline}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent>{AIRLINES.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1.5"><Label>Flight number</Label><Input className="w-32" value={newFlight} onChange={(event) => setNewFlight(event.target.value)} /></div><div className="space-y-1.5"><Label>Aircraft</Label><Select value={newType} onValueChange={(value) => setNewType(value as AircraftType)}><SelectTrigger className="w-32"><SelectValue /></SelectTrigger><SelectContent>{TYPES.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div><Button variant="secondary" className="gap-2" onClick={addAircraft} disabled={aircraft.length >= MAX_SCENARIO_AIRCRAFT}><Plus className="w-4 h-4" /> Add flight</Button></div></CardContent></Card></div>
        </div>

        <Card className="glass-panel-dark border-white/5"><CardHeader><CardTitle className="text-lg">Run the pipeline</CardTitle><CardDescription>Each phase uses the output from the phase before it.</CardDescription></CardHeader><CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3"><PhaseAction number="1" title="Scenario" detail="Flights + uncertainty inputs" done={phase.scenario} /><PhaseAction number="2" title="Fuzzy + TOPSIS" detail="Emergency priority order" done={phase.prioritization} action={<NavLink to="/research/fuzzy"><Button size="sm" className="gap-1" disabled={!phase.scenario}>Start <ArrowRight className="w-3.5 h-3.5" /></Button></NavLink>} /><PhaseAction number="3" title="Sequence comparison" detail="FCFS, Greedy, GA and QUBO" done={false} action={<NavLink to="/research/sequencing"><Button size="sm" variant="secondary" className="gap-1" disabled={!phase.prioritization}>Open <GitCompare className="w-3.5 h-3.5" /></Button></NavLink>} /></CardContent></Card>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <Card className="glass-panel-dark border-white/10 overflow-hidden">
            <CardHeader className="bg-gradient-to-r from-violet-500/15 to-indigo-500/10 border-b border-white/10 pb-4"><CardTitle className="flex items-center gap-2 text-base"><UserRound className="w-4 h-4 text-violet-300" />Human Review — Recommended Sequence</CardTitle><CardDescription>Proposal and rationale from the current scenario and computed sequence.</CardDescription></CardHeader>
            <CardContent className="p-4 space-y-4">
              {!reviewedSequence.length ? <p className="text-sm text-muted-foreground py-5">Run the sequencing comparison to create a controller proposal.</p> : <>
                <div className="rounded-lg border border-emerald-400/20 bg-emerald-400/[0.04] p-3"><div className="flex items-center justify-between gap-2 mb-3"><span className="text-sm font-semibold">Recommended sequence ({reviewedMethod})</span><Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/30">{humanReviewState?.status === "accepted" ? "Approved" : humanReviewState?.status === "rejected" ? "Rejected" : "Selected"}</Badge></div><div className="flex flex-wrap items-center gap-1.5">{reviewedSequence.map((id, index) => <Fragment key={`${id}-${index}`}>{index > 0 && <ArrowRight className="w-3 h-3 text-muted-foreground" />}<span className="rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-xs font-semibold">{id}</span></Fragment>)}</div></div>
                <div className="space-y-2"><h3 className="flex items-center gap-2 text-sm font-semibold"><Lightbulb className="w-4 h-4 text-amber-300" />Rationale</h3><ul className="list-disc pl-5 space-y-1 text-xs text-muted-foreground">{rationale.map((item) => <li key={item}>{item}</li>)}<li>{currentScenario?.runways.some((runway) => runway.status === "AVAILABLE") ? "At least one runway is marked available; schedule feasibility is shown in the method results." : "No runway is marked available."}</li></ul></div>
                <div className="border-t border-white/10 pt-3"><div className="flex items-center justify-between mb-2"><h3 className="text-sm font-semibold">Controller decision</h3>{humanReviewState?.status === "accepted" && <span className="text-xs text-emerald-300 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" />Decision recorded</span>}</div><div className="grid grid-cols-3 gap-2"><Button className="bg-emerald-600 hover:bg-emerald-700" disabled={!humanReviewState || humanReviewState.status !== "draft" || !candidates.find((result) => result.method === humanReviewState.baseMethod)?.feasible} onClick={() => acceptHumanReview("Approved from dashboard")}><Check className="w-3.5 h-3.5 mr-1" />Approve</Button><NavLink to="/research/review"><Button variant="secondary" className="w-full" disabled={!reviewedSequence.length}>Modify</Button></NavLink><Button variant="destructive" disabled={!humanReviewState || humanReviewState.status !== "draft"} onClick={() => rejectHumanReview("Rejected from dashboard")}><Minus className="w-3.5 h-3.5 mr-1" />Reject</Button></div></div>
              </>}
            </CardContent>
          </Card>
          <Card className="glass-panel-dark border-white/10 overflow-hidden">
            <CardHeader className="bg-gradient-to-r from-sky-500/15 to-blue-500/10 border-b border-white/10 pb-4"><CardTitle className="flex items-center gap-2 text-base"><GitCompare className="w-4 h-4 text-sky-300" />Performance Metrics — All Methods</CardTitle><CardDescription>Calculated from stored sequence evaluations for this scenario.</CardDescription></CardHeader>
            <CardContent className="p-4 space-y-4">
              {evaluationResults.length === 0 ? <p className="text-sm text-muted-foreground py-5">No method results yet. Run the sequence comparison to populate this table.</p> : <>
                <div className="overflow-x-auto rounded-lg border border-white/10"><Table><TableHeader><TableRow><TableHead>Method</TableHead><TableHead className="text-right">Avg. delay (min) ↓</TableHead><TableHead className="text-right">Emergency response (min) ↓</TableHead><TableHead className="text-right">Schedule violations ↓</TableHead><TableHead className="text-right">Emergency priority ↓</TableHead><TableHead className="text-right">TOPSIS inversions ↓</TableHead><TableHead className="text-right">Compute (ms) ↓</TableHead></TableRow></TableHeader><TableBody>{evaluationResults.map((result) => <TableRow key={result.method}><TableCell><Badge variant="outline">{result.method}</Badge></TableCell><TableCell className="text-right font-mono">{result.average_delay.toFixed(2)}</TableCell><TableCell className="text-right font-mono">{emergencyResponse(result)?.toFixed(2) ?? "N/A"}</TableCell><TableCell className="text-right font-mono">{result.constraint_violations}</TableCell><TableCell className="text-right font-mono">{result.emergency_priority_violations}</TableCell><TableCell className="text-right font-mono">{result.priority_order_cost}</TableCell><TableCell className="text-right font-mono">{result.runtime_ms.toFixed(2)}</TableCell></TableRow>)}</TableBody></Table></div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{([ ["Average delay (min)", (result: typeof evaluationResults[number]) => result.average_delay], ["Emergency response (min)", (result: typeof evaluationResults[number]) => emergencyResponse(result)] ] as const).map(([label, value]) => { const values = evaluationResults.map((result) => value(result)).filter((number): number is number => number !== null); const max = Math.max(...values, 0.01); return <div key={label} className="rounded-lg border border-white/10 p-3"><h4 className="text-xs font-semibold mb-3">{label}</h4><div className="space-y-2">{evaluationResults.map((result) => { const metric = value(result); return <div key={result.method} className="grid grid-cols-[52px_1fr_38px] items-center gap-2 text-[10px]"><span className="text-muted-foreground">{result.method}</span><div className="h-2 rounded bg-white/5"><div className="h-2 rounded bg-sky-500" style={{ width: `${metric === null ? 0 : Math.max(3, metric / max * 100)}%` }} /></div><span className="text-right font-mono">{metric === null ? "N/A" : metric.toFixed(1)}</span></div>; })}</div></div>; })}</div>
                <p className="text-[10px] text-muted-foreground">Emergency response is the scheduled time of the first declared emergency (level 7+) in the sequence. Emergency priority violations count ready normal flights scheduled ahead of an emergency; TOPSIS inversions count pairs out of rank order. Schedule violations are physical/sequence constraint failures.</p>
              </>}
            </CardContent>
          </Card>
        </div>
      </div>
    </ResearchAppLayout>
  );
}

function PhaseAction({ number, title, detail, done, action }: { number: string; title: string; detail: string; done: boolean; action?: React.ReactNode }) {
  return <div className="rounded-lg border border-white/10 bg-white/[0.02] p-4"><div className="flex items-center justify-between"><div className="flex items-center gap-2"><div className="w-7 h-7 rounded-md bg-primary/15 text-primary flex items-center justify-center text-sm font-bold">{number}</div><span className="font-medium text-sm">{title}</span></div>{done ? <Check className="w-4 h-4 text-emerald-400" /> : <Minus className="w-4 h-4 text-muted-foreground" />}</div><p className="text-xs text-muted-foreground mt-2">{detail}</p>{action && <div className="mt-3">{action}</div>}</div>;
}
