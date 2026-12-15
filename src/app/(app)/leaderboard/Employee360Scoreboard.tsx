"use client";

import { useState, useEffect } from "react";
import { Loader2, CheckCircle2, AlertTriangle, Target, Award, TrendingUp } from "lucide-react";
import { Card, SectionTitle, Badge } from "../_components/ui";

type EmployeeOpt = { id: string; name: string; roleTitle: string };

export default function Employee360Scoreboard({
  employees,
  mode,
  monthValue,
  weekValue,
  periodValue,
  initialEmployeeId,
}: {
  employees: EmployeeOpt[];
  mode: string;
  monthValue: string;
  weekValue: string;
  periodValue: string;
  initialEmployeeId?: string;
}) {
  const [selectedId, setSelectedId] = useState(initialEmployeeId || employees[0]?.id || "");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({
      employeeId: selectedId,
      mode,
      month: monthValue,
      week: weekValue,
      period: periodValue,
    });
    fetch(`/api/leaderboard/employee-360?${params.toString()}`)
      .then((r) => r.json())
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, mode, monthValue, weekValue, periodValue]);

  if (!employees.length) return null;

  return (
    <Card id="scoreboard-360" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionTitle>360° Employee Performance Scoreboard</SectionTitle>
          <p className="text-xs text-slate-500 mt-0.5">
            Complete bucket distribution, task requirements, behaviour analysis, and improvement areas.
          </p>
        </div>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 focus:outline-hidden focus:border-blue-500"
        >
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name} ({e.roleTitle})
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-10 text-sm text-slate-500 gap-2">
          <Loader2 size={16} className="animate-spin" /> Loading 360° scoreboard...
        </div>
      ) : data && !data.error ? (
        <div className="space-y-5">
          {/* Top KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] font-medium text-slate-500">Total Tasks</div>
              <div className="text-xl font-bold text-slate-900 mt-0.5">{data.summary.totalTasks}</div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
              <div className="text-[11px] font-medium text-emerald-700">Completed</div>
              <div className="text-xl font-bold text-emerald-800 mt-0.5">{data.summary.closedTasks}</div>
            </div>
            <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3">
              <div className="text-[11px] font-medium text-sky-700">Open</div>
              <div className="text-xl font-bold text-sky-800 mt-0.5">{data.summary.openTasks ?? 0}</div>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50/50 p-3">
              <div className="text-[11px] font-medium text-red-700">Overdue</div>
              <div className="text-xl font-bold text-red-800 mt-0.5">{data.summary.overdueTasks ?? 0}</div>
            </div>
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
              <div className="text-[11px] font-medium text-indigo-700">Carried Fwd</div>
              <div className="text-xl font-bold text-indigo-800 mt-0.5">{data.summary.carryForwardTasks ?? 0}</div>
            </div>
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3">
              <div className="text-[11px] font-medium text-blue-700">On-Time Rate</div>
              <div className="text-xl font-bold text-blue-800 mt-0.5">{data.summary.onTimeRate}%</div>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3">
              <div className="text-[11px] font-medium text-rose-700">Rework</div>
              <div className="text-xl font-bold text-rose-800 mt-0.5">{data.summary.reworkTasks}</div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
              <div className="text-[11px] font-medium text-amber-700">Behaviour</div>
              <div className="text-xl font-bold text-amber-800 mt-0.5">
                {data.summary.behaviourAvg !== null ? `${data.summary.behaviourAvg}/10` : "N/A"}
              </div>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {/* 1. Employee-wise Bucket Analysis */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600 flex items-center gap-1.5">
                <TrendingUp size={14} className="text-blue-600" />
                1. Bucket Effort Distribution ({data.periodLabel})
              </h3>
              {data.buckets.length > 0 ? (
                <div className="space-y-2.5">
                  {data.buckets.map((b: any) => (
                    <div key={b.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800 truncate">{b.kpiName}</span>
                        <span className="text-slate-500 shrink-0 ml-2">
                          {b.closed}/{b.total} closed · <strong>{b.effortPct}%</strong> effort
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600"
                          style={{ width: `${Math.min(100, b.effortPct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No KPI buckets configured for this role.</p>
              )}
            </div>

            {/* 2. Bucket-wise Task Requirements */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600 flex items-center gap-1.5">
                <Target size={14} className="text-amber-600" />
                2. Bucket-wise Task Requirements
              </h3>
              {data.bucketsNeedingTasks.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                    Needs tasks added in <strong>{data.bucketsNeedingTasks.length}</strong> KPI bucket{data.bucketsNeedingTasks.length === 1 ? "" : "s"}:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {data.bucketsNeedingTasks.map((b: any) => (
                      <Badge key={b.id} className="bg-amber-100 text-amber-800">
                        + {b.kpiName} ({b.total} {b.total === 1 ? "task" : "tasks"})
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                  Great coverage — tasks have been worked across all assigned KPI buckets.
                </p>
              )}
            </div>

            {/* 3. Employee-wise Behaviour Analysis */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600 flex items-center gap-1.5">
                <Award size={14} className="text-violet-600" />
                3. Behaviour Analysis {data.behaviour.reviewPeriodNote ? `(${data.behaviour.reviewPeriodNote})` : ""}
              </h3>
              {data.behaviour.hasReview ? (
                <div className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    {data.behaviour.aspects.map((a: any) => (
                      <div key={a.key} className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 border border-slate-100">
                        <span className="truncate text-slate-700">{a.icon} {a.label}</span>
                        <span className="font-bold text-slate-900 ml-1">{a.score ?? "—"}/10</span>
                      </div>
                    ))}
                  </div>
                  {data.behaviour.demonstratedWell.length > 0 && (
                    <div className="text-emerald-800 bg-emerald-50 rounded-lg p-2">
                      <strong>Demonstrated well:</strong> {data.behaviour.demonstratedWell.map((a: any) => a.label).join(", ")}
                    </div>
                  )}
                  {data.behaviour.needsFocus.length > 0 && (
                    <div className="text-amber-800 bg-amber-50 rounded-lg p-2">
                      <strong>Needs more focus:</strong> {data.behaviour.needsFocus.map((a: any) => a.label).join(", ")}
                    </div>
                  )}
                  {data.behaviour.missingBehaviours.length > 0 && (
                    <div className="text-rose-800 bg-rose-50 rounded-lg p-2">
                      <strong>Missing / not demonstrated:</strong> {data.behaviour.missingBehaviours.map((a: any) => a.label).join(", ")}
                    </div>
                  )}
                  {data.behaviour.consistentRight?.length > 0 && (
                    <div className="text-blue-800 bg-blue-50 rounded-lg p-2">
                      <strong>Consistently doing right:</strong> {data.behaviour.consistentRight.join(", ")}
                    </div>
                  )}
                  {data.behaviour.consistentWrong?.length > 0 && (
                    <div className="text-rose-800 bg-rose-50 rounded-lg p-2">
                      <strong>Consistently needs improvement:</strong> {data.behaviour.consistentWrong.join(", ")}
                    </div>
                  )}
                  {data.behaviour.notes.length > 0 && (
                    <div className="text-slate-600 italic bg-slate-50 rounded-lg p-2">
                      Note: &ldquo;{data.behaviour.notes.join(" | ")}&rdquo;
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No Behaviour Review recorded for {data.periodLabel}.</p>
              )}
            </div>

            {/* 4. Individual Performance Overview */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600 flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-emerald-600" />
                4. 360° Performance Overview
              </h3>
              <div className="space-y-2 text-xs">
                {data.overview.achievements.length > 0 && (
                  <div>
                    <span className="font-semibold text-blue-700">Achievements:</span>
                    <ul className="list-disc pl-4 text-slate-700 mt-0.5 space-y-0.5">
                      {data.overview.achievements.map((s: string, i: number) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>
                )}
                {data.overview.strengths.length > 0 && (
                  <div>
                    <span className="font-semibold text-emerald-700">Strengths:</span>
                    <ul className="list-disc pl-4 text-slate-700 mt-0.5 space-y-0.5">
                      {data.overview.strengths.map((s: string, i: number) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>
                )}
                {data.overview.weaknesses.length > 0 && (
                  <div>
                    <span className="font-semibold text-rose-700">Weaknesses / Gaps:</span>
                    <ul className="list-disc pl-4 text-slate-700 mt-0.5 space-y-0.5">
                      {data.overview.weaknesses.map((s: string, i: number) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>
                )}
                {data.overview.improvementAreas.length > 0 && (
                  <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-2.5">
                    <span className="font-semibold text-amber-800 flex items-center gap-1">
                      <AlertTriangle size={12} /> Areas Requiring Improvement:
                    </span>
                    <ul className="list-disc pl-4 text-amber-900 mt-1 space-y-0.5">
                      {data.overview.improvementAreas.map((s: string, i: number) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
