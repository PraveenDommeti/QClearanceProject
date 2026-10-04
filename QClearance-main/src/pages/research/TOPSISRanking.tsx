import ResearchAppLayout from "@/components/ResearchAppLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
    Tabs, TabsContent, TabsList, TabsTrigger,
} from "@/components/ui/tabs";
import { useResearch } from "@/contexts/ResearchPipelineContext";
import { cn } from "@/lib/utils";
import type { Criterion, TOPSISMatrices } from "@/types/topsis";
import { AlertTriangle, Play, Scale, Sliders } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
    Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis,
} from "recharts";

const CRITERIA_KEYS = ["risk", "fuel_criticality", "emergency_level", "complexity", "weather_severity", "training_value"] as const;
const CRIT_LABELS: Record<string, string> = {
  risk: "Risk",
  fuel_criticality: "Fuel Crit.",
  emergency_level: "Emergency",
  complexity: "Complexity",
  weather_severity: "Weather",
  training_value: "Training",
};

function fmt(v: number, d = 4): string {
  if (!isFinite(v)) return "-";
  return v.toFixed(d);
}

function heatCell(v: number, maxAbs = 1) {
  const alpha = Math.min(1, Math.abs(v) / maxAbs);
  if (v >= 0) return `rgba(16,185,129,${0.12 + alpha * 0.38})`;
  return `rgba(244,63,94,${0.12 + alpha * 0.38})`;
}

export default function TOPSISRanking() {
  const { currentScenario, topsisResults, topsisStatus, topsisMatrices, runTOPSIS, errorState, overrides, setOverrides, fuzzyResults } = useResearch();

  const initialCriteria = useMemo<Criterion[]>(() => {
    const base = [
      { key: "risk", label: "Risk", weight: 0.20, direction: "benefit" as const },
      { key: "fuel_criticality", label: "Fuel Criticality", weight: 0.25, direction: "benefit" as const },
      { key: "emergency_level", label: "Emergency Level", weight: 0.20, direction: "benefit" as const },
      { key: "complexity", label: "Complexity", weight: 0.10, direction: "benefit" as const },
      { key: "weather_severity", label: "Weather Severity", weight: 0.10, direction: "benefit" as const },
      { key: "training_value", label: "Training Value", weight: 0.15, direction: "benefit" as const },
    ];
    if (overrides.criteriaWeights) {
      return base.map((c) => ({ ...c, weight: overrides.criteriaWeights?.[c.key] ?? c.weight }));
    }
    return base;
  }, [overrides.criteriaWeights]);

  const [criteria, setCriteria] = useState<Criterion[]>(initialCriteria);
  const [sensKey, setSensKey] = useState<string>("risk");

  useEffect(() => { setCriteria(initialCriteria); }, [initialCriteria]);

  const weightSum = useMemo(() => criteria.reduce((s, c) => s + c.weight, 0), [criteria]);
  const weightValid = Math.abs(weightSum - 1.0) < 1e-6;

  const critMap = useMemo(() => {
    const m = new Map<string, Criterion>();
    criteria.forEach((c) => m.set(c.key, c));
    return m;
  }, [criteria]);

  const aircraft = currentScenario?.aircraft ?? [];

  const rankedResults = useMemo(
    () => topsisResults.slice().sort((a, b) => a.rank - b.rank),
    [topsisResults],
  );

  const chartData = useMemo(
    () =>
      rankedResults.map((r) => ({
        id: r.aircraft_id,
        score: r.score,
        fuzzy: fuzzyResults.get(r.aircraft_id)?.priority_score ?? 0,
        ...Object.fromEntries(criteria.map((criterion) => [
          criterion.key,
          (r.criterionValues[criterion.key] ?? 0) / 10,
        ])),
      })),
    [rankedResults, fuzzyResults, criteria],
  );

  const updateWeight = (key: string, w: number) => {
    setCriteria((prev) => prev.map((c) => (c.key === key ? { ...c, weight: w } : c)));
  };

  const updateDir = (key: string, d: "benefit" | "cost") => {
    setCriteria((prev) => prev.map((c) => (c.key === key ? { ...c, direction: d } : c)));
  };

  const persistWeights = () => {
    setOverrides({
      ...overrides,
      criteriaWeights: Object.fromEntries(criteria.map((c) => [c.key, c.weight])),
    });
  };

  const handleRun = () => {
    persistWeights();
    runTOPSIS(criteria);
  };

  // Live sensitivity: when moving the slider, rescale remaining criteria proportionally and run TOPSIS live.
  const handleSensitivity = (newVal: number[]) => {
    const w = newVal[0];
    setCriteria((prev) => {
      const others = prev.filter((c) => c.key !== sensKey);
      const sumOthers = others.reduce((s, c) => s + c.weight, 0);
      const remain = Math.max(0, 1 - w);
      const factor = sumOthers > 1e-9 ? remain / sumOthers : 0;
      const out = prev.map((c) =>
        c.key === sensKey
          ? { ...c, weight: w }
          : { ...c, weight: Math.max(0, c.weight * factor) },
      );
      // Keep a valid run-ready state - validate before running:
      const s = out.reduce((acc, c) => acc + c.weight, 0);
      if (Math.abs(s - 1) < 1e-3 && currentScenario) {
        // Run asynchronously after state update via setTimeout
        setTimeout(() => runTOPSIS(out), 0);
      }
      return out;
    });
  };

  const sensWeight = critMap.get(sensKey)?.weight ?? 0;

  return (
    <ResearchAppLayout subtitle="Module 3 — TOPSIS multi-criteria ranking (canonical 9-step math)">
      <div className="space-y-4">
        {/* Criteria editor */}
        <Card className="glass-panel-dark border-white/5">
          <CardHeader className="pb-2">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <CardTitle className="text-lg flex items-center gap-2"><Sliders className="w-5 h-5 text-primary" /> Criteria &amp; Weights</CardTitle>
                <CardDescription>
                  Adjust weights (Σ must equal 1.00). Benefit = higher is better; Cost = lower is better. Fuzzy score is displayed alongside but <em>not</em> double-counted as a criterion.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className={cn(weightValid ? "bg-success/10 text-success border-success/30" : "bg-destructive/10 text-destructive border-destructive/30")}>
                  Σ weights = {weightSum.toFixed(4)} {weightValid ? "✓" : "✗"}
                </Badge>
                <Button className="gap-2" onClick={handleRun} disabled={!currentScenario || !weightValid}>
                  <Play className="w-4 h-4" /> Run TOPSIS
                </Button>
                <Badge variant="outline">
                  Status: {topsisStatus === "done" ? "Complete" : topsisStatus === "error" ? "Error" : "Not run"}
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {errorState.source === "topsis" && errorState.error && (
              <div className="p-3 rounded-lg border border-destructive/30 bg-destructive/5 text-xs flex items-start gap-2 text-destructive mb-3">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{errorState.error.message}</span>
              </div>
            )}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {CRITERIA_KEYS.map((k) => {
                const c = critMap.get(k);
                if (!c) return null;
                return (
                  <div key={k} className="rounded-xl border border-white/5 bg-white/[0.02] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs font-semibold text-foreground/85">{CRIT_LABELS[k] ?? c.label}</Label>
                      <Select
                        value={c.direction}
                        onValueChange={(v) => updateDir(k, v as "benefit" | "cost")}
                      >
                        <SelectTrigger className="h-7 text-[10px] px-2 py-0 w-auto">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="benefit">benefit ↑</SelectItem>
                          <SelectItem value="cost">cost ↓</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
                        <span>Weight</span>
                        <span className="font-mono text-foreground/80">{fmt(c.weight, 3)}</span>
                      </div>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        max="1"
                        value={c.weight}
                        onChange={(e) => updateWeight(k, Math.max(0, Math.min(1, parseFloat(e.target.value || "0"))))}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 grid grid-cols-1 md:grid-cols-[14rem_1fr_auto] gap-3 items-center border-t border-white/5 pt-4">
              <div className="space-y-1.5">
                <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Sensitivity Criterion</Label>
                <Select value={sensKey} onValueChange={setSensKey}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {criteria.map((c) => (
                      <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-[10px] text-muted-foreground">
                  <span>{CRIT_LABELS[sensKey] ?? sensKey} weight (live)</span>
                  <span className="font-mono text-foreground/80">{fmt(sensWeight, 3)}</span>
                </div>
                <Slider
                  disabled={!currentScenario}
                  min={0.02}
                  max={0.8}
                  step={0.01}
                  value={[sensWeight]}
                  onValueChange={handleSensitivity}
                />
              </div>
              <div className="text-[10px] text-muted-foreground max-w-[220px] justify-self-end text-right">
                Moving the slider re-scales other weights proportionally and re-runs TOPSIS live (when a scenario is loaded).
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Matrices + ranking */}
        {topsisMatrices && (
          <MatrixTabs matrices={topsisMatrices} criteria={criteria} aircraftIds={aircraft.map((a) => a.aircraft_id)} />
        )}

        {/* Distances + final ranking table + consolidated metric chart */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <Card className="glass-panel-dark border-white/5 xl:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2"><Scale className="w-5 h-5 text-emerald-400" /> Final Ranking</CardTitle>
              <CardDescription>
                Ci = S_i− / (S_i+ + S_i−) in [0, 1]. Higher Ci = closer to positive ideal.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {rankedResults.length === 0 ? (
                <div className="p-8"><EmptyHint text="Run TOPSIS to populate this ranked table with distances and closeness Ci." /></div>
              ) : (
                <div className="max-h-[55vh] overflow-y-auto">
                  <Table>
                    <TableHeader className="sticky top-0 bg-background/95 backdrop-blur z-10">
                      <TableRow>
                        <TableHead>Rank</TableHead>
                        <TableHead>Aircraft</TableHead>
                        {criteria.map((c) => (
                          <TableHead key={c.key} className="text-right">{c.label}</TableHead>
                        ))}
                        <TableHead className="text-right">Fuzzy (ref)</TableHead>
                        <TableHead className="text-right">S_i+</TableHead>
                        <TableHead className="text-right">S_i−</TableHead>
                        <TableHead className="text-right">Ci</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rankedResults.map((r, rankIdx) => {
                        const fz = fuzzyResults.get(r.aircraft_id);
                        return (
                          <TableRow key={r.aircraft_id}>
                            <TableCell className="font-mono text-xs">#{rankIdx + 1}</TableCell>
                            <TableCell className="font-semibold text-sm">{r.aircraft_id}</TableCell>
                            {criteria.map((c) => (
                              <TableCell key={c.key} className="text-right font-mono text-xs" style={{ backgroundColor: heatCell((r.weightedValues[c.key] ?? 0) * 4, 1) }}>
                                {fmt(r.criterionValues[c.key] ?? 0, 2)}
                              </TableCell>
                            ))}
                            <TableCell className="text-right font-mono text-xs text-emerald-400/90">
                              {fz ? fz.priority_score.toFixed(2) : "—"}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs text-destructive/80">{fmt(r.positiveDistance)}</TableCell>
                            <TableCell className="text-right font-mono text-xs text-emerald-400/80">{fmt(r.negativeDistance)}</TableCell>
                            <TableCell className="text-right font-bold text-sm">{fmt(r.score, 3)}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="glass-panel-dark border-white/5">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">All Metrics by Flight</CardTitle>
              <CardDescription>Every criterion, TOPSIS Ci, and Fuzzy priority normalized to [0,1].</CardDescription>
            </CardHeader>
            <CardContent className="h-[380px]">
              {chartData.length === 0 ? (
                <EmptyHint text="After Run TOPSIS, this graph compares every metric per aircraft." />
              ) : (
                <ResponsiveContainer>
                  <BarChart data={chartData} margin={{ top: 10, right: 12, bottom: 6, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="id" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 1]} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                    <Legend iconSize={8} wrapperStyle={{ fontSize: 9 }} />
                    <RTooltip
                      contentStyle={{ background: "hsl(var(--background))", border: "1px solid hsl(var(--border))", fontSize: 11, borderRadius: 8 }}
                    />
                    {criteria.map((criterion, index) => (
                      <Bar
                        key={criterion.key}
                        dataKey={criterion.key}
                        name={criterion.label}
                        fill={["hsl(var(--primary) / .78)", "hsl(190 70% 45% / .78)", "hsl(38 92% 50% / .78)", "hsl(25 90% 55% / .78)", "hsl(340 70% 55% / .78)", "hsl(260 55% 60% / .78)"][index % 6]}
                        radius={[3, 3, 0, 0]}
                      />
                    ))}
                    <Bar dataKey="score" name="TOPSIS Ci" fill="hsl(var(--primary) / .95)" radius={[3, 3, 0, 0]} />
                    <Bar dataKey={(d) => d.fuzzy / 10} name="Fuzzy / 10" fill="hsl(152 60% 45% / .85)" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </ResearchAppLayout>
  );
}

function MatrixTabs({
  matrices, criteria, aircraftIds,
}: {
  matrices: TOPSISMatrices;
  criteria: Criterion[];
  aircraftIds: string[];
}) {
  const M = (mat: number[][]) => (
    <div className="overflow-x-auto max-h-[50vh]">
      <Table>
        <TableHeader className="sticky top-0 bg-background/95 backdrop-blur z-10">
          <TableRow>
            <TableHead className="font-mono text-xs text-muted-foreground w-16">Aircraft</TableHead>
            {criteria.map((c) => (
              <TableHead key={c.key} className="text-right text-xs whitespace-nowrap">
                {c.label}
                <Badge variant="outline" className="ml-1.5 text-[9px] px-1 py-0 border">
                  {c.direction}
                </Badge>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {mat.map((row, i) => {
            const maxAbs = Math.max(...row.map(Math.abs), 1e-9);
            return (
              <TableRow key={aircraftIds[i] ?? i}>
                <TableCell className="font-mono text-xs">{aircraftIds[i] ?? `#${i + 1}`}</TableCell>
                {row.map((v, j) => (
                  <TableCell
                    key={j}
                    className="text-right font-mono text-xs whitespace-nowrap"
                    style={{ backgroundColor: heatCell(v, criteria[j].direction === "benefit" ? maxAbs : -maxAbs) }}
                  >
                    {fmt(v, 4)}
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <Card className="glass-panel-dark border-white/5">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Matrices &amp; Ideal Solutions</CardTitle>
        <CardDescription>Decision → Vector-normalized → Weighted → Positive / Negative ideal columns.</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <Tabs defaultValue="decision" className="w-full">
          <div className="px-4 pt-2">
            <TabsList className="grid grid-cols-4 h-auto p-1">
              <TabsTrigger value="decision" className="text-xs py-2">Decision X</TabsTrigger>
              <TabsTrigger value="normalized" className="text-xs py-2">Normalized R</TabsTrigger>
              <TabsTrigger value="weighted" className="text-xs py-2">Weighted V</TabsTrigger>
              <TabsTrigger value="ideals" className="text-xs py-2">Ideals A+ / A−</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="decision" className="mt-2">{M(matrices.decision)}</TabsContent>
          <TabsContent value="normalized" className="mt-2">{M(matrices.normalized)}</TabsContent>
          <TabsContent value="weighted" className="mt-2">{M(matrices.weighted)}</TabsContent>
          <TabsContent value="ideals" className="mt-2">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-background/95 backdrop-blur z-10">
                  <TableRow>
                    <TableHead className="w-28 font-mono text-xs text-muted-foreground">Ideal</TableHead>
                    {criteria.map((c) => (
                      <TableHead key={c.key} className="text-right text-xs whitespace-nowrap">{c.label}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-semibold text-sm text-emerald-400">A+ (positive)</TableCell>
                    {matrices.positiveIdeal.map((v, j) => (
                      <TableCell key={j} className="text-right font-mono text-xs">{fmt(v, 4)}</TableCell>
                    ))}
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-semibold text-sm text-destructive/85">A− (negative)</TableCell>
                    {matrices.negativeIdeal.map((v, j) => (
                      <TableCell key={j} className="text-right font-mono text-xs">{fmt(v, 4)}</TableCell>
                    ))}
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

function EmptyHint({ text }: { text: string }) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-white/10 p-6 text-sm text-muted-foreground min-h-[120px]">
      {text}
    </div>
  );
}
