import ResearchAppLayout from "@/components/ResearchAppLayout";
import ComparativeSequencingPanel from "@/components/runway/ComparativeSequencingPanel";
import ExperimentHistoryPanel from "@/components/runway/ExperimentHistoryPanel";
import HumanReviewPanel from "@/components/runway/HumanReviewPanel";
import PerformanceDashboardPanel from "@/components/runway/PerformanceDashboardPanel";
import PriorityPanel from "@/components/runway/PriorityPanel";
import TrafficSetupPanel from "@/components/runway/TrafficSetupPanel";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { runwayApi, type HealthResponse, type Phase1ScenarioTemplate } from "@/services/runwayApi";
import {
  DEFAULT_AIRCRAFT_WEIGHTS,
  type ExperimentRecord,
  type PriorityMode,
  type PriorityResult,
  type TrafficInstance,
} from "@/types/runway";
import { BarChart3, Brain, ClipboardCheck, Cpu, History, Plane, Server } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export default function RunwayWorkbench() {
  const [activeTab, setActiveTab] = useState("setup");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [templates, setTemplates] = useState<Phase1ScenarioTemplate[]>([]);

  const [trafficInstance, setTrafficInstance] = useState<TrafficInstance | null>(null);
  const [priorityResults, setPriorityResults] = useState<PriorityResult[]>([]);
  const [weights, setWeights] = useState<Record<string, number>>({ ...DEFAULT_AIRCRAFT_WEIGHTS });
  const [priorityMode, setPriorityMode] = useState<PriorityMode>("topsis_only");
  const [blendAlpha, setBlendAlpha] = useState(0.35);
  const [emergencyThreshold, setEmergencyThreshold] = useState(7.0);

  const [experiment, setExperiment] = useState<ExperimentRecord | null>(null);
  const [historyRefresh, setHistoryRefresh] = useState(0);

  useEffect(() => {
    Promise.all([runwayApi.health(), runwayApi.listPhase1Templates()])
      .then(([h, t]) => {
        setHealth(h);
        setTemplates(t.scenarios);
        setBackendError(null);
      })
      .catch((err) => {
        setBackendError((err as Error).message);
        toast.error("FastAPI backend unreachable", {
          description: "Start the backend with: uvicorn backend.app:app --port 8000",
        });
      });
  }, []);

  const handleLoadExperiment = (record: ExperimentRecord) => {
    setTrafficInstance(record.traffic_instance);
    setPriorityResults(record.priority_results);
    setWeights(
      Object.fromEntries(record.priority_config.criteria.map((c) => [c.key, c.weight])),
    );
    setPriorityMode(record.priority_config.priority_mode);
    setBlendAlpha(record.priority_config.blend_alpha);
    setEmergencyThreshold(record.priority_config.emergency_threshold);
    setExperiment(record);
    setActiveTab("dashboard");
  };

  return (
    <ResearchAppLayout subtitle="Phase-II Aircraft-Level Runway Sequencing Workbench (FastAPI + SQLite)">
      <div className="space-y-4 max-w-[1600px] mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-card/60 p-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <Server className="h-5 w-5 text-primary" />
              QClearance Phase-II Workbench
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Academic simulation & decision-support prototype only — NOT an operational ATC or certified safety system.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {health ? (
              <>
                <Badge variant="outline" className="text-emerald-400 border-emerald-500/40 text-[11px]">
                  API Connected · v{health.version}
                </Badge>
                <Badge variant="outline" className="font-mono text-[11px]">
                  {health.solver_backend}
                </Badge>
              </>
            ) : (
              <Badge variant="destructive" className="text-[11px]">
                Backend Offline {backendError ? `(${backendError})` : ""}
              </Badge>
            )}
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="flex flex-wrap h-auto gap-1 bg-black/30 p-1">
            <TabsTrigger value="setup" className="text-xs gap-1.5">
              <Plane className="h-3.5 w-3.5" /> A. Traffic Setup
            </TabsTrigger>
            <TabsTrigger value="priority" className="text-xs gap-1.5">
              <Brain className="h-3.5 w-3.5" /> B. Priority Ranking
            </TabsTrigger>
            <TabsTrigger value="compare" className="text-xs gap-1.5">
              <Cpu className="h-3.5 w-3.5" /> C. Sequencing Compare
            </TabsTrigger>
            <TabsTrigger value="dashboard" className="text-xs gap-1.5">
              <BarChart3 className="h-3.5 w-3.5" /> D. Performance Dashboard
            </TabsTrigger>
            <TabsTrigger value="review" className="text-xs gap-1.5">
              <ClipboardCheck className="h-3.5 w-3.5" /> E. Human Review
            </TabsTrigger>
            <TabsTrigger value="history" className="text-xs gap-1.5">
              <History className="h-3.5 w-3.5" /> History & Exports
            </TabsTrigger>
          </TabsList>

          <TabsContent value="setup" className="m-0">
            <TrafficSetupPanel
              templates={templates}
              trafficInstance={trafficInstance}
              onChange={(next) => {
                setTrafficInstance(next);
                setPriorityResults([]);
              }}
              onGenerated={(next) => {
                setTrafficInstance(next);
                setPriorityResults([]);
                setExperiment(null);
              }}
              onNextTab={() => setActiveTab("priority")}
            />
          </TabsContent>

          <TabsContent value="priority" className="m-0">
            <PriorityPanel
              trafficInstance={trafficInstance}
              priorityResults={priorityResults}
              weights={weights}
              priorityMode={priorityMode}
              blendAlpha={blendAlpha}
              emergencyThreshold={emergencyThreshold}
              onWeightsChange={(w) => {
                setWeights(w);
                setPriorityResults([]);
              }}
              onModeChange={(m) => {
                setPriorityMode(m);
                setPriorityResults([]);
              }}
              onAlphaChange={(a) => {
                setBlendAlpha(a);
                setPriorityResults([]);
              }}
              onThresholdChange={(t) => {
                setEmergencyThreshold(t);
                setPriorityResults([]);
              }}
              onCalculated={setPriorityResults}
              onNextTab={() => setActiveTab("compare")}
            />
          </TabsContent>

          <TabsContent value="compare" className="m-0">
            <ComparativeSequencingPanel
              trafficInstance={trafficInstance}
              weights={weights}
              priorityMode={priorityMode}
              blendAlpha={blendAlpha}
              emergencyThreshold={emergencyThreshold}
              experiment={experiment}
              onCompleted={(rec) => {
                setExperiment(rec);
                setPriorityResults(rec.priority_results);
                setHistoryRefresh((n) => n + 1);
              }}
              onNextTab={() => setActiveTab("dashboard")}
            />
          </TabsContent>

          <TabsContent value="dashboard" className="m-0">
            <PerformanceDashboardPanel
              experiment={experiment}
              onNextTab={() => setActiveTab("review")}
            />
          </TabsContent>

          <TabsContent value="review" className="m-0">
            <HumanReviewPanel
              experiment={experiment}
              onUpdated={(newStatus, latest) => {
                setExperiment((prev) =>
                  prev ? { ...prev, review_status: newStatus, latest_review: latest } : null,
                );
                setHistoryRefresh((n) => n + 1);
              }}
            />
          </TabsContent>

          <TabsContent value="history" className="m-0">
            <ExperimentHistoryPanel
              activeRunId={experiment?.run_id}
              refreshSignal={historyRefresh}
              onLoadExperiment={handleLoadExperiment}
            />
          </TabsContent>
        </Tabs>
      </div>
    </ResearchAppLayout>
  );
}
