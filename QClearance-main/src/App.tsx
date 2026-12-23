import ProtectedRoute from "@/components/ProtectedRoute";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AnalysisProvider } from "@/contexts/AnalysisContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { FlightDataProvider } from "@/contexts/FlightDataContext";
import { ResearchPipelineProvider } from "@/contexts/ResearchPipelineContext";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import IncidentReplay from "./pages/IncidentReplay";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import ResearchHome from "./pages/research/ResearchHome";
import ScenarioGenerator from "./pages/research/ScenarioGenerator";
import FuzzyAnalysis from "./pages/research/FuzzyAnalysis";
import TOPSISRanking from "./pages/research/TOPSISRanking";
import Sequencing from "./pages/research/Sequencing";
import Optimization from "./pages/research/Optimization";
import HumanReview from "./pages/research/HumanReview";
import Evaluation from "./pages/research/Evaluation";
import Methodology from "./pages/research/Methodology";
import RunwayWorkbench from "./pages/research/RunwayWorkbench";
import Settings from "./pages/research/Settings";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <FlightDataProvider>
        <AnalysisProvider>
          <ResearchPipelineProvider>
            <TooltipProvider>
              <Toaster />
              <Sonner />
              <BrowserRouter>
                <Routes>
                  {/* Public routes */}
                  <Route path="/login" element={<Login />} />

                  {/* Protected routes — Operations dashboard */}
                  <Route path="/" element={<Navigate to="/dashboard" replace />} />
                  <Route
                    path="/dashboard"
                    element={
                      <ProtectedRoute>
                        <Dashboard />
                      </ProtectedRoute>
                    }
                  />

                  {/* Audit replay route - requires supervisor/admin */}
                  <Route
                    path="/audit/:incidentId"
                    element={
                      <ProtectedRoute requiredPermissions={["view-audit", "replay-incidents"]}>
                        <IncidentReplay />
                      </ProtectedRoute>
                    }
                  />

                  {/* Full replay without specific incident */}
                  <Route
                    path="/replay"
                    element={
                      <ProtectedRoute requiredPermissions={["view-audit", "replay-incidents"]}>
                        <IncidentReplay />
                      </ProtectedRoute>
                    }
                  />

                  {/* Protected routes — Research pipeline */}
                  <Route
                    path="/research"
                    element={
                      <ProtectedRoute>
                        <ResearchHome />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/research/scenarios"
                    element={
                      <ProtectedRoute>
                        <ScenarioGenerator />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/research/fuzzy"
                    element={
                      <ProtectedRoute>
                        <FuzzyAnalysis />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/research/topsis"
                    element={
                      <ProtectedRoute>
                        <TOPSISRanking />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/research/sequencing"
                    element={
                      <ProtectedRoute>
                        <Sequencing />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/research/optimization"
                    element={
                      <ProtectedRoute>
                        <Optimization />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/research/review"
                    element={
                      <ProtectedRoute>
                        <HumanReview />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/research/evaluation"
                    element={
                      <ProtectedRoute>
                        <Evaluation />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/research/phase2"
                    element={
                      <ProtectedRoute>
                        <RunwayWorkbench />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/research/methodology"
                    element={
                      <ProtectedRoute>
                        <Methodology />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/research/settings"
                    element={
                      <ProtectedRoute>
                        <Settings />
                      </ProtectedRoute>
                    }
                  />

                  {/* Catch-all route */}
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </BrowserRouter>
            </TooltipProvider>
          </ResearchPipelineProvider>
        </AnalysisProvider>
      </FlightDataProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
