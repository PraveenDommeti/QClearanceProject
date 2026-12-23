import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { runwayApi } from "@/services/runwayApi";
import type { ExperimentRecord, ExperimentSummary } from "@/types/runway";
import { Download, FileSpreadsheet, FolderOpen, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

interface ExperimentHistoryPanelProps {
  activeRunId?: string;
  refreshSignal: number;
  onLoadExperiment: (record: ExperimentRecord) => void;
}

export default function ExperimentHistoryPanel({
  activeRunId,
  refreshSignal,
  onLoadExperiment,
}: ExperimentHistoryPanelProps) {
  const [runs, setRuns] = useState<ExperimentSummary[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchRuns = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await runwayApi.listExperiments(100);
      setRuns(resp.experiments);
    } catch (err) {
      toast.error("Failed to load experiment history", { description: (err as Error).message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRuns();
  }, [fetchRuns, refreshSignal]);

  const handleOpen = async (runId: string) => {
    try {
      const record = await runwayApi.getExperiment(runId);
      onLoadExperiment(record);
      toast.success(`Loaded run ${runId}`);
    } catch (err) {
      toast.error("Failed to load run", { description: (err as Error).message });
    }
  };

  return (
    <Card className="glass-panel-dark border-white/10">
      <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle className="text-base">Saved Experiments (SQLite History)</CardTitle>
          <CardDescription>
            Full reproducible snapshots including traffic inputs, priority configs, random seeds, solver versions, and review status.
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={fetchRuns} disabled={loading} className="gap-1.5 text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Run ID</TableHead>
                <TableHead>Instance</TableHead>
                <TableHead>Context</TableHead>
                <TableHead>N / Seed</TableHead>
                <TableHead>Runway</TableHead>
                <TableHead>Winner</TableHead>
                <TableHead>Review</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.map((r) => (
                <TableRow key={r.run_id} className={activeRunId === r.run_id ? "bg-primary/10" : ""}>
                  <TableCell className="font-mono text-xs font-semibold">{r.run_id}</TableCell>
                  <TableCell className="font-mono text-xs">{r.traffic_instance_id}</TableCell>
                  <TableCell className="text-xs">{r.operating_scenario_id ?? "CUSTOM"}</TableCell>
                  <TableCell className="font-mono text-xs">{r.aircraft_count} / {r.random_seed}</TableCell>
                  <TableCell>
                    <Badge variant={r.runway_status === "BLOCKED" ? "destructive" : "outline"} className="text-[10px]">
                      {r.runway_status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs font-medium">{r.selected_algorithm ?? r.recommendation_status}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[10px]">{r.review_status}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button size="sm" variant="secondary" className="h-7 px-2 text-[11px] gap-1" onClick={() => handleOpen(r.run_id)}>
                        <FolderOpen className="h-3 w-3" /> Load
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" asChild title="Export CSV">
                        <a href={runwayApi.exportUrl(r.run_id, "csv")} download>
                          <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
                        </a>
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" asChild title="Export JSON">
                        <a href={runwayApi.exportUrl(r.run_id, "json")} download>
                          <Download className="h-3.5 w-3.5 text-blue-400" />
                        </a>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {runs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-xs text-muted-foreground">
                    No saved experiment runs yet. Run a comparison to persist it in SQLite.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
