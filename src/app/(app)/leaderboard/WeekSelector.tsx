"use client";

import { useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, Calendar } from "lucide-react";

export default function WeekSelector({
  weekValue,
  weekLabel,
}: {
  weekValue: string;
  weekLabel: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  function shiftWeek(offsetWeeks: number) {
    const parts = weekValue.split("-").map(Number);
    if (parts.length === 3) {
      const d = new Date(parts[0], parts[1] - 1, parts[2] + offsetWeeks * 7);
      const next = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
      const params = new URLSearchParams(Array.from(searchParams?.entries() || []));
      params.set("week", next);
      startTransition(() => {
        router.push(`${pathname}?${params.toString()}`);
      });
    }
  }

  return (
    <div className={`flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs transition-opacity ${isPending ? "opacity-60 pointer-events-none" : ""}`}>
      <button
        type="button"
        onClick={() => shiftWeek(-1)}
        className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 transition"
        title="Previous Week"
      >
        <ChevronLeft size={15} />
      </button>
      <div className="flex items-center gap-1.5 px-2 text-xs font-semibold text-slate-700 whitespace-nowrap">
        <Calendar size={13} className="text-slate-400" />
        <span>{weekLabel}</span>
      </div>
      <button
        type="button"
        onClick={() => shiftWeek(1)}
        className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 transition"
        title="Next Week"
      >
        <ChevronRight size={15} />
      </button>
    </div>
  );
}
