import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentUser, hasPermission, isManagerLike } from "@/lib/auth";
import { isExecutiveOrAdmin } from "@/lib/dailyWorkSummaryService";
import { adminDb } from "@/lib/firebase/admin";
import { previousMonthStart, mondayOf } from "@/lib/date";
import Employee360Scoreboard from "../Employee360Scoreboard";
import LeaderboardModeToggle, { type LeaderboardMode } from "../LeaderboardModeToggle";
import WeekSelector from "../WeekSelector";
import MonthSelector from "../MonthSelector";
import PeriodSelector from "../PeriodSelector";

export default async function LeaderboardEmployee360Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mode?: string; month?: string; week?: string; period?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const canView360 =
    isExecutiveOrAdmin(user) ||
    hasPermission(user, "admin") ||
    isManagerLike(user.systemRole, user.systemRoleObj) ||
    (user.role?.title || "").toLowerCase().includes("hr");
  if (!canView360) redirect("/leaderboard");

  const { id } = await params;
  const sp = await searchParams;

  const empDoc = await adminDb.collection("Employee").doc(id).get();
  if (!empDoc.exists) notFound();
  const emp = empDoc.data()!;

  let roleTitle = "Team Member";
  if (emp.roleId) {
    const roleDoc = await adminDb.collection("Role").doc(emp.roleId).get();
    if (roleDoc.exists) roleTitle = roleDoc.data()!.title || roleTitle;
  }

  const mode: LeaderboardMode =
    sp.mode === "monthly" || sp.mode === "quarterly" || sp.mode === "biyearly" || sp.mode === "yearly"
      ? sp.mode
      : "weekly";

  const weekStart = mondayOf(
    sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week)
      ? (() => {
          const [y, m, d] = sp.week.split("-").map(Number);
          return new Date(y, m - 1, d);
        })()
      : undefined
  );
  const weekValue = `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, "0")}-${String(weekStart.getDate()).padStart(2, "0")}`;

  const monthDate =
    sp.month && /^\d{4}-\d{2}$/.test(sp.month)
      ? (() => {
          const [y, m] = sp.month.split("-").map(Number);
          return new Date(y, m - 1, 1);
        })()
      : previousMonthStart();
  const monthValue = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, "0")}`;

  const now = new Date();
  const periodValue =
    sp.period ||
    (mode === "quarterly"
      ? `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`
      : mode === "biyearly"
      ? `${now.getFullYear()}-H${now.getMonth() < 6 ? 1 : 2}`
      : `${now.getFullYear()}`);

  const weekLabel = `${weekStart.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${new Date(weekStart.getTime() + 6 * 86400000).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;
  const periodLabel =
    mode === "quarterly"
      ? periodValue.replace("-Q", " Q").split(" ").reverse().join(" ")
      : mode === "biyearly"
      ? periodValue.replace("-H", " H").split(" ").reverse().join(" ")
      : `Year ${periodValue}`;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/leaderboard?mode=${mode}`}
            className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 mb-2"
          >
            <ArrowLeft size={15} /> Back to Leaderboard
          </Link>
          <h1 className="text-2xl font-semibold">{emp.name}</h1>
          <p className="text-sm text-slate-500">{roleTitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <LeaderboardModeToggle mode={mode} />
          {mode === "weekly" ? (
            <WeekSelector weekValue={weekValue} weekLabel={weekLabel} />
          ) : mode === "monthly" ? (
            <MonthSelector monthValue={monthValue} />
          ) : (
            <PeriodSelector mode={mode} periodValue={periodValue} periodLabel={periodLabel} />
          )}
        </div>
      </div>

      <Employee360Scoreboard
        employees={[{ id, name: emp.name || "Employee", roleTitle }]}
        initialEmployeeId={id}
        mode={mode}
        monthValue={monthValue}
        weekValue={weekValue}
        periodValue={periodValue}
      />
    </div>
  );
}
