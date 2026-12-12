"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/cn";

export default function LeaderboardModeToggle({ mode }: { mode: "weekly" | "monthly" }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function setMode(nextMode: "weekly" | "monthly") {
    const params = new URLSearchParams(Array.from(searchParams?.entries() || []));
    params.set("mode", nextMode);
    router.push(`/leaderboard?${params.toString()}`);
  }

  return (
    <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1">
      <button
        type="button"
        onClick={() => setMode("weekly")}
        className={cn(
          "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
          mode === "weekly"
            ? "bg-white text-slate-900 shadow-xs"
            : "text-slate-600 hover:text-slate-900"
        )}
      >
        Weekly
      </button>
      <button
        type="button"
        onClick={() => setMode("monthly")}
        className={cn(
          "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
          mode === "monthly"
            ? "bg-white text-slate-900 shadow-xs"
            : "text-slate-600 hover:text-slate-900"
        )}
      >
        Monthly
      </button>
    </div>
  );
}
