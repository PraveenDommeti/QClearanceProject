import ResearchAppLayout from "@/components/ResearchAppLayout";
import PipelineStepper from "@/components/research/PipelineStepper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useResearch } from "@/contexts/ResearchPipelineContext";
import { AlertTriangle, CheckCircle2, Play } from "lucide-react";
import { useMemo, useState } from "react";

export default function TOPSISRanking() {
  const {
    currentScenario,
    topsisResults,
    topsisStatus,
    runTOPSIS,
    errorState,
  } = useResearch();
  const [isRunning, setIsRunning] = useState(false);

  const rankedResults = useMemo(
    () => topsisResults.slice().sort((a, b) => a.rank - b.rank),
    [topsisResults],
  );

  const handleRun = () => {
    if (!currentScenario || isRunning) return;

    setIsRunning(true);
    window.setTimeout(() => {
      runTOPSIS();
      setIsRunning(false);
    }, 900);
  };

  return (
    <ResearchAppLayout subtitle="Module 3 — TOPSIS aircraft priority order">
      <div className="space-y-6 max-w-4xl mx-auto">
        <PipelineStepper currentStep={3} />

        <Card className="glass-panel-dark border-white/10">
          <CardHeader className="pb-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <CardTitle className="text-lg">TOPSIS Priority Ranking</CardTitle>
                <CardDescription className="mt-1">
                  Run TOPSIS to calculate the priority order for the aircraft in the current scenario.
                </CardDescription>
              </div>
              <Button
                onClick={handleRun}
                disabled={!currentScenario || isRunning}
                className="gap-2"
              >
                <Play className={`h-4 w-4 ${isRunning ? "animate-pulse" : "fill-current"}`} />
                {isRunning ? "Calculating..." : topsisStatus === "done" ? "Re-run TOPSIS" : "Run TOPSIS"}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {!currentScenario ? (
              <div className="rounded-lg border border-amber-400/30 bg-amber-400/5 p-4 text-sm text-amber-200">
                Generate or load a scenario before running TOPSIS.
              </div>
            ) : errorState.source === "topsis" && errorState.error ? (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorState.error.message}</span>
              </div>
            ) : isRunning ? (
              <div className="flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 p-5 text-sm">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
                <span>Calculating aircraft priority order...</span>
              </div>
            ) : rankedResults.length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-white/[0.02] p-5 text-sm text-muted-foreground">
                Click “Run TOPSIS” to generate the aircraft priority order.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  Aircraft priority order
                </div>
                <div className="overflow-x-auto rounded-lg border border-white/10">
                  <Table>
                    <TableHeader className="bg-muted/40">
                      <TableRow>
                        <TableHead className="w-24">Rank</TableHead>
                        <TableHead>Aircraft</TableHead>
                        <TableHead className="text-right">Priority score</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rankedResults.map((result) => (
                        <TableRow key={result.aircraft_id}>
                          <TableCell className="font-mono font-semibold">#{result.rank}</TableCell>
                          <TableCell className="font-mono font-bold">{result.aircraft_id}</TableCell>
                          <TableCell className="text-right font-mono">
                            {result.score.toFixed(3)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <Badge variant="outline" className="text-xs">
                  {rankedResults.length} aircraft ranked
                </Badge>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </ResearchAppLayout>
  );
}
