import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { runwayApi, type Phase1ScenarioTemplate } from "@/services/runwayApi";
import type { AircraftInput, ClosedInterval, RunwayStatus, TrafficInstance } from "@/types/runway";
import { AlertTriangle, CheckCircle2, FileUp, Play, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

interface TrafficSetupPanelProps {
  templates: Phase1ScenarioTemplate[];
  trafficInstance: TrafficInstance | null;
  onChange: (next: TrafficInstance) => void;
  onGenerated: (next: TrafficInstance) => void;
  onNextTab: () => void;
}

const AIRCRAFT_PRESETS = [5, 10, 12, 20];
const AIRCRAFT_TYPES = ["A320", "B737", "A321", "A330", "B777", "B787", "CRJ9", "E190"];

export default function TrafficSetupPanel({
  templates,
  trafficInstance,
  onChange,
  onGenerated,
  onNextTab,
}: TrafficSetupPanelProps) {
  const [scenarioId, setScenarioId] = useState("S3");
  const [aircraftCount, setAircraftCount] = useState(10);
  const [seed, setSeed] = useState(42);
  const [busy, setBusy] = useState(false);
  const [validationInfo, setValidationInfo] = useState<{
    valid: boolean;
    runway_status: RunwayStatus;
    open_slot_count: number;
    capacity_warning?: string | null;
  } | null>(null);
  const [newClosureStart, setNewClosureStart] = useState("20");
  const [newClosureEnd, setNewClosureEnd] = useState("28");
  const [newClosureReason, setNewClosureReason] = useState("Runway inspection");
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleGenerate = async (overrideCount?: number, overrideScenario?: string) => {
    const count = overrideCount ?? aircraftCount;
    const sc = overrideScenario ?? scenarioId;
    setBusy(true);
    setValidationInfo(null);
    try {
      const resp = await runwayApi.generateTraffic({
        operating_scenario_id: sc,
        aircraft_count: Math.max(1, Math.min(50, count)),
        random_seed: seed,
      });
      onGenerated(resp.traffic_instance);
      setValidationInfo({
        valid: true,
        runway_status: resp.runway_status,
        open_slot_count: computeOpenSlots(resp.traffic_instance),
        capacity_warning:
          resp.runway_status === "BLOCKED"
            ? "Runway is completely closed across the planning horizon (S6 context)."
            : null,
      });
      toast.success(`Generated ${resp.traffic_instance.aircraft.length} aircraft (${sc})`, {
        description: `Runway status: ${resp.runway_status} • Seed ${seed}`,
      });
    } catch (err) {
      toast.error("Failed to generate traffic instance", { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const handleValidate = async () => {
    if (!trafficInstance) return;
    setBusy(true);
    try {
      const resp = await runwayApi.validateTraffic(trafficInstance);
      setValidationInfo(resp);
      if (resp.capacity_warning) {
        toast.warning("Traffic validated with capacity warning", { description: resp.capacity_warning });
      } else {
        toast.success("Traffic instance valid", {
          description: `${resp.aircraft_count} aircraft • ${resp.open_slot_count} open slot(s) • ${resp.runway_status}`,
        });
      }
    } catch (err) {
      setValidationInfo(null);
      toast.error("Validation failed", { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const computeOpenSlots = (inst: TrafficInstance) => {
    const rwy = inst.runway_config;
    let count = 0;
    for (let t = rwy.horizon_start_min; t <= rwy.horizon_end_min; t += Math.max(1, rwy.time_step_min)) {
      const closed = rwy.closed_intervals.some((iv) => t >= iv.start_min && t <= iv.end_min);
      if (!closed) count++;
    }
    return count;
  };

  const updateRunway = (patch: Partial<TrafficInstance["runway_config"]>) => {
    if (!trafficInstance) return;
    setValidationInfo(null);
    onChange({
      ...trafficInstance,
      runway_config: { ...trafficInstance.runway_config, ...patch },
    });
  };

  const addClosure = () => {
    if (!trafficInstance) return;
    const start_min = Math.max(0, Number(newClosureStart) || 0);
    const end_min = Math.max(start_min, Number(newClosureEnd) || start_min);
    const next: ClosedInterval[] = [
      ...trafficInstance.runway_config.closed_intervals,
      { start_min, end_min, reason: newClosureReason || "Closure" },
    ];
    updateRunway({ closed_intervals: next });
  };

  const removeClosure = (index: number) => {
    if (!trafficInstance) return;
    updateRunway({
      closed_intervals: trafficInstance.runway_config.closed_intervals.filter((_, i) => i !== index),
    });
  };

  const updateAircraftField = <K extends keyof AircraftInput>(
    index: number,
    field: K,
    value: AircraftInput[K],
  ) => {
    if (!trafficInstance) return;
    setValidationInfo(null);
    const next = trafficInstance.aircraft.map((ac, i) => (i === index ? { ...ac, [field]: value } : ac));
    onChange({ ...trafficInstance, aircraft: next });
  };

  const addAircraft = () => {
    if (!trafficInstance) return;
    const nextNum = trafficInstance.aircraft.length + 1;
    const ac: AircraftInput = {
      aircraft_id: `AC${String(nextNum).padStart(2, "0")}`,
      aircraft_type: "A320",
      readiness_time_min: Math.min(
        trafficInstance.runway_config.horizon_end_min,
        trafficInstance.runway_config.horizon_start_min + 10,
      ),
      fuel_urgency: 5.0,
      weather_impact: 4.0,
      delay_urgency: 4.0,
      emergency_severity: 0.0,
      wake_category: "Medium",
    };
    onChange({ ...trafficInstance, aircraft: [...trafficInstance.aircraft, ac] });
  };

  const removeAircraft = (index: number) => {
    if (!trafficInstance || trafficInstance.aircraft.length <= 1) return;
    onChange({
      ...trafficInstance,
      aircraft: trafficInstance.aircraft.filter((_, i) => i !== index),
    });
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as TrafficInstance;
        if (!parsed.aircraft || !parsed.runway_config || !parsed.traffic_instance_id) {
          throw new Error("Expected JSON with traffic_instance_id, runway_config, and aircraft[].");
        }
        onGenerated(parsed);
        setValidationInfo(null);
        toast.success(`Imported ${parsed.aircraft.length} aircraft`);
      } catch (err) {
        toast.error("Invalid traffic JSON", { description: (err as Error).message });
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const openSlots = trafficInstance ? computeOpenSlots(trafficInstance) : 0;
  const isBlocked = trafficInstance ? openSlots === 0 : false;

  return (
    <div className="space-y-4">
      {isBlocked && (
        <div className="flex items-start gap-3 rounded-xl border border-destructive/50 bg-destructive/10 p-4 text-sm">
          <ShieldAlert className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-destructive">Runway Unavailable (Blocked Across Horizon)</p>
            <p className="text-xs text-muted-foreground mt-1">
              Every slot in [{trafficInstance?.runway_config.horizon_start_min}, {trafficInstance?.runway_config.horizon_end_min}] is covered by a closure interval (such as S6).
              Ordinary landing schedules will be blocked and return <code className="font-mono">RUNWAY_UNAVAILABLE</code>.
              Remove or shorten a closure interval below to model a reopening window.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="glass-panel-dark border-white/10">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">A. Operating Context & Traffic Generator</CardTitle>
            <CardDescription>
              S1–S6 describe operating conditions only — each generated entry is an individual aircraft arrival.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Operating Scenario Template</Label>
              <Select value={scenarioId} onValueChange={setScenarioId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {templates.map((t) => (
                    <SelectItem key={t.scenario_id} value={t.scenario_id}>
                      {t.scenario_id} — {t.name}
                    </SelectItem>
                  ))}
                  <SelectItem value="CUSTOM">CUSTOM — Balanced Custom Context</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="p2-ac-count">Aircraft Count (N)</Label>
                <Input
                  id="p2-ac-count"
                  type="number"
                  min={1}
                  max={50}
                  value={aircraftCount}
                  onChange={(e) => setAircraftCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                />
                <div className="flex gap-1.5 pt-1 flex-wrap">
                  {AIRCRAFT_PRESETS.map((n) => (
                    <Button
                      key={n}
                      type="button"
                      variant={aircraftCount === n ? "default" : "outline"}
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => {
                        setAircraftCount(n);
                        handleGenerate(n, scenarioId);
                      }}
                      disabled={busy}
                    >
                      {n} AC
                    </Button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p2-seed">Random Seed</Label>
                <Input
                  id="p2-seed"
                  type="number"
                  min={0}
                  value={seed}
                  onChange={(e) => setSeed(Math.max(0, Number(e.target.value) || 0))}
                />
                <p className="text-[11px] text-muted-foreground pt-1">
                  Identical context + seed reproduces the exact instance.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button onClick={() => handleGenerate()} disabled={busy} className="gap-2">
                <Play className="h-4 w-4" />
                {busy ? "Generating..." : "Generate Traffic"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => fileRef.current?.click()}
                className="gap-2"
              >
                <FileUp className="h-4 w-4" />
                Import JSON
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                onChange={handleImportJSON}
                className="hidden"
              />
              <Button
                type="button"
                variant="secondary"
                onClick={handleValidate}
                disabled={!trafficInstance || busy}
                className="gap-2"
              >
                <CheckCircle2 className="h-4 w-4" />
                Validate Inputs
              </Button>
            </div>

            {validationInfo && (
              <div
                className={`rounded-lg border px-3 py-2 text-xs flex items-center gap-2 ${
                  validationInfo.capacity_warning
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                    : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                }`}
              >
                {validationInfo.capacity_warning ? (
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                )}
                <span>
                  Status: <strong>{validationInfo.runway_status}</strong> · {validationInfo.open_slot_count} open slot(s)
                  {validationInfo.capacity_warning ? ` — ${validationInfo.capacity_warning}` : ""}
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="glass-panel-dark border-white/10">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Runway Configuration & Closures</CardTitle>
            <CardDescription>
              Single-runway arrivals-only model with uniform symmetric separation (synthetic defaults).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!trafficInstance ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                Generate or import a traffic instance to edit runway constraints.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Runway ID</Label>
                    <Input
                      value={trafficInstance.runway_config.runway_id}
                      onChange={(e) => updateRunway({ runway_id: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Start (min)</Label>
                    <Input
                      type="number"
                      min={0}
                      value={trafficInstance.runway_config.horizon_start_min}
                      onChange={(e) => updateRunway({ horizon_start_min: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">End (min)</Label>
                    <Input
                      type="number"
                      min={trafficInstance.runway_config.horizon_start_min}
                      value={trafficInstance.runway_config.horizon_end_min}
                      onChange={(e) =>
                        updateRunway({
                          horizon_end_min: Math.max(
                            trafficInstance.runway_config.horizon_start_min,
                            Number(e.target.value) || 0,
                          ),
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Min Sep (min)</Label>
                    <Input
                      type="number"
                      min={1}
                      value={trafficInstance.runway_config.minimum_separation_min}
                      onChange={(e) => updateRunway({ minimum_separation_min: Math.max(1, Number(e.target.value) || 1) })}
                    />
                  </div>
                </div>

                <div className="space-y-2 border-t border-white/10 pt-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">Closed Intervals (inclusive minutes)</Label>
                    <Badge variant={isBlocked ? "destructive" : "outline"} className="text-[10px]">
                      {openSlots} open slot(s)
                    </Badge>
                  </div>

                  {trafficInstance.runway_config.closed_intervals.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground">No runway closures configured.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {trafficInstance.runway_config.closed_intervals.map((iv, idx) => (
                        <div
                          key={`${iv.start_min}-${iv.end_min}-${idx}`}
                          className="flex items-center justify-between rounded-md border border-white/10 bg-black/20 px-2.5 py-1.5 text-xs"
                        >
                          <span className="font-mono">
                            [{iv.start_min}, {iv.end_min}] min{" "}
                            <span className="text-muted-foreground font-sans">— {iv.reason ?? "Closed"}</span>
                          </span>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 text-destructive"
                            onClick={() => removeClosure(idx)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-end gap-2 pt-1 flex-wrap">
                    <div className="w-20 space-y-1">
                      <Label className="text-[10px]">Start</Label>
                      <Input
                        type="number"
                        min={0}
                        value={newClosureStart}
                        onChange={(e) => setNewClosureStart(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="w-20 space-y-1">
                      <Label className="text-[10px]">End</Label>
                      <Input
                        type="number"
                        min={0}
                        value={newClosureEnd}
                        onChange={(e) => setNewClosureEnd(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="flex-1 min-w-[120px] space-y-1">
                      <Label className="text-[10px]">Reason</Label>
                      <Input
                        value={newClosureReason}
                        onChange={(e) => setNewClosureReason(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                    <Button size="sm" variant="outline" onClick={addClosure} className="h-8 gap-1 text-xs">
                      <Plus className="h-3.5 w-3.5" /> Add Closure
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {trafficInstance && (
        <Card className="glass-panel-dark border-white/10">
          <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                Aircraft Arrivals ({trafficInstance.aircraft.length}) — {trafficInstance.traffic_instance_id}
              </CardTitle>
              <CardDescription>
                All four priority criteria are benefit-oriented (0–10, higher = more urgent). Scenario{" "}
                <code className="font-mono">training_value</code> is intentionally excluded.
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={addAircraft} className="gap-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" /> Add Aircraft
              </Button>
              <Button size="sm" onClick={onNextTab} className="text-xs">
                Continue to Priority →
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Ready (min)</TableHead>
                    <TableHead>Fuel Urg. (0–10)</TableHead>
                    <TableHead>Weather Imp. (0–10)</TableHead>
                    <TableHead>Delay Urg. (0–10)</TableHead>
                    <TableHead>Emergency (0–10)</TableHead>
                    <TableHead>Event</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {trafficInstance.aircraft.map((ac, idx) => (
                    <TableRow key={`${ac.aircraft_id}-${idx}`}>
                      <TableCell className="font-mono font-semibold text-xs">
                        <Input
                          value={ac.aircraft_id}
                          onChange={(e) => updateAircraftField(idx, "aircraft_id", e.target.value)}
                          className="h-8 w-20 font-mono text-xs"
                        />
                      </TableCell>
                      <TableCell>
                        <Select
                          value={ac.aircraft_type}
                          onValueChange={(v) => updateAircraftField(idx, "aircraft_type", v)}
                        >
                          <SelectTrigger className="h-8 w-24 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {AIRCRAFT_TYPES.map((t) => (
                              <SelectItem key={t} value={t}>{t}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          min={trafficInstance.runway_config.horizon_start_min}
                          max={trafficInstance.runway_config.horizon_end_min}
                          value={ac.readiness_time_min}
                          onChange={(e) =>
                            updateAircraftField(idx, "readiness_time_min", Math.round(Number(e.target.value) || 0))
                          }
                          className="h-8 w-20 text-xs font-mono"
                        />
                      </TableCell>
                      {(["fuel_urgency", "weather_impact", "delay_urgency", "emergency_severity"] as const).map(
                        (field) => (
                          <TableCell key={field}>
                            <Input
                              type="number"
                              step={0.5}
                              min={0}
                              max={10}
                              value={ac[field]}
                              onChange={(e) =>
                                updateAircraftField(
                                  idx,
                                  field,
                                  Math.max(0, Math.min(10, Number(e.target.value) || 0)),
                                )
                              }
                              className={`h-8 w-20 text-xs font-mono ${
                                field === "emergency_severity" && ac[field] >= 7 ? "border-destructive/60 text-destructive" : ""
                              }`}
                            />
                          </TableCell>
                        ),
                      )}
                      <TableCell className="text-[11px] text-muted-foreground max-w-[160px] truncate">
                        {ac.emergency_severity >= 7 ? (
                          <Badge variant="destructive" className="text-[10px]">Emergency</Badge>
                        ) : (
                          ac.declared_event ?? "Routine"
                        )}
                      </TableCell>
                      <TableCell>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive"
                          disabled={trafficInstance.aircraft.length <= 1}
                          onClick={() => removeAircraft(idx)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
