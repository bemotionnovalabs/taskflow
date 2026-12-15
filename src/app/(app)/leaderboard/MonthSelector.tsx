"use client";

import { useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, Calendar } from "lucide-react";

export default function MonthSelector({ monthValue }: { monthValue: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  function navigateToMonth(newMonth: string) {
    if (!newMonth) return;
    const params = new URLSearchParams(Array.from(searchParams?.entries() || []));
    params.set("month", newMonth);
    params.set("mode", "monthly");
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  }

  function shiftMonth(offset: number) {
    const parts = monthValue.split("-");
    if (parts.length === 2) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1 + offset;
      const d = new Date(y, m, 1);
      const next = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      navigateToMonth(next);
    }
  }

  return (
    <div className={`flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs transition-opacity ${isPending ? "opacity-60 pointer-events-none" : ""}`}>
      <button
        type="button"
        onClick={() => shiftMonth(-1)}
        className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 transition"
        title="Previous Month"
      >
        <ChevronLeft size={16} />
      </button>
      <div className="flex items-center gap-1.5 px-2">
        <Calendar size={14} className="text-slate-400" />
        <input
          type="month"
          value={monthValue}
          onChange={(e) => navigateToMonth(e.target.value)}
          className="text-xs font-semibold text-slate-800 bg-transparent border-none cursor-pointer focus:outline-hidden"
          title="Select month and year"
        />
      </div>
      <button
        type="button"
        onClick={() => shiftMonth(1)}
        className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 transition"
        title="Next Month"
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
