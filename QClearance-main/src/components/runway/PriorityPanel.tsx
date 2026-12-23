import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { runwayApi } from "@/services/runwayApi";
import { DEFAULT_AIRCRAFT_WEIGHTS, type PriorityMode, type PriorityResult, type TrafficInstance } from "@/types/runway";
import { AlertTriangle, Brain, Play, RotateCcw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const LABELS: Record<string, string> = {
  fuel_urgency: "Fuel Urgency",
  weather_impact: "Weather Impact",
  delay_urgency: "Delay Urgency",
  emergency_severity: "Emergency Severity",
};

interface PriorityPanelProps {
  trafficInstance: TrafficInstance | null;
  priorityResults: PriorityResult[];
  weights: Record<string, number>;
  priorityMode: PriorityMode;
  blendAlpha: number;
  emergencyThreshold: number;
  onWeightsChange: (w: Record<string, number>) => void;
  onModeChange: (m: PriorityMode) => void;
  onAlphaChange: (a: number) => void;
  onThresholdChange: (t: number) => void;
  onCalculated: (results: PriorityResult[]) => void;
  onNextTab: () => void;
}

export default function PriorityPanel({
  trafficInstance,
  priorityResults,
  weights,
  priorityMode,
  blendAlpha,
  emergencyThreshold,
  onWeightsChange,
  onModeChange,
  onAlphaChange,
  onThresholdChange,
  onCalculated,
  onNextTab,
}: PriorityPanelProps) {
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const weightSum = Object.values(weights).reduce((acc, v) => acc + v, 0);
  const weightsValid = Math.abs(weightSum - 1.0) <= 1e-4;

  const handleCalculate = async () => {
    if (!trafficInstance) return;
    if (!weightsValid) {
      toast.error("TOPSIS weights must sum to exactly 1.00");
      return;
    }
    setBusy(true);
    try {
      const resp = await runwayApi.calculatePriorities({
        traffic_instance: trafficInstance,
        weights_override: weights,
        priority_mode: priorityMode,
        blend_alpha: blendAlpha,
        emergency_threshold: emergencyThreshold,
      });
      onCalculated(resp.priority_results);
      if (resp.priority_results.length > 0) {
        setSelectedId(resp.priority_results[0].aircraft_id);
      }
      toast.success("Aircraft priorities calculated", { description: resp.note });
    } catch (err) {
      toast.error("Priority calculation failed", { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const inspected =
    priorityResults.find((r) => r.aircraft_id === selectedId) ?? priorityResults[0] ?? null;

  return (
    <div className="space-y-4">
      <Card className="glass-panel-dark border-white/10">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Brain className="h-4 w-4 text-emerald-400" />
                B. Aircraft-Level Fuzzy Urgency & TOPSIS Ranking
              </CardTitle>
              <CardDescription className="mt-1">
                Produces ONE common immutable priority score/weight per aircraft shared by Greedy, GA, and QUBO.
                FCFS receives the same instance but intentionally ignores priority scores.
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onWeightsChange({ ...DEFAULT_AIRCRAFT_WEIGHTS })}
                className="gap-1.5 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset Weights
              </Button>
              <Button
                onClick={handleCalculate}
                disabled={!trafficInstance || !weightsValid || busy}
                size="sm"
                className="gap-1.5 text-xs"
              >
                <Play className="h-3.5 w-3.5" />
                {busy ? "Calculating..." : "Calculate Priorities"}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-200 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Changing criterion weights or priority mode defines a <strong>different experiment configuration</strong>.
              Re-run sequencing comparison after changing weights so every method receives the same scores.
            </span>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2 grid gap-3 sm:grid-cols-2">
              {Object.keys(DEFAULT_AIRCRAFT_WEIGHTS).map((key) => (
                <div key={key} className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-2">
                  <div className="flex justify-between text-xs">
                    <Label>{LABELS[key]} (benefit)</Label>
                    <span className="font-mono font-semibold text-primary">
                      {(weights[key] ?? 0).toFixed(2)}
                    </span>
                  </div>
                  <Slider
                    min={0}
                    max={1}
                    step={0.05}
                    value={[weights[key] ?? 0]}
                    onValueChange={([v]) =>
                      onWeightsChange({ ...weights, [key]: Math.round(v * 100) / 100 })
                    }
                  />
                </div>
              ))}
              <div className="sm:col-span-2 flex items-center justify-between text-xs px-1">
                <span className="text-muted-foreground">Weight sum (must equal 1.00):</span>
                <Badge variant={weightsValid ? "outline" : "destructive"} className="font-mono">
                  {weightSum.toFixed(2)}
                </Badge>
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Priority Combination Mode</Label>
                <Select value={priorityMode} onValueChange={(v) => onModeChange(v as PriorityMode)}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="topsis_only">topsis_only (recommended default)</SelectItem>
                    <SelectItem value="blended">blended (fuzzy/10 + TOPSIS)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {priorityMode === "topsis_only"
                    ? "priority_score = topsis_score; priority_weight = 1 + 9 × priority_score. Fuzzy output is explanatory only."
                    : "Blended mode mixes alpha × (fuzzy/10) + (1 − alpha) × TOPSIS. May double-count shared criteria."}
                </p>
              </div>
              {priorityMode === "blended" && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <Label>Blend Alpha (fuzzy share)</Label>
                    <span className="font-mono">{blendAlpha.toFixed(2)}</span>
                  </div>
                  <Slider
                    min={0}
                    max={1}
                    step={0.05}
                    value={[blendAlpha]}
                    onValueChange={([v]) => onAlphaChange(Math.round(v * 100) / 100)}
                  />
                </div>
              )}
              <div className="space-y-1">
                <Label className="text-xs">Emergency Threshold (0–10)</Label>
                <Input
                  type="number"
                  min={0}
                  max={10}
                  step={0.5}
                  value={emergencyThreshold}
                  onChange={(e) => onThresholdChange(Math.max(0, Math.min(10, Number(e.target.value) || 0)))}
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {priorityResults.length > 0 && (
        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="glass-panel-dark border-white/10 xl:col-span-2">
            <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Aircraft Priority Ranking</CardTitle>
                <CardDescription>Click a row to inspect triggered fuzzy urgency rules.</CardDescription>
              </div>
              <Button size="sm" onClick={onNextTab} className="text-xs">
                Run Sequencing →
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Rank</TableHead>
                      <TableHead>Aircraft</TableHead>
                      <TableHead>Ready</TableHead>
                      <TableHead>Fuel/Wx/Del/Emg</TableHead>
                      <TableHead>Fuzzy</TableHead>
                      <TableHead>TOPSIS</TableHead>
                      <TableHead>Priority Score</TableHead>
                      <TableHead>Weight (1–10)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {priorityResults.map((pr) => (
                      <TableRow
                        key={pr.aircraft_id}
                        onClick={() => setSelectedId(pr.aircraft_id)}
                        className={`cursor-pointer ${
                          inspected?.aircraft_id === pr.aircraft_id ? "bg-primary/10" : ""
                        }`}
                      >
                        <TableCell className="font-mono font-bold">#{pr.topsis_rank}</TableCell>
                        <TableCell className="font-mono font-semibold">
                          {pr.aircraft_id}
                          {pr.is_emergency && (
                            <Badge variant="destructive" className="ml-1.5 text-[10px] px-1 py-0">EMG</Badge>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-xs">T+{pr.readiness_time_min}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {pr.raw_criteria.fuel_urgency.toFixed(1)} / {pr.raw_criteria.weather_impact.toFixed(1)} /{" "}
                          {pr.raw_criteria.delay_urgency.toFixed(1)} / {pr.raw_criteria.emergency_severity.toFixed(1)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {pr.fuzzy_score.toFixed(2)} · {pr.fuzzy_label}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{pr.topsis_score.toFixed(3)}</TableCell>
                        <TableCell className="font-mono font-semibold text-primary">
                          {pr.priority_score.toFixed(3)}
                        </TableCell>
                        <TableCell className="font-mono font-semibold">{pr.priority_weight.toFixed(2)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-panel-dark border-white/10">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Triggered Fuzzy Rules — {inspected?.aircraft_id ?? "—"}
              </CardTitle>
              <CardDescription>
                Explanatory Mamdani rule trace ({inspected?.fuzzy_label}, score {inspected?.fuzzy_score.toFixed(2)}/10).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 max-h-[420px] overflow-y-auto">
              {inspected?.triggered_rules.length ? (
                inspected.triggered_rules.map((rule) => (
                  <div
                    key={rule.rule_id}
                    className="rounded-lg border border-white/10 bg-black/20 p-2.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-primary">{rule.rule_id} → {rule.consequent}</span>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        α = {rule.firing_strength.toFixed(2)}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">{rule.description}</p>
                    <p className="text-[10px] font-mono text-foreground/70">
                      {Object.entries(rule.antecedents).map(([k, v]) => `${k}=${v}`).join(" AND ")}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-muted-foreground">No triggered rules to display.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
