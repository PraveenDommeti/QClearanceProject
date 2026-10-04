import React from "react";
import type { SequenceMetricsRow } from "@/types/sequencing";
import { Badge } from "@/components/ui/badge";
import { Clock, AlertTriangle } from "lucide-react";

interface ScheduleGanttProps {
  rows: SequenceMetricsRow[];
  title?: string;
}

export default function ScheduleGantt({ rows, title }: ScheduleGanttProps) {
  if (!rows || rows.length === 0) {
    return (
      <div className="rounded-xl border border-white/10 p-6 text-center text-sm text-muted-foreground">
        No schedule data available
      </div>
    );
  }

  const minTime = Math.min(...rows.map((r) => r.nominal_eta ?? r.scheduled_time));
  const maxTime = Math.max(...rows.map((r) => r.scheduled_time + (r.runway_occupancy || 1.5)));
  const span = Math.max(1, maxTime - minTime);

  return (
    <div className="space-y-3">
      {title && (
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-primary" />
            {title}
          </h4>
          <span className="text-[11px] text-muted-foreground">
            Window: T+{minTime.toFixed(1)}m → T+{maxTime.toFixed(1)}m ({span.toFixed(1)} min span)
          </span>
        </div>
      )}

      <div className="bg-black/30 border border-white/10 rounded-xl p-4 space-y-2 overflow-x-auto">
        {/* Time ruler */}
        <div className="flex justify-between text-[10px] text-muted-foreground border-b border-white/10 pb-1 mb-2">
          <span>T+{minTime.toFixed(0)}m</span>
          <span>T+{(minTime + span * 0.25).toFixed(0)}m</span>
          <span>T+{(minTime + span * 0.5).toFixed(0)}m</span>
          <span>T+{(minTime + span * 0.75).toFixed(0)}m</span>
          <span>T+{maxTime.toFixed(0)}m</span>
        </div>

        {/* Flight Gantt Bars */}
        <div className="space-y-2 min-w-[500px]">
          {rows.map((row, index) => {
            const startPct = Math.max(0, Math.min(95, ((row.scheduled_time - minTime) / span) * 100));
            const duration = Math.max(row.runway_occupancy || 1.2, 0.5);
            const widthPct = Math.max(3, Math.min(100 - startPct, (duration / span) * 100));

            const hasDelay = row.delay > 0.05;
            const isSevere = row.delay > 5 || row.violation;

            return (
              <div key={row.aircraft_id} className="group relative flex items-center h-8">
                {/* Aircraft label on left */}
                <div className="w-24 shrink-0 flex items-center gap-1 text-xs font-mono font-medium">
                  <span className="text-muted-foreground text-[10px] w-4">{index + 1}.</span>
                  <span className="truncate">{row.aircraft_id}</span>
                </div>

                {/* Track lane */}
                <div className="flex-1 relative h-6 bg-white/[0.03] rounded-md overflow-hidden">
                  {/* Scheduled Bar */}
                  <div
                    style={{ left: `${startPct}%`, width: `${widthPct}%` }}
                    className={`absolute top-0 bottom-0 rounded px-1.5 flex items-center justify-between text-[11px] font-semibold transition-all duration-300 shadow-sm ${
                      isSevere
                        ? "bg-rose-500/80 text-white border border-rose-400"
                        : hasDelay
                        ? "bg-amber-500/80 text-white border border-amber-400"
                        : "bg-emerald-500/80 text-white border border-emerald-400"
                    }`}
                  >
                    <span className="truncate">{row.aircraft_id}</span>
                    {hasDelay && (
                      <span className="text-[9px] font-mono opacity-90 hidden sm:inline">
                        +{row.delay.toFixed(1)}m
                      </span>
                    )}
                  </div>
                </div>

                {/* Status badge on right */}
                <div className="w-28 shrink-0 text-right pl-2">
                  {row.violation ? (
                    <Badge variant="destructive" className="text-[10px] py-0 px-1.5 gap-1">
                      <AlertTriangle className="w-2.5 h-2.5" /> Violation
                    </Badge>
                  ) : hasDelay ? (
                    <Badge variant="outline" className="text-[10px] py-0 px-1.5 text-amber-400 border-amber-400/40">
                      +{row.delay.toFixed(1)} min
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px] py-0 px-1.5 text-emerald-400 border-emerald-400/40">
                      On-Time
                    </Badge>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
