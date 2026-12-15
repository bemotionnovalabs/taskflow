import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, hasPermission, isManagerLike } from "@/lib/auth";
import { isExecutiveOrAdmin } from "@/lib/dailyWorkSummaryService";
import { adminDb } from "@/lib/firebase/admin";
import { fetchKpiTemplatesByRole } from "@/lib/cache";
import { BEHAVIOUR_ASPECTS, behaviourAverage } from "@/lib/behaviour";
import { mondayOf, previousMonthStart } from "@/lib/date";

function toDate(val: any): Date | null {
  if (!val) return null;
  if (val.toDate) return val.toDate();
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const canView360 =
    isExecutiveOrAdmin(user) ||
    hasPermission(user, "admin") ||
    isManagerLike(user.systemRole, user.systemRoleObj) ||
    (user.role?.title || "").toLowerCase().includes("hr");
  if (!canView360) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const employeeId = searchParams.get("employeeId");
  if (!employeeId) {
    return NextResponse.json({ error: "employeeId is required" }, { status: 400 });
  }

  const mode = searchParams.get("mode") || "weekly";
  const monthParam = searchParams.get("month");
  const weekParam = searchParams.get("week");
  const periodParam = searchParams.get("period");

  // Resolve date range
  let start: Date;
  let end: Date;
  let behavYear: number;
  let behavMonths: number[];
  let periodLabel = "";

  if (mode === "weekly") {
    let targetWeek: Date | undefined;
    if (weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam)) {
      const [y, m, d] = weekParam.split("-").map(Number);
      targetWeek = new Date(y, m - 1, d);
    }
    start = mondayOf(targetWeek);
    end = new Date(start.getTime() + 7 * 86400000 - 1);
    behavYear = start.getFullYear();
    behavMonths = [start.getMonth() + 1];
    periodLabel = `${start.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${end.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;
  } else if (mode === "quarterly" || mode === "biyearly" || mode === "yearly") {
    const now = new Date();
    let y = now.getFullYear();
    if (mode === "quarterly") {
      let q = Math.floor(now.getMonth() / 3) + 1;
      if (periodParam && /^\d{4}-Q[1-4]$/.test(periodParam)) {
        const [ys, qs] = periodParam.split("-Q");
        y = parseInt(ys, 10);
        q = parseInt(qs, 10);
      }
      const sm = (q - 1) * 3 + 1;
      start = new Date(y, sm - 1, 1, 0, 0, 0, 0);
      end = new Date(y, sm + 2, 0, 23, 59, 59, 999);
      behavYear = y;
      behavMonths = [sm, sm + 1, sm + 2];
      periodLabel = `Q${q} ${y}`;
    } else if (mode === "biyearly") {
      let h = now.getMonth() < 6 ? 1 : 2;
      if (periodParam && /^\d{4}-H[12]$/.test(periodParam)) {
        const [ys, hs] = periodParam.split("-H");
        y = parseInt(ys, 10);
        h = parseInt(hs, 10);
      }
      start = h === 1 ? new Date(y, 0, 1, 0, 0, 0, 0) : new Date(y, 6, 1, 0, 0, 0, 0);
      end = h === 1 ? new Date(y, 5, 30, 23, 59, 59, 999) : new Date(y, 11, 31, 23, 59, 59, 999);
      behavYear = y;
      behavMonths = h === 1 ? [1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12];
      periodLabel = `H${h} ${y}`;
    } else {
      if (periodParam && /^\d{4}$/.test(periodParam)) {
        y = parseInt(periodParam, 10);
      }
      start = new Date(y, 0, 1, 0, 0, 0, 0);
      end = new Date(y, 11, 31, 23, 59, 59, 999);
      behavYear = y;
      behavMonths = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
      periodLabel = `Year ${y}`;
    }
  } else {
    // monthly
    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      const [y, m] = monthParam.split("-").map(Number);
      start = new Date(y, m - 1, 1, 0, 0, 0, 0);
    } else {
      start = previousMonthStart();
    }
    end = new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59, 999);
    behavYear = start.getFullYear();
    behavMonths = [start.getMonth() + 1];
    periodLabel = start.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  }

  const empDoc = await adminDb.collection("Employee").doc(employeeId).get();
  if (!empDoc.exists) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }
  const emp = empDoc.data()!;

  const [kpiSnap, tasksSnap, behavSnap, allBehavSnap] = await Promise.all([
    emp.roleId ? fetchKpiTemplatesByRole(emp.roleId, adminDb) : Promise.resolve(null),
    adminDb.collection("Task").where("assigneeId", "==", employeeId).get(),
    adminDb
      .collection("BehaviourReview")
      .where("employeeId", "==", employeeId)
      .where("year", "==", behavYear)
      .where("month", "in", behavMonths)
      .get(),
    adminDb
      .collection("BehaviourReview")
      .where("employeeId", "==", employeeId)
      .get(),
  ]);

  // 1. Bucket Analysis
  const kpiList = (kpiSnap?.docs ?? [])
    .map((d: any) => ({ id: d.id, ...d.data() }))
    .sort((a: any, b: any) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));

  const bucketMap = new Map<
    string,
    { id: string; kpiName: string; weightage: number; total: number; closed: number; onTime: number; rework: number }
  >();
  for (const k of kpiList) {
    bucketMap.set(k.id, {
      id: k.id,
      kpiName: k.kpiName,
      weightage: k.weightage ?? 0,
      total: 0,
      closed: 0,
      onTime: 0,
      rework: 0,
    });
  }

  let totalTasks = 0;
  let closedTasks = 0;
  let openTasks = 0;
  let overdueTasks = 0;
  let onHoldTasks = 0;
  let carryForwardTasks = 0;
  let onTimeTasks = 0;
  let reworkTasks = 0;
  const nowTime = Date.now();

  for (const doc of tasksSnap.docs) {
    const t = doc.data();
    if (t.deletedAt) continue;
    const ca = toDate(t.createdAt);
    const comp = toDate(t.completedAt);
    const inRange =
      (ca && ca >= start && ca <= end) ||
      (comp && comp >= start && comp <= end);
    if (!inRange) continue;

    totalTasks++;
    if (t.status === "CLOSED") {
      closedTasks++;
      const due = toDate(t.dueAt);
      if (!due || (comp && comp <= due)) onTimeTasks++;
    } else {
      openTasks++;
      if (t.status === "ON_HOLD") onHoldTasks++;
      const due = toDate(t.dueAt);
      if (due && due.getTime() < nowTime) overdueTasks++;
    }
    if ((t.carryCount ?? 0) > 0) carryForwardTasks++;
    if ((t.reworkCount ?? 0) > 0) reworkTasks++;

    if (t.kpiTemplateId && bucketMap.has(t.kpiTemplateId)) {
      const b = bucketMap.get(t.kpiTemplateId)!;
      b.total++;
      if (t.status === "CLOSED") {
        b.closed++;
        const due = toDate(t.dueAt);
        if (!due || (comp && comp <= due)) b.onTime++;
      }
      if ((t.reworkCount ?? 0) > 0) b.rework++;
    } else {
      const otherKey = t.kpiTemplateId ? `other:${t.kpiTemplateId}` : "unassigned";
      if (!bucketMap.has(otherKey)) {
        bucketMap.set(otherKey, {
          id: otherKey,
          kpiName: t.kpiTemplateId ? "Other / Previous Role KPI" : "Unassigned (No KPI Bucket)",
          weightage: 0,
          total: 0,
          closed: 0,
          onTime: 0,
          rework: 0,
        });
      }
      const b = bucketMap.get(otherKey)!;
      b.total++;
      if (t.status === "CLOSED") {
        b.closed++;
        const due = toDate(t.dueAt);
        if (!due || (comp && comp <= due)) b.onTime++;
      }
      if ((t.reworkCount ?? 0) > 0) b.rework++;
    }
  }

  const buckets = Array.from(bucketMap.values())
    .map((b) => ({
      ...b,
      effortPct: totalTasks > 0 ? Math.round((b.total / totalTasks) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  const avgPerBucket = buckets.length > 0 ? totalTasks / buckets.length : 0;
  const lowThreshold = Math.max(2, Math.floor(avgPerBucket * 0.5));
  const bucketsNeedingTasks = buckets.filter(
    (b) => b.total === 0 || (totalTasks >= 4 && b.total < lowThreshold)
  );

  // 2. Behaviour Analysis (use exact period reviews, or fall back to latest available review)
  const allReviews = allBehavSnap.docs
    .map((d) => d.data())
    .sort((a: any, b: any) => (b.year - a.year) || (b.month - a.month));
  const exactReviews = behavSnap.docs.map((d) => d.data());
  const usingFallbackReview = exactReviews.length === 0 && allReviews.length > 0;
  const reviews = exactReviews.length > 0 ? exactReviews : allReviews.slice(0, 1);
  const reviewPeriodNote = usingFallbackReview && reviews[0]
    ? `Latest available (${new Date(reviews[0].year, reviews[0].month - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" })})`
    : periodLabel;

  // Consistent patterns across recent months (up to 6)
  const recentReviews = allReviews.slice(0, 6);
  const consistentRight: string[] = [];
  const consistentWrong: string[] = [];
  if (recentReviews.length >= 2) {
    for (const aspect of BEHAVIOUR_ASPECTS) {
      const vals = recentReviews.map((r: any) => Number(r[aspect.key] ?? 0)).filter((v) => v > 0);
      if (vals.length >= 2) {
        const avg = vals.reduce((s, v) => s + v, 0) / vals.length;
        if (avg >= 7) consistentRight.push(`${aspect.label} (${(Math.round(avg * 10) / 10)}/10 avg)`);
        else if (avg < 5) consistentWrong.push(`${aspect.label} (${(Math.round(avg * 10) / 10)}/10 avg)`);
      }
    }
  }
  const behaviourAspects = BEHAVIOUR_ASPECTS.map((aspect) => {
    const vals = reviews.map((r: any) => Number(r[aspect.key] ?? 0)).filter((v) => v > 0);
    const avg = vals.length > 0 ? Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 10) / 10 : null;
    return {
      key: aspect.key,
      label: aspect.label,
      icon: aspect.icon,
      score: avg,
    };
  });

  const behaviourAvg =
    reviews.length > 0
      ? Math.round((reviews.reduce((s, r: any) => s + behaviourAverage(r), 0) / reviews.length) * 10) / 10
      : null;

  const behaviourNotes = reviews
    .map((r: any) => (r.note ? String(r.note).trim() : ""))
    .filter(Boolean);

  const demonstratedWell = behaviourAspects.filter((a) => a.score !== null && a.score >= 7);
  const needsFocus = behaviourAspects.filter((a) => a.score !== null && a.score >= 4 && a.score < 7);
  const missingBehaviours = behaviourAspects.filter((a) => a.score !== null && a.score < 4);

  // 3. 360 Overview (Strengths, Weaknesses, Achievements, Gaps)
  const onTimeRate = closedTasks > 0 ? Math.round((onTimeTasks / closedTasks) * 100) : 0;
  const completionRate = totalTasks > 0 ? Math.round((closedTasks / totalTasks) * 100) : 0;

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const achievements: string[] = [];
  const improvementAreas: string[] = [];

  if (closedTasks > 0) achievements.push(`Completed ${closedTasks} of ${totalTasks} tasks (${completionRate}% completion)`);
  if (onTimeRate >= 80 && closedTasks > 0) strengths.push(`Strong on-time delivery (${onTimeRate}% on time)`);
  else if (closedTasks > 0 && onTimeRate < 70) weaknesses.push(`On-time delivery is ${onTimeRate}% — needs better deadline adherence`);

  if (buckets[0] && buckets[0].total > 0) {
    strengths.push(`Highest effort in "${buckets[0].kpiName}" (${buckets[0].total} tasks, ${buckets[0].effortPct}% of effort)`);
  }
  if (reworkTasks > 0) {
    weaknesses.push(`${reworkTasks} task${reworkTasks === 1 ? "" : "s"} required rework`);
    improvementAreas.push("Review quality checklists before submission to reduce rework");
  }
  if (bucketsNeedingTasks.length > 0) {
    improvementAreas.push(`Add tasks in ${bucketsNeedingTasks.length} unworked KPI bucket${bucketsNeedingTasks.length === 1 ? "" : "s"}: ${bucketsNeedingTasks.slice(0, 3).map((b) => b.kpiName).join(", ")}`);
  }
  if (demonstratedWell.length > 0) {
    strengths.push(`Strong behaviour in ${demonstratedWell.map((b) => b.label).join(", ")}`);
  }
  if (missingBehaviours.length > 0) {
    weaknesses.push(`Behavioural gaps in ${missingBehaviours.map((b) => b.label).join(", ")}`);
    improvementAreas.push(`Focus on improving ${missingBehaviours.map((b) => b.label).join(", ")}`);
  }

  return NextResponse.json({
    employee: { id: employeeId, name: emp.name },
    periodLabel,
    summary: {
      totalTasks,
      closedTasks,
      openTasks,
      overdueTasks,
      onHoldTasks,
      carryForwardTasks,
      onTimeRate,
      completionRate,
      reworkTasks,
      behaviourAvg,
    },
    buckets,
    bucketsNeedingTasks,
    behaviour: {
      hasReview: reviews.length > 0,
      reviewPeriodNote,
      avg: behaviourAvg,
      aspects: behaviourAspects,
      demonstratedWell,
      needsFocus,
      missingBehaviours,
      consistentRight,
      consistentWrong,
      notes: behaviourNotes,
    },
    overview: { strengths, weaknesses, achievements, improvementAreas },
  });
}
