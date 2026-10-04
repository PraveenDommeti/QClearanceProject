import { useMemo, useState } from "react";
import ResearchAppLayout from "@/components/ResearchAppLayout";
import { useResearch } from "@/contexts/ResearchPipelineContext";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Bar, BarChart, CartesianGrid, Cell, ErrorBar, ResponsiveContainer, XAxis, YAxis,
} from "recharts";
import { SCENARIO_LABELS, type ScenarioType } from "@/types/scenario";
import type { UncertaintyLevel } from "@/types/aircraft";
import { Download, FolderOpen, Play, RefreshCw, Save, Trash2, AlertTriangle, Info } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const RISK_COLORS = [
  "hsl(152 60% 55%)",
  "hsl(200 80% 60%)",
  "hsl(48 85% 60%)",
  "hsl(25 90% 60%)",
  "hsl(0 75% 62%)",
];
function riskColor(v: number): string {
  const i = Math.min(RISK_COLORS.length - 1, Math.floor(Math.max(0, v) / 2.2));
  return RISK_COLORS[i];
}
function chipClass(v: number): string {
  if (v < 3) return "bg-success/10 text-success border-success/30";
  if (v < 6) return "bg-warning/10 text-amber-400 border-warning/30";
  if (v < 8) return "bg-orange-500/10 text-orange-400 border-orange-400/30";
  return "bg-destructive/15 text-destructive border-destructive/30";
}

export default function ScenarioGenerator() {
  const {
    currentScenario, currentConfig, setCurrentConfig, generate, setScenario,
    persistScenario, savedScenarios, removeSaved, exportJSON, exportCSV, errorState,
  } = useResearch();

  const [busy, setBusy] = useState(false);

  const chartData = useMemo(() => {
    if (!currentScenario) return [];
    return currentScenario.aircraft.map((a) => ({
      id: a.aircraft_id,
      nominal: a.arrival_estimate,
      lowerErr: a.arrival_estimate - a.arrival_lower,
      upperErr: a.arrival_upper - a.arrival_estimate,
      err: Math.max(a.arrival_estimate - a.arrival_lower, a.arrival_upper - a.arrival_estimate),
      risk: a.risk,
    }));
  }, [currentScenario]);

  const kpis = useMemo(() => {
    if (!currentScenario) return { avgRisk: 0, avgComplex: 0, avgFuel: 0, total: 0 };
    const { aircraft } = currentScenario;
    const avg = (k: "risk" | "complexity" | "fuel_criticality") =>
      aircraft.reduce((s, a) => s + a[k], 0) / aircraft.length;
    return {
      avgRisk: avg("risk"),
      avgComplex: avg("complexity"),
      avgFuel: avg("fuel_criticality"),
      total: aircraft.length,
    };
  }, [currentScenario]);

  const runGen = () => { setBusy(true); setTimeout(() => { generate(); setBusy(false); }, 20); };
  const download = (kind: "json" | "csv") => {
    const data = kind === "json" ? exportJSON() : exportCSV();
    if (!data) { toast.warning("No scenario to export"); return; }
    const blob = new Blob([data], { type: kind === "json" ? "application/json" : "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `scenario-${currentScenario?.scenario_id ?? "new"}.${kind}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ResearchAppLayout subtitle="Module 1 — Synthetic scenarios with uncertainty intervals">
      <TooltipProvider>
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {/* Controls */}
          <Card className="glass-panel-dark border-white/5 xl:row-span-2">
            <CardHeader>
              <CardTitle className="text-lg">Scenario Controls</CardTitle>
              <CardDescription>Pick template, size, uncertainty, seed.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5 col-span-2">
                  <Label htmlFor="sc-type">Scenario Template</Label>
                  <Select
                    value={currentConfig.scenarioType}
                    onValueChange={(v) => setCurrentConfig({ scenarioType: v as ScenarioType })}
                  >
                    <SelectTrigger id="sc-type"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(Object.keys(SCENARIO_LABELS) as ScenarioType[]).map((t) => (
                        <SelectItem key={t} value={t}>{t} — {SCENARIO_LABELS[t]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ac-count">Aircraft Count</Label>
                  <Input
                    id="ac-count"
                    type="number"
                    min={1}
                    max={50}
                    value={currentConfig.aircraftCount}
                    onChange={(e) => setCurrentConfig({ aircraftCount: Math.max(1, Math.min(50, parseInt(e.target.value || "1", 10))) })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="unc">Uncertainty Level</Label>
                  <Select
                    value={currentConfig.uncertaintyLevel}
                    onValueChange={(v) => setCurrentConfig({ uncertaintyLevel: v as UncertaintyLevel })}
                  >
                    <SelectTrigger id="unc"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="LOW">LOW</SelectItem>
                      <SelectItem value="MEDIUM">MEDIUM</SelectItem>
                      <SelectItem value="HIGH">HIGH</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 col-span-2">
                  <Label htmlFor="seed">Random Seed</Label>
                  <Input
                    id="seed"
                    type="number"
                    value={currentConfig.seed}
                    onChange={(e) => setCurrentConfig({ seed: parseInt(e.target.value || "0", 10) })}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button className="gap-2 flex-1" onClick={runGen} disabled={busy}>
                  {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                  Generate
                </Button>
                <Button variant="secondary" className="gap-2" onClick={() => setCurrentConfig({ seed: Math.floor(Math.random() * 1_000_000) })}>
                  <RefreshCw className="w-4 h-4" /> Random
                </Button>
                <Button variant="secondary" className="gap-2" onClick={persistScenario} disabled={!currentScenario}>
                  <Save className="w-4 h-4" /> Save
                </Button>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="gap-2 text-xs" onClick={() => download("json")} disabled={!currentScenario}>
                  <Download className="w-3.5 h-3.5" /> JSON
                </Button>
                <Button variant="outline" className="gap-2 text-xs" onClick={() => download("csv")} disabled={!currentScenario}>
                  <Download className="w-3.5 h-3.5" /> CSV
                </Button>
              </div>

              {errorState.source === "scenario" && errorState.error && (
                <div className="p-3 rounded-lg border border-destructive/30 bg-destructive/5 text-xs flex items-start gap-2 text-destructive">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{errorState.error.message}</span>
                </div>
              )}

              <div className="pt-4 border-t border-white/5">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-medium">Saved Scenarios</div>
                  <span className="text-[10px] text-muted-foreground">{savedScenarios.length}/50</span>
                </div>
                <div className="space-y-1.5 max-h-[40vh] overflow-y-auto pr-1">
                  {savedScenarios.length === 0 && (
                    <div className="text-[11px] text-muted-foreground p-3 rounded-lg border border-dashed border-white/10 text-center">
                      None yet — click <span className="text-primary">Save</span> above.
                    </div>
                  )}
                  {savedScenarios.map((s) => (
                    <div key={s.scenario_id} className="flex items-center gap-2 p-2 rounded-lg border border-white/5 bg-white/[0.02] text-xs">
                      <Button size="icon" variant="ghost" className="w-7 h-7 shrink-0" onClick={() => setScenario(s)}>
                        <Tooltip><TooltipTrigger><FolderOpen className="w-3.5 h-3.5" /></TooltipTrigger><TooltipContent>Load</TooltipContent></Tooltip>
                      </Button>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium truncate flex items-center gap-1.5">
                          <Badge variant="outline" className="text-[10px] py-0 px-1.5">{s.scenario_type}</Badge>
                          <span className="truncate">{s.aircraft_count} a/c • seed={s.seed}</span>
                        </div>
                        <div className="text-[10px] text-muted-foreground truncate">{s.description}</div>
                      </div>
                      <Button size="icon" variant="ghost" className="w-7 h-7 shrink-0 text-destructive/80 hover:text-destructive" onClick={() => removeSaved(s.scenario_id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              <p className="text-[10px] text-muted-foreground/80 leading-relaxed pt-2 border-t border-white/5 flex gap-2 items-start">
                <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-foreground/40" />
                Synthetic research parameters. All generated values derived from mulberry32(seed) for reproducibility.
              </p>
            </CardContent>
          </Card>

          {/* KPIs + chart */}
          <Card className="glass-panel-dark border-white/5 xl:col-span-2">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <CardTitle className="text-lg">Scenario Overview</CardTitle>
                  <CardDescription>
                    {currentScenario ? `${currentScenario.scenario_id} • ${currentScenario.description}` : "Generate a scenario to begin."}
                  </CardDescription>
                </div>
                {currentScenario && (
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30">{SCENARIO_LABELS[currentScenario.scenario_type]}</Badge>
                    <Badge variant="outline">{currentScenario.uncertainty_level}</Badge>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <KPI label="Aircraft" value={currentScenario ? kpis.total.toString() : "—"} accent="text-primary" />
                <KPI label="Avg Risk" value={currentScenario ? kpis.avgRisk.toFixed(2) : "—"} accent="text-orange-400" />
                <KPI label="Avg Complexity" value={currentScenario ? kpis.avgComplex.toFixed(2) : "—"} accent="text-amber-400" />
                <KPI label="Avg Fuel Criticality" value={currentScenario ? kpis.avgFuel.toFixed(2) : "—"} accent="text-rose-400" />
              </div>

              <div className="h-[220px] w-full">
                {chartData.length > 0 ? (
                  <ResponsiveContainer>
                    <BarChart data={chartData} margin={{ top: 10, right: 12, bottom: 6, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                      <XAxis dataKey="id" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                      <YAxis type="number" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} label={{ value: "ETA (min)", angle: -90, position: "insideLeft", fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                      <Bar dataKey="nominal" radius={[6, 6, 0, 0]}>
                        <ErrorBar dataKey="err" direction="y" width={3} strokeWidth={1.5} stroke="hsl(var(--muted-foreground))" />
                        {chartData.map((d, i) => <Cell key={i} fill={riskColor(d.risk)} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyHint text="ETA-interval error-bar chart appears here after generation. Bars colored by Risk." />
                )}
              </div>
            </CardContent>
          </Card>

          {/* Table */}
          <Card className="glass-panel-dark border-white/5 xl:col-span-3">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Aircraft Dataset</CardTitle>
              <CardDescription>
                Columns: ID, flight number, type, ETA interval (with span indicator), fuel criticality, emergency level, risk/complexity/training chips.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {!currentScenario ? (
                <div className="p-8"><EmptyHint text="Aircraft table. Unique IDs, ETA [lower,estimate,upper], all attributes clamped to [0,10]." /></div>
              ) : (
                <div className="overflow-x-auto max-h-[55vh]">
                  <Table>
                    <TableHeader className="sticky top-0 bg-background/95 backdrop-blur z-10">
                      <TableRow>
                        <TableHead>ID</TableHead>
                        <TableHead>Flight</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>ETA [lower · nominal · upper]</TableHead>
                        <TableHead>ETA span</TableHead>
                        <TableHead>Fuel Crit.</TableHead>
                        <TableHead>Emergency</TableHead>
                        <TableHead>Risk</TableHead>
                        <TableHead>Complexity</TableHead>
                        <TableHead>Training</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {currentScenario.aircraft.map((a) => {
                        const span = a.arrival_upper - a.arrival_lower;
                        const spanPct = Math.min(100, (span / 6) * 100);
                        return (
                          <TableRow key={a.aircraft_id} className="hover:bg-white/[0.02]">
                            <TableCell className="font-mono text-xs">{a.aircraft_id}</TableCell>
                            <TableCell className="font-medium text-xs">{a.flight_number}</TableCell>
                            <TableCell><Badge variant="outline" className="text-[10px] py-0 px-1.5">{a.aircraft_type}</Badge></TableCell>
                            <TableCell className="font-mono text-xs whitespace-nowrap">
                              [{a.arrival_lower.toFixed(2)} · <span className="text-foreground">{a.arrival_estimate.toFixed(2)}</span> · {a.arrival_upper.toFixed(2)}]
                            </TableCell>
                            <TableCell className="min-w-[120px]">
                              <div className="flex items-center gap-2">
                                <div className="relative flex-1 h-1.5 rounded-full bg-white/5 overflow-hidden">
                                  <div className={cn("absolute inset-y-0 left-0 rounded-full", spanPct > 66 ? "bg-destructive/70" : spanPct > 33 ? "bg-warning/70" : "bg-success/70")} style={{ width: `${spanPct}%` }} />
                                </div>
                                <span className="text-[10px] text-muted-foreground w-10 text-right">{span.toFixed(2)}</span>
                              </div>
                            </TableCell>
                            <TableCell><Badge variant="outline" className={`text-[10px] py-0 px-1.5 border ${chipClass(a.fuel_criticality)}`}>{a.fuel_criticality.toFixed(1)}</Badge></TableCell>
                            <TableCell><Badge variant="outline" className={`text-[10px] py-0 px-1.5 border ${chipClass(a.emergency_level)}`}>{a.emergency_level.toFixed(1)}</Badge></TableCell>
                            <TableCell><Badge variant="outline" className={`text-[10px] py-0 px-1.5 border ${chipClass(a.risk)}`}>{a.risk.toFixed(1)}</Badge></TableCell>
                            <TableCell><Badge variant="outline" className={`text-[10px] py-0 px-1.5 border ${chipClass(a.complexity)}`}>{a.complexity.toFixed(1)}</Badge></TableCell>
                            <TableCell><Badge variant="outline" className="text-[10px] py-0 px-1.5 border bg-white/5 text-muted-foreground">{a.training_value.toFixed(1)}</Badge></TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </TooltipProvider>
    </ResearchAppLayout>
  );
}

function KPI({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div className="rounded-xl border border-white/5 bg-white/[0.02] p-3 md:p-4">
      <div className="text-[11px] text-muted-foreground mb-1">{label}</div>
      <div className={`text-2xl font-bold ${accent}`}>{value}</div>
    </div>
  );
}

function EmptyHint({ text }: { text: string }) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-white/10 p-6 text-sm text-muted-foreground">
      {text}
    </div>
  );
}
