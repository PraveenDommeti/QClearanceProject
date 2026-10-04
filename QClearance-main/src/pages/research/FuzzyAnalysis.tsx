import ResearchAppLayout from "@/components/ResearchAppLayout";
import {
    Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { useResearch } from "@/contexts/ResearchPipelineContext";
import { cn } from "@/lib/utils";
import type { Aircraft } from "@/types/aircraft";
import type { FuzzyResult } from "@/types/fuzzy";
import { AlertTriangle, Brain, ChevronsRight, Gauge, Play, Sparkles, Table2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    Area, AreaChart,
    Bar, BarChart,
    CartesianGrid,
    Legend, ReferenceLine,
    ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis
} from "recharts";

const INPUT_KEYS = ["risk", "fuel_criticality", "emergency_level", "complexity", "weather_severity"] as const;
const INPUT_LABELS: Record<(typeof INPUT_KEYS)[number], string> = {
  risk: "Risk",
  fuel_criticality: "Fuel Criticality",
  emergency_level: "Emergency Level",
  complexity: "Complexity",
  weather_severity: "Weather Severity",
};

const PRIORITY_COLOR = (s: number) => {
  if (s < 3) return "bg-success/15 text-success border-success/30";
  if (s < 5.5) return "bg-primary/15 text-primary border-primary/30";
  if (s < 8) return "bg-orange-500/15 text-orange-400 border-orange-400/30";
  return "bg-destructive/15 text-destructive border-destructive/30";
};

export default function FuzzyAnalysis() {
  const { currentScenario, fuzzyResults, fuzzyStatus, runFuzzyAll, errorState } = useResearch();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const aircraft = useMemo<Aircraft[]>(() => currentScenario?.aircraft ?? [], [currentScenario]);
  const firstId = aircraft[0]?.aircraft_id ?? null;
  const activeId = selectedId ?? firstId;
  const activeAircraft = useMemo(
    () => aircraft.find((a) => a.aircraft_id === activeId) ?? null,
    [aircraft, activeId],
  );
  const activeResult: FuzzyResult | null = activeAircraft
    ? fuzzyResults.get(activeAircraft.aircraft_id) ?? null
    : null;

  const ranked = useMemo(() => {
    const arr = Array.from(fuzzyResults.values());
    return arr.slice().sort((a, b) => b.priority_score - a.priority_score);
  }, [fuzzyResults]);

  return (
    <ResearchAppLayout subtitle="Module 2 — Fuzzy Logic prioritization with explainable rule activation">
      <div className="space-y-4">
        <Card className="glass-panel-dark border-white/5">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <CardTitle className="text-lg flex items-center gap-2"><Brain className="w-5 h-5 text-emerald-400" /> Fuzzy Prioritization</CardTitle>
                <CardDescription>
                  Mamdani inference, 12 configurable rules, centroid defuzzification over [0,10] output.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="w-52">
                  <Label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Aircraft</Label>
                  <Select value={activeId ?? ""} onValueChange={setSelectedId} disabled={!aircraft.length}>
                    <SelectTrigger><SelectValue placeholder="Select aircraft" /></SelectTrigger>
                    <SelectContent>
                      {aircraft.map((a) => (
                        <SelectItem key={a.aircraft_id} value={a.aircraft_id}>
                          {a.aircraft_id} · {a.flight_number}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  onClick={() => runFuzzyAll()}
                  className="gap-2 self-end"
                  disabled={!currentScenario}
                >
                  <Play className="w-4 h-4" />
                  Run Fuzzy ({aircraft.length})
                </Button>
                {fuzzyStatus === "done" && (
                  <Button asChild variant="secondary" className="gap-2 self-end">
                    <Link to="/research/topsis">Next: TOPSIS <ChevronsRight className="h-4 w-4" /></Link>
                  </Button>
                )}
                <Badge variant="outline" className="self-end">
                  Status: {fuzzyStatus === "done" ? "Complete" : fuzzyStatus === "error" ? "Error" : "Not run"}
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {errorState.source === "fuzzy" && errorState.error && (
              <div className="p-3 rounded-lg border border-destructive/30 bg-destructive/5 text-xs flex items-start gap-2 text-destructive mb-3">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{errorState.error.message}</span>
              </div>
            )}
            {!activeAircraft ? (
              <EmptyHint text="Load a scenario and select an aircraft to inspect fuzzy memberships." />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Input values + membership charts */}
                <div className="lg:col-span-2 space-y-4">
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                    {INPUT_KEYS.map((k) => {
                      const v = (activeAircraft as unknown as Record<string, number>)[k] ?? 0;
                      return (
                        <div key={k} className="rounded-xl border border-white/5 bg-white/[0.02] p-3">
                          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{INPUT_LABELS[k]}</div>
                          <div className="text-xl font-bold text-foreground mt-0.5">{v.toFixed(1)}</div>
                        </div>
                      );
                    })}
                  </div>

                  <MembershipChart aircraft={activeAircraft} result={activeResult} />
                </div>

                {/* Output */}
                <div className="space-y-4">
                  <Card className="glass-panel-dark border-white/5">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-sm flex items-center gap-2"><Gauge className="w-4 h-4 text-emerald-400" /> Priority Output</CardTitle>
                        {activeResult && (
                          <Badge variant="outline" className={`border ${PRIORITY_COLOR(activeResult.priority_score)}`}>
                            {activeResult.priority_label}
                          </Badge>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex items-baseline gap-2">
                        <div className="text-4xl font-bold text-gradient">
                          {activeResult ? activeResult.priority_score.toFixed(2) : "—"}
                        </div>
                        <div className="text-muted-foreground text-xs">/ 10.00</div>
                      </div>
                      <div className="h-[170px]">
                        {activeResult?.defuzzification_samples ? (
                          <ResponsiveContainer>
                            <AreaChart data={activeResult.defuzzification_samples} margin={{ top: 4, right: 12, left: -14, bottom: 0 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                              <defs>
                                <linearGradient id="fzy" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.7} />
                                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.05} />
                                </linearGradient>
                              </defs>
                              <XAxis dataKey="x" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                              <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} domain={[0, 1]} />
                              <Area type="monotone" dataKey="y" stroke="hsl(var(--primary))" fill="url(#fzy)" isAnimationActive={false} />
                              {activeResult.priority_score >= 0 && (
                                <ReferenceLine x={activeResult.priority_score} stroke="hsl(var(--destructive))" strokeDasharray="4 4" label={{ value: "centroid", fontSize: 10, fill: "hsl(var(--destructive))" }} />
                              )}
                            </AreaChart>
                          </ResponsiveContainer>
                        ) : <EmptyHint text="Aggregated output curve appears here after run." />}
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="glass-panel-dark border-white/5">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm flex items-center gap-2"><Sparkles className="w-4 h-4 text-primary" /> Activated Rules</CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                      {!activeResult || activeResult.activated_rules.length === 0 ? (
                        <div className="p-4 text-xs text-muted-foreground text-center">No activated rules.</div>
                      ) : (
                        <div className="divide-y divide-white/5 max-h-[220px] overflow-y-auto">
                          {activeResult.activated_rules.map((r) => (
                            <div key={r.rule_id} className="px-4 py-2.5 flex items-center gap-3">
                              <div className="font-mono text-[11px] font-bold w-10 text-foreground/80">{r.rule_id}</div>
                              <div className="flex-1 min-w-0 text-xs">
                                <div className="font-medium">{r.description ?? `→ ${r.consequent}`}</div>
                                <div className="text-muted-foreground text-[10px]">Consequent: {r.consequent}</div>
                              </div>
                              <div className="w-28">
                                <div className="relative h-1.5 rounded-full bg-white/5 overflow-hidden">
                                  <div className="absolute inset-y-0 left-0 bg-primary rounded-full" style={{ width: `${Math.round(r.strength * 100)}%` }} />
                                </div>
                                <div className="text-[10px] text-muted-foreground text-right mt-1">{r.strength.toFixed(3)}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="glass-panel-dark border-white/5">
          <CardHeader className="pb-2 flex flex-row items-start justify-between gap-3 flex-wrap">
            <div>
              <CardTitle className="text-lg flex items-center gap-2"><Table2 className="w-5 h-5 text-primary" /> Fuzzy Ranking (All Aircraft)</CardTitle>
              <CardDescription>
                Sorted by descending priority_score. All values are computed by the fuzzy engine, never static mocks.
              </CardDescription>
            </div>
            <Badge variant="outline">{ranked.length} scored</Badge>
          </CardHeader>
          <CardContent className="p-0">
            {ranked.length === 0 ? (
              <div className="p-8"><EmptyHint text="Click Run Fuzzy to produce this ranked table." /></div>
            ) : (
              <div className="max-h-[60vh] overflow-y-auto">
                <Table>
                  <TableHeader className="sticky top-0 bg-background/95 backdrop-blur z-10">
                    <TableRow>
                      <TableHead>Rank</TableHead>
                      <TableHead>Aircraft</TableHead>
                      <TableHead>Score</TableHead>
                      <TableHead>Label</TableHead>
                      <TableHead>Top Rule</TableHead>
                      <TableHead className="text-right">Strength</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ranked.map((r, i) => {
                      const a = aircraft.find((x) => x.aircraft_id === r.aircraft_id)!;
                      const top = r.activated_rules[0];
                      return (
                        <TableRow key={r.aircraft_id} className={cn(selectedId === r.aircraft_id && "bg-primary/5")}>
                          <TableCell className="font-mono text-xs text-muted-foreground">#{i + 1}</TableCell>
                          <TableCell>
                            <button onClick={() => setSelectedId(r.aircraft_id)} className="text-left">
                              <div className="font-semibold text-sm">{r.aircraft_id} <ChevronsRight className="w-3.5 h-3.5 inline text-muted-foreground" /> {a?.flight_number}</div>
                              <div className="text-[10px] text-muted-foreground">{a?.aircraft_type} · {a?.weather_condition}</div>
                            </button>
                          </TableCell>
                          <TableCell>
                            <div className="text-lg font-bold">{r.priority_score.toFixed(2)}</div>
                          </TableCell>
                          <TableCell><Badge variant="outline" className={`border ${PRIORITY_COLOR(r.priority_score)}`}>{r.priority_label}</Badge></TableCell>
                          <TableCell className="text-xs">{top ? `${top.rule_id} · ${top.description ?? top.consequent}` : "—"}</TableCell>
                          <TableCell className="text-right font-mono text-xs">{top ? `${(top.strength * 100).toFixed(1)}%` : "—"}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {activeResult && (
          <Accordion type="single" collapsible>
            <AccordionItem value="explain" className="glass-panel-dark border border-white/5 rounded-xl px-4 data-[state=open]:rounded-xl overflow-hidden">
              <AccordionTrigger className="text-left text-sm font-medium py-3 hover:no-underline">
                Explain Calculation (step-by-step for aircraft {activeResult.aircraft_id})
              </AccordionTrigger>
              <AccordionContent className="text-xs leading-relaxed text-muted-foreground pb-4 space-y-3">
                <div>
                  <p className="font-semibold text-foreground mb-1">Step 1 — Crisp inputs</p>
                  <pre className="rounded-lg bg-muted border border-border p-3 overflow-x-auto font-mono text-[11px] text-foreground/80">
{INPUT_KEYS.map((k) => `  ${INPUT_LABELS[k].padEnd(18)} = ${(activeAircraft as unknown as Record<string, number>)[k].toFixed(2)}`).join("\n")}
                  </pre>
                </div>
                <div>
                  <p className="font-semibold text-foreground mb-1">Step 2 — Fuzzification (memberships)</p>
                  <pre className="rounded-lg bg-muted border border-border p-3 overflow-x-auto font-mono text-[11px] text-foreground/80">
{INPUT_KEYS.map((k) => {
  const m = activeResult.memberships[k] ?? {};
  return `  ${INPUT_LABELS[k].padEnd(18)}: ${Object.entries(m).map(([kk, vv]) => `${kk}=${(vv as number).toFixed(3)}`).join("  ")}`;
}).join("\n")}
                  </pre>
                </div>
                <div>
                  <p className="font-semibold text-foreground mb-1">Step 3 — Rule activation (Mamdani min)</p>
                  <pre className="rounded-lg bg-muted border border-border p-3 overflow-x-auto font-mono text-[11px] text-foreground/80">
{activeResult.activated_rules.length === 0 ? "  (no rules exceeded 0 strength)" : activeResult.activated_rules.map((r) => `  ${r.rule_id.padEnd(5)} strength=${r.strength.toFixed(4)}  →  ${r.consequent.padEnd(9)}  ${r.description ?? ""}`).join("\n")}
                  </pre>
                </div>
                <div>
                  <p className="font-semibold text-foreground mb-1">Step 4 — Aggregation &amp; Centroid defuzzification</p>
                  <pre className="rounded-lg bg-muted border border-border p-3 overflow-x-auto font-mono text-[11px] text-foreground/80">
{`  Output range        [0, 10]
  Sample count        ${activeResult.defuzzification_samples?.length ?? 0}
  Centroid score      ${activeResult.priority_score.toFixed(4)}
  Priority label      ${activeResult.priority_label}`}
                  </pre>
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        )}
      </div>
    </ResearchAppLayout>
  );
}

function MembershipChart({
  aircraft, result,
}: {
  aircraft: Aircraft;
  result: FuzzyResult | null;
}) {
  const labels = result
    ? Array.from(new Set(INPUT_KEYS.flatMap((key) => Object.keys(result.memberships[key] ?? {}))))
    : [];
  const data = INPUT_KEYS.map((key) => ({
    metric: INPUT_LABELS[key],
    ...Object.fromEntries(labels.map((label) => [label, result?.memberships?.[key]?.[label] ?? 0])),
  }));
  return (
    <Card className="glass-panel-dark border-white/5">
      <CardHeader className="pb-1.5 px-3 pt-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm">Membership profile across all input metrics</CardTitle>
          <Badge variant="outline" className="text-[10px] py-0 px-1.5">{aircraft.aircraft_id}</Badge>
        </div>
      </CardHeader>
      <CardContent className="px-3 pb-3 h-[300px]">
        {!result ? (
          <EmptyHint text="After Run Fuzzy, this graph shows all membership levels together." />
        ) : (
          <ResponsiveContainer>
            <BarChart data={data} margin={{ top: 2, right: 2, bottom: -10, left: -16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="metric" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 1]} tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
              <Legend iconSize={8} wrapperStyle={{ fontSize: 9 }} />
              {labels.map((label, index) => (
                <Bar
                  key={label}
                  dataKey={label}
                  name={label}
                  fill={["hsl(var(--primary) / .8)", "hsl(var(--warning) / .8)", "hsl(25 90% 55% / .8)", "hsl(var(--destructive) / .75)", "hsl(190 70% 45% / .8)", "hsl(260 55% 60% / .8)", "hsl(340 70% 55% / .8)"][index % 7]}
                  radius={[4, 4, 0, 0]}
                />
              ))}
              <RTooltip
                contentStyle={{ background: "hsl(var(--background))", border: "1px solid hsl(var(--border))", fontSize: 11, borderRadius: 8 }}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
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
