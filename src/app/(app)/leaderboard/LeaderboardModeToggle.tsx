"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/cn";

export type LeaderboardMode = "weekly" | "monthly" | "quarterly" | "biyearly" | "yearly";

const MODES: { id: LeaderboardMode; label: string }[] = [
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "quarterly", label: "Quarterly" },
  { id: "biyearly", label: "Bi-Yearly" },
  { id: "yearly", label: "Yearly" },
];

export default function LeaderboardModeToggle({ mode }: { mode: LeaderboardMode }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function setMode(nextMode: LeaderboardMode) {
    const params = new URLSearchParams(Array.from(searchParams?.entries() || []));
    params.set("mode", nextMode);
    router.push(`/leaderboard?${params.toString()}`);
  }

  return (
    <div className="flex flex-wrap items-center rounded-xl border border-slate-200 bg-slate-100 p-1">
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          onClick={() => setMode(m.id)}
          className={cn(
            "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
            mode === m.id
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          )}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}
