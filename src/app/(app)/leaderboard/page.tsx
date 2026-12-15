import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isExecutiveOrAdmin } from "@/lib/dailyWorkSummaryService";
import { adminDb } from "@/lib/firebase/admin";
import { monthStartOf, previousMonthStart, mondayOf } from "@/lib/date";
import { computeWeeklyStars } from "@/lib/weeklyStar";
import { Card, SectionTitle, Badge } from "../_components/ui";
import Avatar from "../_components/Avatar";
import { ScoreBars } from "../_components/Charts";
import { batchFetchByIds, fetchAllRoles, fetchAllDepartments } from "@/lib/cache";
import { behaviourPct } from "@/lib/behaviour";
import MonthSelector from "./MonthSelector";
import WeekSelector from "./WeekSelector";
import PeriodSelector from "./PeriodSelector";
import Employee360Scoreboard from "./Employee360Scoreboard";
import LeaderboardModeToggle, { type LeaderboardMode } from "./LeaderboardModeToggle";

function fmtISO(d: Date) {
  return d.toISOString().slice(0, 10);
}
function toDate(val: any): Date | null {
  if (!val) return null;
  if (val.toDate) return val.toDate();
  return new Date(val);
}

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; month?: string; week?: string; mode?: string; period?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) return null;
  if (!isExecutiveOrAdmin(user)) redirect("/");

  const sp = await searchParams;
  const mode: LeaderboardMode =
    sp.mode === "monthly" || sp.mode === "quarterly" || sp.mode === "biyearly" || sp.mode === "yearly"
      ? sp.mode
      : "weekly";
  let targetWeekDate: Date | undefined = undefined;
  if (sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week)) {
    const [wy, wm, wd] = sp.week.split("-").map(Number);
    targetWeekDate = new Date(wy, wm - 1, wd);
  }
  const weekStart = mondayOf(targetWeekDate);
  const weekEndDisplay = new Date(weekStart.getTime() + 6 * 86400000);
  const weekValue = `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, "0")}-${String(weekStart.getDate()).padStart(2, "0")}`;
  const weekLabel = `${weekStart.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${weekEndDisplay.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;

  const weeklyStars = mode === "weekly" ? await computeWeeklyStars(targetWeekDate) : [];
  const starOfWeek = weeklyStars[0] ?? null;
  let periodStart: Date;
  if (sp.month && /^\d{4}-\d{2}$/.test(sp.month)) {
    const [y, m] = sp.month.split("-").map(Number);
    periodStart = new Date(y, m - 1, 1);
  } else if (sp.date) {
    periodStart = monthStartOf(new Date(sp.date));
  } else {
    periodStart = previousMonthStart();
  }
  const periodEnd = new Date(periodStart.getFullYear(), periodStart.getMonth() + 1, 1);
  const monthLabelStr = periodStart.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const monthValue = `${periodStart.getFullYear()}-${String(periodStart.getMonth() + 1).padStart(2, "0")}`;
  const py = periodStart.getFullYear();
  const pm = periodStart.getMonth() + 1;

  // Determine multi-month period for quarterly, biyearly, and yearly modes
  const now = new Date();
  let multiYear = now.getFullYear();
  let multiMonths: number[] = [pm];
  let multiPeriodValue = "";
  let multiPeriodLabel = "";

  if (mode === "quarterly") {
    let q = Math.floor(now.getMonth() / 3) + 1;
    if (sp.period && /^\d{4}-Q[1-4]$/.test(sp.period)) {
      const [yStr, qStr] = sp.period.split("-Q");
      multiYear = parseInt(yStr, 10);
      q = parseInt(qStr, 10);
    }
    const startM = (q - 1) * 3 + 1;
    multiMonths = [startM, startM + 1, startM + 2];
    multiPeriodValue = `${multiYear}-Q${q}`;
    multiPeriodLabel = `Q${q} ${multiYear}`;
  } else if (mode === "biyearly") {
    let h = now.getMonth() < 6 ? 1 : 2;
    if (sp.period && /^\d{4}-H[12]$/.test(sp.period)) {
      const [yStr, hStr] = sp.period.split("-H");
      multiYear = parseInt(yStr, 10);
      h = parseInt(hStr, 10);
    }
    multiMonths = h === 1 ? [1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12];
    multiPeriodValue = `${multiYear}-H${h}`;
    multiPeriodLabel = `H${h} ${multiYear} (${h === 1 ? "Jan–Jun" : "Jul–Dec"})`;
  } else if (mode === "yearly") {
    if (sp.period && /^\d{4}$/.test(sp.period)) {
      multiYear = parseInt(sp.period, 10);
    }
    multiMonths = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    multiPeriodValue = `${multiYear}`;
    multiPeriodLabel = `Year ${multiYear}`;
  }

  const [lastMonthAllSnap, employeesSnap, multiMonthSnap, monthBehaviourSnap, multiBehaviourSnap] = await Promise.all([
    adminDb.collection("MonthlyScorecard")
      .where("year", "==", py)
      .where("month", "==", pm)
      .get(),
    adminDb.collection("Employee").where("active", "==", true).get(),
    mode === "quarterly" || mode === "biyearly" || mode === "yearly"
      ? adminDb.collection("MonthlyScorecard")
          .where("year", "==", multiYear)
          .where("month", "in", multiMonths)
          .get()
      : Promise.resolve(null),
    mode === "monthly"
      ? adminDb.collection("BehaviourReview")
          .where("year", "==", py)
          .where("month", "==", pm)
          .get()
      : Promise.resolve(null),
    mode === "quarterly" || mode === "biyearly" || mode === "yearly"
      ? adminDb.collection("BehaviourReview")
          .where("year", "==", multiYear)
          .where("month", "in", multiMonths)
          .get()
      : Promise.resolve(null),
  ]);

  let lastMonthTop: any = null;
  if (!lastMonthAllSnap.empty) {
    const sorted = lastMonthAllSnap.docs
      .filter((d) => (d.data().total ?? 0) > 0)
      .sort((a, b) => b.data().total - a.data().total);
    if (sorted.length > 0) {
      const card = sorted[0].data();
      const empDoc = employeesSnap.docs?.find(d => d.id === card.employeeId);
      if (empDoc) {
        const emp = empDoc.data()!;
        let roleData: any = null;
        if (emp.roleId) {
          const roleDoc = await adminDb.collection("Role").doc(emp.roleId).get();
          if (roleDoc.exists) roleData = { title: roleDoc.data()!.title };
        }
        lastMonthTop = { ...card, employee: { ...emp, id: empDoc.id, role: roleData } };
      }
    }
  }

  const empIds = employeesSnap.docs ? employeesSnap.docs.map((d: any) => d.id) : [];
  const roleIds = employeesSnap.docs ? employeesSnap.docs.map((d: any) => d.data().roleId).filter(Boolean) as string[] : [];

  // Batch fetch roles and departments using cached data
  const [rolesMap, departmentsMap] = await Promise.all([
    batchFetchByIds('Role', roleIds, adminDb),
    fetchAllDepartments(adminDb),
  ]);

  // Build department name map from roles
  const deptNameByRoleId = new Map<string, string>();
  rolesMap.forEach((role: any) => {
    if (role.departmentId) {
      const dept = departmentsMap.docs?.find((d: any) => d.id === role.departmentId);
      if (dept) deptNameByRoleId.set(role.id, dept.data().name);
    }
  });

  // Resolve roles and departments for each employee using batched data
  const employees = employeesSnap.docs ? employeesSnap.docs.map((doc: any) => {
    const emp = doc.data();
    const deptName = emp.roleId ? (deptNameByRoleId.get(emp.roleId) ?? "Other") : "Other";
    const roleTitle = emp.roleId ? ((rolesMap.get(emp.roleId) as any)?.title ?? "Team Member") : "Team Member";
    return { id: doc.id, ...emp, deptName, roleTitle };
  }) : [];

  const empById = new Map<string, any>(employees.map((e: any) => [e.id, e]));

  // Build deduplicated monthly individual rankings for the selected month
  const monthlyScoreByEmp = new Map<string, number>();
  lastMonthAllSnap.docs?.forEach((d: any) => {
    const data = d.data();
    const total = data.total ?? 0;
    if (total > 0 && data.employeeId && empById.has(data.employeeId)) {
      const prev = monthlyScoreByEmp.get(data.employeeId) ?? 0;
      if (total > prev) monthlyScoreByEmp.set(data.employeeId, total);
    }
  });

  // Map Behaviour Review scores (out of 10) for display only — not included in ranking calculation
  const monthBehaviourByEmp = new Map<string, number>();
  monthBehaviourSnap?.docs?.forEach((d: any) => {
    const data = d.data();
    if (data.employeeId) {
      const val = Math.round((behaviourPct(data) / 10) * 10) / 10;
      monthBehaviourByEmp.set(data.employeeId, val);
    }
  });

  const monthlyRankings = Array.from(monthlyScoreByEmp.entries())
    .map(([empId, total]) => {
      const emp = empById.get(empId)!;
      return {
        id: empId,
        name: emp.name,
        roleTitle: emp.roleTitle,
        avatarUrl: emp.avatarUrl ?? null,
        score: Math.round(total),
        behaviour: monthBehaviourByEmp.get(empId) ?? null,
      };
    })
    .sort((a, b) => b.score - a.score);

  // Build deduplicated multi-month rankings (average across scored months in period)
  const multiMonthByEmpMonth = new Map<string, number>();
  multiMonthSnap?.docs?.forEach((d: any) => {
    const data = d.data();
    const total = data.total ?? 0;
    if (total > 0 && data.employeeId && empById.has(data.employeeId)) {
      const key = `${data.employeeId}|${data.month}`;
      const prev = multiMonthByEmpMonth.get(key) ?? 0;
      if (total > prev) multiMonthByEmpMonth.set(key, total);
    }
  });

  const multiMonthAgg = new Map<string, { sum: number; count: number }>();
  multiMonthByEmpMonth.forEach((total, key) => {
    const empId = key.split("|")[0];
    const agg = multiMonthAgg.get(empId) ?? { sum: 0, count: 0 };
    agg.sum += total;
    agg.count += 1;
    multiMonthAgg.set(empId, agg);
  });

  const multiBehaviourAgg = new Map<string, { sum: number; count: number }>();
  multiBehaviourSnap?.docs?.forEach((d: any) => {
    const data = d.data();
    if (data.employeeId) {
      const val = behaviourPct(data) / 10;
      const agg = multiBehaviourAgg.get(data.employeeId) ?? { sum: 0, count: 0 };
      agg.sum += val;
      agg.count += 1;
      multiBehaviourAgg.set(data.employeeId, agg);
    }
  });

  const multiPeriodRankings = Array.from(multiMonthAgg.entries())
    .map(([empId, agg]) => {
      const emp = empById.get(empId)!;
      const bAgg = multiBehaviourAgg.get(empId);
      return {
        id: empId,
        name: emp.name,
        roleTitle: emp.roleTitle,
        avatarUrl: emp.avatarUrl ?? null,
        score: Math.round(agg.sum / agg.count),
        monthsScored: agg.count,
        behaviour: bAgg ? Math.round((bAgg.sum / bAgg.count) * 10) / 10 : null,
      };
    })
    .sort((a, b) => b.score - a.score);

  // Batch scorecards and tasks for period (max 30 per Firestore "in" query)
  const chunkSize = 30;
  const chunks: string[][] = [];
  for (let i = 0; i < empIds.length; i += chunkSize) chunks.push(empIds.slice(i, i + chunkSize));

  const scorecardsAll: any[] = [];
  const tasksAll: any[] = [];
  const closedTasksAll: any[] = [];

  if (chunks.length > 0) {
    await Promise.all(
      chunks.map(async (chunk) => {
        const [sc, ta, ca] = await Promise.all([
          adminDb.collection("MonthlyScorecard").where("employeeId", "in", chunk).where("year", "==", py).where("month", "==", pm).get(),
          adminDb.collection("Task")
            .where("assigneeId", "in", chunk)
            .where("createdAt", ">=", periodStart)
            .where("createdAt", "<", periodEnd)
            .get(),
          adminDb.collection("Task")
            .where("assigneeId", "in", chunk)
            .where("status", "==", "CLOSED")
            .where("completedAt", ">=", periodStart)
            .where("completedAt", "<", periodEnd)
            .get(),
        ]);
        sc.docs?.forEach((d: any) => scorecardsAll.push({ ...d.data(), id: d.id }));
        ta.docs?.forEach((d: any) => {
          if (!d.data().deletedAt) tasksAll.push({ ...d.data(), id: d.id });
        });
        ca.docs?.forEach((d: any) => {
          if (!d.data().deletedAt) closedTasksAll.push({ ...d.data(), id: d.id });
        });
      })
    );
  }

  const scoreMap = new Map(scorecardsAll.map((s: any) => [s.employeeId, s.total as number]));

  const daysElapsed = Math.max(1, Math.min(
    Math.ceil((Math.min(Date.now(), periodEnd.getTime()) - periodStart.getTime()) / 86400000), 31
  ));

  type DeptAgg = { name: string; people: number; scoreSum: number; scoreCount: number; total: number; closed: number; activeDays: Set<string> };
  const byDept = new Map<string, DeptAgg>();
  const deptOf = new Map<string, string>();

  for (const e of employees) {
    deptOf.set(e.id, e.deptName);
    if (!byDept.has(e.deptName)) {
      byDept.set(e.deptName, { name: e.deptName, people: 0, scoreSum: 0, scoreCount: 0, total: 0, closed: 0, activeDays: new Set() });
    }
    byDept.get(e.deptName)!.people++;
    const effective = scoreMap.get(e.id);
    if (effective != null) {
      byDept.get(e.deptName)!.scoreSum += effective;
      byDept.get(e.deptName)!.scoreCount++;
    }
  }
  for (const t of tasksAll) {
    const agg = byDept.get(deptOf.get(t.assigneeId)!);
    if (agg) agg.total++;
  }
  for (const t of closedTasksAll) {
    const agg = byDept.get(deptOf.get(t.assigneeId)!);
    if (agg) {
      agg.closed++;
      const completedAt = toDate(t.completedAt);
      if (completedAt) agg.activeDays.add(`${t.assigneeId}|${fmtISO(completedAt)}`);
    }
  }

  const rows = [...byDept.values()]
    .map((d) => {
      const avgScore = d.scoreCount ? d.scoreSum / d.scoreCount : 0;
      const completionRate = d.total ? (d.closed / d.total) * 100 : 0;
      const possibleActiveDays = d.people * daysElapsed;
      const consistency = possibleActiveDays ? Math.min(100, (d.activeDays.size / possibleActiveDays) * 100) : 0;
      const productivityIndex = avgScore * 0.5 + completionRate * 0.25 + consistency * 0.25;
      return { ...d, avgScore, completionRate, consistency, productivityIndex };
    })
    .filter((d) => d.people > 0)
    .sort((a, b) => b.productivityIndex - a.productivityIndex);

  const barData = rows.map((r) => ({ name: r.name, score: Math.round(r.productivityIndex) }));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Leaderboard</h1>
          <p className="text-sm text-slate-500">Company-wide — everyone can see who&apos;s leading, by department and individually.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <LeaderboardModeToggle mode={mode} />
          {mode === "weekly" ? (
            <WeekSelector weekValue={weekValue} weekLabel={weekLabel} />
          ) : mode === "monthly" ? (
            <MonthSelector monthValue={monthValue} />
          ) : (
            <PeriodSelector mode={mode} periodValue={multiPeriodValue} periodLabel={multiPeriodLabel} />
          )}
        </div>
      </div>

      {mode === "weekly" ? (
        <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-white">
          <div className="text-xs font-semibold uppercase tracking-wide text-amber-600">⭐ Star of the Week</div>
          {starOfWeek ? (
            <Link
              href={`/people/${starOfWeek.id}`}
              className="mt-3 flex items-center gap-4 rounded-xl p-2 -m-2 transition hover:bg-amber-100/60 group"
            >
              <Avatar name={starOfWeek.name} url={starOfWeek.avatarUrl} size={64} ring />
              <div className="min-w-0">
                <div className="truncate text-lg font-bold text-slate-900 group-hover:text-amber-800 transition">
                  {starOfWeek.name}
                </div>
                <div className="truncate text-sm text-slate-500">{starOfWeek.roleTitle}</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <Badge className="bg-amber-100 text-amber-700">{starOfWeek.closed} closed</Badge>
                  <Badge className="bg-emerald-100 text-emerald-700">{starOfWeek.onTimeRate}% on time</Badge>
                  <Badge className="bg-blue-100 text-blue-700">index {starOfWeek.index}</Badge>
                </div>
              </div>
            </Link>
          ) : (
            <p className="mt-3 text-sm text-slate-400">No one has closed a task this week yet.</p>
          )}
          <p className="mt-3 text-[11px] text-slate-500">
            Calculated automatically — on-time completion (50%), weekly volume (30%), KPI-bucket coverage (20%). Resets every Monday.
          </p>
        </Card>
      ) : mode === "monthly" ? (
        <Card className="border-violet-200 bg-gradient-to-br from-violet-50 to-white">
          <div className="text-xs font-semibold uppercase tracking-wide text-violet-600">
            🏆 Employee of the Month — {monthLabelStr}
          </div>
          {lastMonthTop ? (
            <Link
              href={`/people/${lastMonthTop.employee.id}`}
              className="mt-3 flex items-center gap-4 rounded-xl p-2 -m-2 transition hover:bg-violet-100/60 group"
            >
              <Avatar name={lastMonthTop.employee.name} url={lastMonthTop.employee.avatarUrl} size={64} ring />
              <div className="min-w-0">
                <div className="truncate text-lg font-bold text-slate-900 group-hover:text-violet-800 transition">
                  {lastMonthTop.employee.name}
                </div>
                <div className="truncate text-sm text-slate-500">{lastMonthTop.employee.role?.title}</div>
                <div className="mt-1">
                  <Badge className="bg-violet-100 text-violet-700">Final score {Math.round(lastMonthTop.total)}</Badge>
                </div>
              </div>
            </Link>
          ) : (
            <p className="mt-3 text-sm text-slate-400">No finalized scores for last month yet.</p>
          )}
          <p className="mt-3 text-[11px] text-slate-500">
            The final monthly total — system auto-score plus the manager&apos;s review in the Scoring Panel.
          </p>
        </Card>
      ) : (
        <Card className="border-emerald-200 bg-gradient-to-br from-emerald-50 to-white">
          <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
            🏆 Top Performer — {multiPeriodLabel}
          </div>
          {multiPeriodRankings[0] ? (
            <Link
              href={`/people/${multiPeriodRankings[0].id}`}
              className="mt-3 flex items-center gap-4 rounded-xl p-2 -m-2 transition hover:bg-emerald-100/60 group"
            >
              <Avatar name={multiPeriodRankings[0].name} url={multiPeriodRankings[0].avatarUrl} size={64} ring />
              <div className="min-w-0">
                <div className="truncate text-lg font-bold text-slate-900 group-hover:text-emerald-800 transition">
                  {multiPeriodRankings[0].name}
                </div>
                <div className="truncate text-sm text-slate-500">{multiPeriodRankings[0].roleTitle}</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <Badge className="bg-emerald-100 text-emerald-800">Avg score {multiPeriodRankings[0].score} / 100</Badge>
                  <Badge className="bg-slate-100 text-slate-700">{multiPeriodRankings[0].monthsScored} month{multiPeriodRankings[0].monthsScored === 1 ? "" : "s"} scored</Badge>
                </div>
              </div>
            </Link>
          ) : (
            <p className="mt-3 text-sm text-slate-400">No finalized scores for {multiPeriodLabel} yet.</p>
          )}
          <p className="mt-3 text-[11px] text-slate-500">
            Average of finalized monthly scores across {multiPeriodLabel}.
          </p>
        </Card>
      )}

      {mode === "weekly" && weeklyStars.length > 1 && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionTitle>Week ranking · {weekLabel}</SectionTitle>
            <WeekSelector weekValue={weekValue} weekLabel={weekLabel} />
          </div>
          <ol className="space-y-1.5">
            {weeklyStars.slice(0, 10).map((r, i) => (
              <li key={r.id}>
                <Link
                  href={`/people/${r.id}`}
                  className="flex items-center gap-3 rounded-lg p-1.5 -mx-1.5 transition hover:bg-slate-50 group"
                >
                  <span className={"w-5 text-right text-xs font-bold " + (i === 0 ? "text-amber-600" : "text-slate-400")}>{i + 1}</span>
                  <Avatar name={r.name} url={r.avatarUrl} size={28} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-900 group-hover:text-blue-600 transition">{r.name}</div>
                    <div className="truncate text-xs text-slate-500">{r.roleTitle}</div>
                  </div>
                  <Badge className="bg-slate-100 text-slate-700">{r.closed} closed · {r.onTimeRate}% on time</Badge>
                  <Badge className="bg-blue-50 text-blue-700">{r.index}</Badge>
                </Link>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {mode === "monthly" && monthlyRankings.length > 0 && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionTitle>Monthly ranking · {monthLabelStr}</SectionTitle>
          </div>
          <ol className="mt-3 space-y-1.5">
            {monthlyRankings.slice(0, 10).map((r, i) => (
              <li key={r.id}>
                <Link
                  href={`/people/${r.id}`}
                  className="flex items-center gap-3 rounded-lg p-1.5 -mx-1.5 transition hover:bg-slate-50 group"
                >
                  <span className={"w-5 text-right text-xs font-bold " + (i === 0 ? "text-violet-600" : "text-slate-400")}>{i + 1}</span>
                  <Avatar name={r.name} url={r.avatarUrl} size={28} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-900 group-hover:text-violet-600 transition">{r.name}</div>
                    <div className="truncate text-xs text-slate-500">{r.roleTitle}</div>
                  </div>
                  {r.behaviour !== null && (
                    <Badge className="bg-amber-50 text-amber-700">Behaviour {r.behaviour}/10</Badge>
                  )}
                  <Badge className="bg-violet-50 text-violet-700">{r.score} / 100</Badge>
                </Link>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {(mode === "quarterly" || mode === "biyearly" || mode === "yearly") && multiPeriodRankings.length > 0 && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionTitle>
              {mode === "quarterly" ? "Quarterly" : mode === "biyearly" ? "Bi-Yearly" : "Yearly"} ranking · {multiPeriodLabel}
            </SectionTitle>
          </div>
          <ol className="mt-3 space-y-1.5">
            {multiPeriodRankings.slice(0, 10).map((r, i) => (
              <li key={r.id}>
                <Link
                  href={`/people/${r.id}`}
                  className="flex items-center gap-3 rounded-lg p-1.5 -mx-1.5 transition hover:bg-slate-50 group"
                >
                  <span className={"w-5 text-right text-xs font-bold " + (i === 0 ? "text-emerald-600" : "text-slate-400")}>{i + 1}</span>
                  <Avatar name={r.name} url={r.avatarUrl} size={28} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-900 group-hover:text-emerald-600 transition">{r.name}</div>
                    <div className="truncate text-xs text-slate-500">{r.roleTitle}</div>
                  </div>
                  <Badge className="bg-slate-100 text-slate-700">{r.monthsScored} mo</Badge>
                  {r.behaviour !== null && (
                    <Badge className="bg-amber-50 text-amber-700">Behaviour {r.behaviour}/10</Badge>
                  )}
                  <Badge className="bg-emerald-50 text-emerald-700">{r.score} / 100</Badge>
                </Link>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <Employee360Scoreboard
        employees={employees
          .slice()
          .sort((a: any, b: any) => a.name.localeCompare(b.name))
          .map((e: any) => ({ id: e.id, name: e.name, roleTitle: e.roleTitle }))}
        mode={mode}
        monthValue={monthValue}
        weekValue={weekValue}
        periodValue={multiPeriodValue}
      />

      <Card>
        <form className="flex flex-wrap items-end gap-3" method="GET">
          <label className="text-xs font-medium text-slate-600">
            Month
            <input name="date" type="month" defaultValue={monthValue} className="mt-1 block rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
          </label>
          <button className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700">Go</button>
          <span className="text-sm text-slate-500">Showing: <strong>{monthLabelStr}</strong></span>
        </form>
      </Card>

      <Card>
        <SectionTitle>Productivity Index (ranked)</SectionTitle>
        {barData.length ? <ScoreBars data={barData} /> : <p className="text-sm text-slate-400">No data yet.</p>}
        <p className="mt-3 text-xs text-slate-500">
          Index = 50% score (manager score if entered, else auto) + 25% task completion rate + 25% consistency (days with completed work ÷ working days in the period).
        </p>
      </Card>

      <Card>
        <SectionTitle>Department breakdown</SectionTitle>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                <th className="pb-2 font-medium">Rank</th>
                <th className="pb-2 font-medium">Department</th>
                <th className="pb-2 font-medium text-right">People</th>
                <th className="pb-2 font-medium text-right">Avg score</th>
                <th className="pb-2 font-medium text-right">Completion</th>
                <th className="pb-2 font-medium text-right">Consistency</th>
                <th className="pb-2 font-medium text-right">Index</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={r.name}>
                  <td className="py-2"><Badge className={i === 0 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-500"}>#{i + 1}</Badge></td>
                  <td className="py-2 font-medium">{r.name}</td>
                  <td className="py-2 text-right text-slate-600">{r.people}</td>
                  <td className="py-2 text-right text-slate-600">{r.avgScore.toFixed(0)}</td>
                  <td className="py-2 text-right text-slate-600">{r.completionRate.toFixed(0)}%</td>
                  <td className="py-2 text-right text-slate-600">{r.consistency.toFixed(0)}%</td>
                  <td className="py-2 text-right font-semibold text-blue-700">{r.productivityIndex.toFixed(0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="border-amber-100 bg-amber-50/40">
        <p className="text-sm text-amber-800">
          <strong>On ROI (₹ return per employee):</strong> we don&apos;t yet have salary/cost data in the system, so this shows a <em>Productivity Index</em> (0–100) instead of a rupee figure — it would be dishonest to invent a cost number.
        </p>
      </Card>
    </div>
  );
}
