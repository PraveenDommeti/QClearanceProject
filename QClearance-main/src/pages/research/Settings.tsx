import { useEffect, useMemo, useState } from "react";
import ResearchAppLayout from "@/components/ResearchAppLayout";
import { useResearch } from "@/contexts/ResearchPipelineContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { settings as settingsLive, defaultCriteria, fuzzyRulesConfig } from "@/config";
import type { Criterion } from "@/types/topsis";
import type { ScenarioConfig } from "@/types/scenario";
import { MAX_SCENARIO_AIRCRAFT } from "@/types/aircraft";
import {
  Settings2, Copy, Check, RotateCcw, Sliders, FileJson, AlertTriangle, Hash, Gauge,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import settingsRaw from "@/config/settings.json";
import criteriaRaw from "@/config/criteria.json";
import fuzzyRulesRaw from "@/config/fuzzy_rules.json";

const CRIT_KEYS = ["risk", "fuel_criticality", "emergency_level", "complexity", "weather_severity", "training_value"] as const;
const CRIT_LABELS: Record<string, string> = {
  risk: "Risk",
  fuel_criticality: "Fuel Criticality",
  emergency_level: "Emergency Level",
  complexity: "Complexity",
  weather_severity: "Weather Severity",
  training_value: "Training Value",
};
const DEFAULT_WEIGHTS: Record<string, number> = {
  risk: 0.20, fuel_criticality: 0.25, emergency_level: 0.20,
  complexity: 0.10, weather_severity: 0.10, training_value: 0.15,
};

export default function Settings() {
  const { currentConfig, setCurrentConfig, overrides, setOverrides, generate, topsisStatus, runTOPSIS } = useResearch();

  const [weights, setWeights] = useState<Record<string, number>>(() => {
    if (overrides.criteriaWeights) return { ...overrides.criteriaWeights };
    return { ...DEFAULT_WEIGHTS };
  });
  const [cfgDraft, setCfgDraft] = useState<ScenarioConfig>(currentConfig);

  useEffect(() => { setCfgDraft(currentConfig); }, [currentConfig]);

  const totalW = useMemo(() => Object.values(weights).reduce((a, b) => a + b, 0), [weights]);
  const weightsValid = Math.abs(totalW - 1.0) <= 0.005;

  const copy = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).then(
      () => toast.success(`Copied ${label}`, { duration: 1500 }),
      () => toast.error("Copy failed"),
    );
  };

  const applyWeights = () => {
    if (!weightsValid) { toast.error("Weights must sum to 1.00"); return; }
    setOverrides({ ...overrides, criteriaWeights: { ...weights } });
    toast.success("Weights applied", { description: "Use 'Rerun TOPSIS' to refresh results." });
  };

  const resetWeights = () => {
    setWeights({ ...DEFAULT_WEIGHTS });
    setOverrides({ ...overrides, criteriaWeights: undefined });
    toast.success("TOPSIS weights reset to defaults");
  };

  const applySim = () => {
    const seedNum = typeof cfgDraft.seed === "string" ? parseInt(cfgDraft.seed as unknown as string, 10) : cfgDraft.seed;
    if (!isFinite(seedNum) || seedNum < 0) { toast.error("Seed must be a non-negative integer"); return; }
    if (cfgDraft.aircraftCount < 1 || cfgDraft.aircraftCount > MAX_SCENARIO_AIRCRAFT) { toast.error(`Count must be in [1, ${MAX_SCENARIO_AIRCRAFT}]`); return; }
    setCurrentConfig({ ...cfgDraft, seed: seedNum });
    toast.success("Defaults applied to scenario config", { description: "Regenerate to pick up new parameters." });
  };

  const resetSim = () => {
    const d = settingsLive.simulationDefaults;
    const def: ScenarioConfig = {
      scenarioType: d.scenarioType as ScenarioConfig["scenarioType"],
      aircraftCount: d.aircraftCount,
      uncertaintyLevel: d.uncertaintyLevel as ScenarioConfig["uncertaintyLevel"],
      seed: d.seed,
    };
    setCfgDraft(def);
    setCurrentConfig(def);
    toast.success("Simulation defaults restored");
  };

  return (
    <ResearchAppLayout subtitle="Configuration, weights, simulation defaults">
      <div className="space-y-6">
        <Card className="glass-panel-dark border-white/5">
          <CardHeader className="pb-2">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center shrink-0">
                  <Settings2 className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <CardTitle className="text-lg md:text-xl">Research Settings</CardTitle>
                  <CardDescription className="mt-1">
                    All tunables are read from validated JSON in <code className="text-primary font-mono text-[11px]">/src/config</code>. Live overrides persist only for the current browser session via the research pipeline context.
                  </CardDescription>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 items-center text-[11px] text-muted-foreground">
                <Badge variant="outline" className="bg-black/20">src/config/settings.json</Badge>
                <Badge variant="outline" className="bg-black/20">src/config/criteria.json</Badge>
                <Badge variant="outline" className="bg-black/20">src/config/fuzzy_rules.json</Badge>
              </div>
            </div>
          </CardHeader>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="glass-panel-dark border-white/5">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-violet-400" />
                  <CardTitle className="text-base">TOPSIS Criteria Weights</CardTitle>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className={cn(
                    "text-[11px]",
                    weightsValid
                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-400/30"
                      : "bg-destructive/10 text-destructive border-destructive/30",
                  )}>
                    Σ = {totalW.toFixed(4)}{weightsValid ? " ✓" : " (target 1.0000)"}
                  </Badge>
                </div>
              </div>
              <CardDescription className="text-[12px]">
                Drag sliders to rebalance. The remaining five weights are kept proportional when you use the quick-presets below.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {CRIT_KEYS.map((k) => (
                <div key={k} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <Label className="text-foreground/85">{CRIT_LABELS[k]}</Label>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground w-12 text-right tabular-nums">
                        {(weights[k] * 100).toFixed(1)}%
                      </span>
                      <Input
                        type="number"
                        step={0.01}
                        min={0}
                        max={1}
                        value={weights[k].toFixed(4)}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!isFinite(v)) return;
                          setWeights({ ...weights, [k]: Math.max(0, Math.min(1, v)) });
                        }}
                        className="w-24 h-7 text-xs tabular-nums text-right"
                      />
                    </div>
                  </div>
                  <Slider
                    min={0} max={1} step={0.005}
                    value={[weights[k]]}
                    onValueChange={([v]) => setWeights({ ...weights, [k]: v })}
                  />
                </div>
              ))}

              {!weightsValid && (
                <Alert variant="destructive" className="py-2 px-3 bg-destructive/5 border-destructive/30">
                  <div className="flex items-start gap-2 text-xs">
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                    <AlertDescription className="text-[11px] leading-relaxed">
                      Weights currently sum to <span className="font-mono">{totalW.toFixed(4)}</span>. Normalize to 1.00 before applying — or reset to defaults.
                    </AlertDescription>
                  </div>
                </Alert>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" onClick={applyWeights} disabled={!weightsValid} className="gap-1.5">
                  <Check className="w-3.5 h-3.5" /> Apply weights to context
                </Button>
                <Button
                  size="sm" variant="secondary"
                  onClick={() => { applyWeights(); if (topsisStatus !== "idle") runTOPSIS(); }}
                  disabled={!weightsValid}
                  className="gap-1.5"
                >
                  Apply &amp; rerun TOPSIS
                </Button>
                <Button size="sm" variant="ghost" onClick={resetWeights} className="gap-1.5 ml-auto">
                  <RotateCcw className="w-3.5 h-3.5" /> Reset defaults
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-panel-dark border-white/5">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2">
                <Gauge className="w-4 h-4 text-emerald-400" />
                <CardTitle className="text-base">Simulation Defaults</CardTitle>
              </div>
              <CardDescription className="text-[12px]">
                Seed, scenario template, count, and uncertainty level used by <code className="font-mono text-[11px]">generateScenario</code>. Changes apply to the pipeline context immediately; hit "Regenerate" to resample aircraft.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <Label>Scenario Template</Label>
                <Select
                  value={cfgDraft.scenarioType}
                  onValueChange={(v) => setCfgDraft({ ...cfgDraft, scenarioType: v as ScenarioConfig["scenarioType"] })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(["S1","S2","S3","S4","S5","S6"] as const).map((s) => (
                      <SelectItem key={s} value={s}>
                        {s} — { { S1:"Nominal balanced", S2:"High-demand", S3:"Adverse weather", S4:"Fuel-critical", S5:"Emergency", S6:"Mixed disturbance" }[s] }
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Uncertainty Level</Label>
                <Select
                  value={cfgDraft.uncertaintyLevel}
                  onValueChange={(v) => setCfgDraft({ ...cfgDraft, uncertaintyLevel: v as ScenarioConfig["uncertaintyLevel"] })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LOW">LOW (±20s ETA)</SelectItem>
                    <SelectItem value="MEDIUM">MEDIUM (±60s ETA)</SelectItem>
                    <SelectItem value="HIGH">HIGH (±150s ETA)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Aircraft count (1–{MAX_SCENARIO_AIRCRAFT})</Label>
                <Input
                  type="number" min={1} max={MAX_SCENARIO_AIRCRAFT}
                  value={cfgDraft.aircraftCount}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, aircraftCount: Math.max(1, Math.min(MAX_SCENARIO_AIRCRAFT, parseInt(e.target.value || "1", 10)))} )}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Seed (non-negative int)</Label>
                <div className="flex items-center gap-2">
                  <Hash className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <Input
                    type="number" min={0}
                    value={cfgDraft.seed as number}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, seed: e.target.value === "" ? 0 : parseInt(e.target.value || "0", 10)})}
                  />
                </div>
              </div>

              <div className="sm:col-span-2 grid grid-cols-3 gap-2 pt-2">
                <div className="col-span-1 rounded-lg border border-white/5 bg-white/[0.02] p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">Δ ETA (this level)</div>
                  <div className="font-mono text-sm text-foreground/85">
                    ±{(settingsLive.uncertaintyScales[cfgDraft.uncertaintyLevel].etaDelta * 60).toFixed(0)}s
                  </div>
                </div>
                <div className="col-span-1 rounded-lg border border-white/5 bg-white/[0.02] p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">Δ param (attr jitter)</div>
                  <div className="font-mono text-sm text-foreground/85">
                    ±{settingsLive.uncertaintyScales[cfgDraft.uncertaintyLevel].paramDelta.toFixed(1)} pts
                  </div>
                </div>
                <div className="col-span-1 rounded-lg border border-white/5 bg-white/[0.02] p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">Time horizon</div>
                  <div className="font-mono text-sm text-foreground/85">
                    {settingsLive.simulationDefaults.timeHorizonMinutes} min
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2 flex flex-wrap gap-2 pt-1">
                <Button size="sm" onClick={applySim} className="gap-1.5">
                  <Check className="w-3.5 h-3.5" /> Apply to context
                </Button>
                <Button
                  size="sm" variant="secondary"
                  onClick={() => { applySim(); generate(); }}
                  className="gap-1.5"
                >
                  Apply &amp; regenerate scenario
                </Button>
                <Button size="sm" variant="ghost" onClick={resetSim} className="gap-1.5 ml-auto">
                  <RotateCcw className="w-3.5 h-3.5" /> Restore defaults
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="glass-panel-dark border-white/5">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <FileJson className="w-4 h-4 text-primary" />
              <CardTitle className="text-base">JSON Config Sources (Read-only)</CardTitle>
            </div>
            <CardDescription className="text-[12px]">
              Copy the validated source JSON to clipboard. Direct file edits require restarting the dev-server / rebuilding to take effect (Vite JSON import).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="settings" className="w-full">
              <TabsList className="mb-3">
                <TabsTrigger value="settings">settings.json</TabsTrigger>
                <TabsTrigger value="criteria">criteria.json</TabsTrigger>
                <TabsTrigger value="fuzzy">fuzzy_rules.json</TabsTrigger>
              </TabsList>

              <TabsContent value="settings">
                <JsonViewBlock
                  title="settings.json"
                  subtitle={`Simulation, ranges, uncertainty, runway, GA+QUBO placeholders, persistence. ${JSON.stringify(settingsRaw).length} bytes parsed.`}
                  jsonObj={settingsRaw}
                  onCopy={(t) => copy(t, "settings.json")}
                />
              </TabsContent>

              <TabsContent value="criteria">
                <JsonViewBlock
                  title="criteria.json"
                  subtitle={`Six TOPSIS criteria. Σ w = ${(defaultCriteria as Criterion[]).reduce((a, c) => a + c.weight, 0).toFixed(4)} (validated by schema).`}
                  jsonObj={criteriaRaw}
                  onCopy={(t) => copy(t, "criteria.json")}
                />
              </TabsContent>

              <TabsContent value="fuzzy">
                <JsonViewBlock
                  title="fuzzy_rules.json"
                  subtitle={`5 inputs, 5 linguistic label sets, 1 output (priority), ${fuzzyRulesConfig.rules.length} Mamdani rules, centroid defuzz over ${fuzzyRulesConfig.defuzzification.sampleCount} samples.`}
                  jsonObj={fuzzyRulesRaw}
                  onCopy={(t) => copy(t, "fuzzy_rules.json")}
                />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </ResearchAppLayout>
  );
}

function JsonViewBlock({
  title, subtitle, jsonObj, onCopy,
}: { title: string; subtitle: string; jsonObj: unknown; onCopy: (text: string) => void }) {
  const [copied, setCopied] = useState(false);
  const text = JSON.stringify(jsonObj, null, 2);
  return (
    <div className="rounded-xl border border-white/5 bg-black/30 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/5 bg-white/[0.02]">
        <div>
          <div className="text-xs font-semibold text-foreground/85">{title}</div>
          <div className="text-[11px] text-muted-foreground leading-tight">{subtitle}</div>
        </div>
        <Button
          size="sm" variant="secondary"
          onClick={() => { onCopy(text); setCopied(true); setTimeout(() => setCopied(false), 1400); }}
          className="gap-1.5 h-8"
        >
          {copied ? (<><Check className="w-3.5 h-3.5 text-emerald-400" /> Copied</>) : (<><Copy className="w-3.5 h-3.5" /> Copy to clipboard</>)}
        </Button>
      </div>
      <pre className="p-3 overflow-auto max-h-[360px] text-[11.5px] leading-relaxed font-mono text-foreground/80">
        {text}
      </pre>
    </div>
  );
}
