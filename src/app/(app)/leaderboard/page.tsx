import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isExecutiveOrAdmin } from "@/lib/dailyWorkSummaryService";
import { adminDb } from "@/lib/firebase/admin";
import { previousMonthStart, mondayOf } from "@/lib/date";
import { batchFetchByIds } from "@/lib/cache";
import MonthSelector from "./MonthSelector";
import WeekSelector from "./WeekSelector";
import PeriodSelector from "./PeriodSelector";
import Employee360Scoreboard from "./Employee360Scoreboard";
import LeaderboardModeToggle, { type LeaderboardMode } from "./LeaderboardModeToggle";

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

  // Week params
  let targetWeekDate: Date | undefined = undefined;
  if (sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week)) {
    const [wy, wm, wd] = sp.week.split("-").map(Number);
    targetWeekDate = new Date(wy, wm - 1, wd);
  }
  const weekStart = mondayOf(targetWeekDate);
  const weekEndDisplay = new Date(weekStart.getTime() + 6 * 86400000);
  const weekValue = `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, "0")}-${String(weekStart.getDate()).padStart(2, "0")}`;
  const weekLabel = `${weekStart.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${weekEndDisplay.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;

  // Month params
  let periodStart: Date;
  if (sp.month && /^\d{4}-\d{2}$/.test(sp.month)) {
    const [y, m] = sp.month.split("-").map(Number);
    periodStart = new Date(y, m - 1, 1);
  } else if (sp.date) {
    const d = new Date(sp.date);
    periodStart = new Date(d.getFullYear(), d.getMonth(), 1);
  } else {
    periodStart = previousMonthStart();
  }
  const monthValue = `${periodStart.getFullYear()}-${String(periodStart.getMonth() + 1).padStart(2, "0")}`;

  // Multi-month period params
  const now = new Date();
  let multiYear = now.getFullYear();
  let multiPeriodValue = "";
  let multiPeriodLabel = "";

  if (mode === "quarterly") {
    let q = Math.floor(now.getMonth() / 3) + 1;
    if (sp.period && /^\d{4}-Q[1-4]$/.test(sp.period)) {
      const [yStr, qStr] = sp.period.split("-Q");
      multiYear = parseInt(yStr, 10);
      q = parseInt(qStr, 10);
    }
    multiPeriodValue = `${multiYear}-Q${q}`;
    multiPeriodLabel = `Q${q} ${multiYear}`;
  } else if (mode === "biyearly") {
    let h = now.getMonth() < 6 ? 1 : 2;
    if (sp.period && /^\d{4}-H[12]$/.test(sp.period)) {
      const [yStr, hStr] = sp.period.split("-H");
      multiYear = parseInt(yStr, 10);
      h = parseInt(hStr, 10);
    }
    multiPeriodValue = `${multiYear}-H${h}`;
    multiPeriodLabel = `H${h} ${multiYear} (${h === 1 ? "Jan–Jun" : "Jul–Dec"})`;
  } else if (mode === "yearly") {
    if (sp.period && /^\d{4}$/.test(sp.period)) {
      multiYear = parseInt(sp.period, 10);
    }
    multiPeriodValue = `${multiYear}`;
    multiPeriodLabel = `Year ${multiYear}`;
  }

  const employeesSnap = await adminDb.collection("Employee").where("active", "==", true).get();
  const roleIds = employeesSnap.docs
    ? (employeesSnap.docs.map((d: any) => d.data().roleId).filter(Boolean) as string[])
    : [];
  const rolesMap = await batchFetchByIds("Role", roleIds, adminDb);

  const employees = (employeesSnap.docs ?? [])
    .map((doc: any) => {
      const emp = doc.data();
      const roleTitle = emp.roleId ? ((rolesMap.get(emp.roleId) as any)?.title ?? "Team Member") : "Team Member";
      return { id: doc.id, name: emp.name || "Employee", roleTitle };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Leaderboard</h1>
          <p className="text-sm text-slate-500">
            360° Employee Performance Scoreboard — bucket effort, task requirements, behaviour, and overview.
          </p>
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

      <Employee360Scoreboard
        employees={employees}
        mode={mode}
        monthValue={monthValue}
        weekValue={weekValue}
        periodValue={multiPeriodValue}
      />
    </div>
  );
}
