import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { runwayApi } from "@/services/runwayApi";
import type {
  ExperimentRecord,
  FeasibilityReport,
  ReviewAction,
  ReviewRecord,
  ReviewStatus,
  ScheduleAssignment,
  ScheduleMetrics,
} from "@/types/runway";
import { AlertTriangle, CheckCircle2, ClipboardCheck, ShieldAlert, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

interface HumanReviewPanelProps {
  experiment: ExperimentRecord | null;
  onUpdated: (status: ReviewStatus, latest: ReviewRecord) => void;
}

export default function HumanReviewPanel({ experiment, onUpdated }: HumanReviewPanelProps) {
  const [editedAssignments, setEditedAssignments] = useState<ScheduleAssignment[]>([]);
  const [reviewer, setReviewer] = useState("Research Reviewer");
  const [comments, setComments] = useState("");
  const [status, setStatus] = useState<ReviewStatus>("PENDING_REVIEW");
  const [history, setHistory] = useState<ReviewRecord[]>([]);
  const [liveValidation, setLiveValidation] = useState<FeasibilityReport | null>(null);
  const [liveMetrics, setLiveMetrics] = useState<ScheduleMetrics | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!experiment) return;
    const base =
      experiment.latest_review?.modified_assignments ?? experiment.recommendation.assignments ?? [];
    setEditedAssignments(base.map((a) => ({ ...a })));
    setStatus(experiment.review_status);
    setLiveValidation(null);
    setLiveMetrics(null);

    runwayApi
      .getReviewState(experiment.run_id)
      .then((res) => {
        setStatus(res.status);
        setHistory(res.history);
      })
      .catch(() => {
        setHistory(experiment.latest_review ? [experiment.latest_review] : []);
      });
  }, [experiment]);

  if (!experiment) {
    return (
      <Card className="glass-panel-dark border-white/10">
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          Run a sequencing comparison (or open an experiment from History) to review and approve/reject/modify the recommended schedule.
        </CardContent>
      </Card>
    );
  }

  const updateLandingTime = (index: number, landing_time_min: number) => {
    const next = editedAssignments.map((item, i) => {
      if (i !== index) return item;
      const ac = experiment.traffic_instance.aircraft.find((a) => a.aircraft_id === item.aircraft_id);
      return {
        ...item,
        landing_time_min,
        delay_min: ac ? landing_time_min - ac.readiness_time_min : item.delay_min,
      };
    });
    setEditedAssignments(next);
    setLiveValidation(null);
  };

  const handleRevalidate = async () => {
    setBusy(true);
    try {
      const resp = await runwayApi.validateSchedule({
        traffic_instance: experiment.traffic_instance,
        assignments: editedAssignments,
        priority_weights: Object.fromEntries(
          experiment.priority_config.criteria.map((c) => [c.key, c.weight]),
        ),
        priority_mode: experiment.priority_config.priority_mode,
        blend_alpha: experiment.priority_config.blend_alpha,
        emergency_threshold: experiment.priority_config.emergency_threshold,
      });
      setLiveValidation(resp.validation);
      setLiveMetrics(resp.metrics);
      if (resp.validation.is_feasible) {
        toast.success("Schedule passes all hard constraints");
      } else {
        toast.error(`Infeasible (${resp.validation.total_violations} violation(s))`);
      }
    } catch (err) {
      toast.error("Validation failed", { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (action: ReviewAction) => {
    if (!reviewer.trim()) {
      toast.warning("Enter a reviewer name.");
      return;
    }
    setBusy(true);
    try {
      const review = await runwayApi.submitReview(experiment.run_id, {
        reviewer: reviewer.trim(),
        action,
        comments,
        modified_assignments: action === "REJECT" ? undefined : editedAssignments,
      });
      setStatus(review.status);
      setHistory((prev) => [review, ...prev]);
      if (review.validation) setLiveValidation(review.validation);
      if (review.metrics) setLiveMetrics(review.metrics);
      onUpdated(review.status, review);
      toast.success(`Review recorded: ${review.status}`);
    } catch (err) {
      toast.error(`Review action '${action}' blocked`, { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const statusBadgeVariant =
    status === "APPROVED"
      ? "outline"
      : status === "REJECTED"
      ? "destructive"
      : "secondary";

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200 flex items-start gap-2.5">
        <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
        <span>
          <strong>Research Simulation Notice:</strong> This is an academic decision-support prototype,
          <strong> NOT an operational ATC clearance or certified safety system</strong>. Every manual edit
          is independently revalidated by the shared feasibility checker before approval is permitted.
        </span>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="glass-panel-dark border-white/10 xl:col-span-2">
          <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-emerald-400" />
                E. Human-in-the-Loop Schedule Review — {experiment.run_id}
              </CardTitle>
              <CardDescription>
                Base recommendation: {experiment.recommendation.selected_algorithm ?? experiment.recommendation.status}
              </CardDescription>
            </div>
            <Badge
              variant={statusBadgeVariant}
              className={status === "APPROVED" ? "text-emerald-400 border-emerald-500/40" : ""}
            >
              {status}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="overflow-x-auto rounded border border-white/10">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Aircraft</TableHead>
                    <TableHead>Ready (min)</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Assigned Landing (min)</TableHead>
                    <TableHead className="text-right">Wait Delay</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {editedAssignments.map((a, idx) => {
                    const pr = experiment.priority_results.find((p) => p.aircraft_id === a.aircraft_id);
                    return (
                      <TableRow key={`${a.aircraft_id}-${idx}`}>
                        <TableCell className="font-mono font-semibold text-xs">
                          {a.aircraft_id}
                          {pr?.is_emergency && (
                            <Badge variant="destructive" className="ml-1.5 text-[10px] px-1 py-0">EMG</Badge>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-xs">T+{pr?.readiness_time_min ?? "—"}</TableCell>
                        <TableCell className="font-mono text-xs text-primary">
                          {pr ? `${pr.priority_score.toFixed(3)} (w=${pr.priority_weight.toFixed(2)})` : "—"}
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            value={a.landing_time_min}
                            onChange={(e) => updateLandingTime(idx, Math.round(Number(e.target.value) || 0))}
                            className="h-8 w-24 font-mono text-xs"
                          />
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          {a.delay_min >= 0 ? `+${a.delay_min}m` : `${a.delay_min}m`}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {editedAssignments.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-xs text-muted-foreground">
                        No feasible recommendation assignments available to edit (e.g., runway unavailable).
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            {liveValidation && (
              <div
                className={`rounded-lg border p-3 text-xs space-y-1 ${
                  liveValidation.is_feasible
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-destructive/40 bg-destructive/10 text-destructive"
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {liveValidation.is_feasible ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <XCircle className="h-4 w-4" />
                  )}
                  {liveValidation.is_feasible
                    ? `Feasible! Weighted delay = ${liveMetrics?.weighted_total_delay.toFixed(2)}, Avg wait = ${liveMetrics?.average_waiting_delay_min.toFixed(2)}m`
                    : `Infeasible (${liveValidation.total_violations} violation(s)) — cannot approve`}
                </div>
                {liveValidation.validation_errors.map((err, i) => (
                  <p key={i} className="text-[11px]">• {err}</p>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="glass-panel-dark border-white/10">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Review Decision & Audit Trail</CardTitle>
            <CardDescription>Persisted in SQLite with full validation status.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Reviewer</Label>
              <Input value={reviewer} onChange={(e) => setReviewer(e.target.value)} className="h-8 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Comments / Operational Justification</Label>
              <Textarea
                rows={3}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Reason for approval, rejection, or manual slot shift..."
                className="text-xs"
              />
            </div>

            <div className="flex flex-col gap-2">
              <Button variant="outline" size="sm" onClick={handleRevalidate} disabled={busy || editedAssignments.length === 0}>
                Revalidate Edits
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleSubmit("MODIFY")}
                disabled={busy || editedAssignments.length === 0}
                className="gap-1.5"
              >
                <AlertTriangle className="h-3.5 w-3.5" /> Submit Modified Schedule
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  onClick={() => handleSubmit("APPROVE")}
                  disabled={busy || editedAssignments.length === 0}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  Approve
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => handleSubmit("REJECT")}
                  disabled={busy}
                >
                  Reject
                </Button>
              </div>
            </div>

            <div className="border-t border-white/10 pt-3 space-y-2 max-h-64 overflow-y-auto">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Audit History ({history.length})
              </p>
              {history.length === 0 ? (
                <p className="text-xs text-muted-foreground">No review actions recorded yet.</p>
              ) : (
                history.map((item) => (
                  <div key={item.review_id} className="rounded-lg border border-white/10 bg-black/20 p-2 text-[11px] space-y-0.5">
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold">{item.action} → {item.status}</span>
                      <span className="text-muted-foreground font-mono">{new Date(item.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <p className="text-muted-foreground">By {item.reviewer}{item.comments ? ` — ${item.comments}` : ""}</p>
                    {item.validation && (
                      <p className={item.validation.is_feasible ? "text-emerald-400" : "text-destructive"}>
                        Validator: {item.validation.is_feasible ? "Feasible" : `${item.validation.total_violations} violation(s)`}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
