"use client";

import { useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, Calendar } from "lucide-react";

export default function PeriodSelector({
  mode,
  periodValue,
  periodLabel,
}: {
  mode: "quarterly" | "biyearly" | "yearly";
  periodValue: string;
  periodLabel: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  function shiftPeriod(offset: number) {
    let nextVal = periodValue;

    if (mode === "yearly") {
      const y = parseInt(periodValue, 10) || new Date().getFullYear();
      nextVal = String(y + offset);
    } else if (mode === "biyearly") {
      const [yStr, hStr] = periodValue.split("-H");
      let y = parseInt(yStr, 10);
      let h = parseInt(hStr, 10);
      const total = y * 2 + (h - 1) + offset;
      y = Math.floor(total / 2);
      h = (total % 2) + 1;
      nextVal = `${y}-H${h}`;
    } else if (mode === "quarterly") {
      const [yStr, qStr] = periodValue.split("-Q");
      let y = parseInt(yStr, 10);
      let q = parseInt(qStr, 10);
      const total = y * 4 + (q - 1) + offset;
      y = Math.floor(total / 4);
      q = (total % 4) + 1;
      nextVal = `${y}-Q${q}`;
    }

    const params = new URLSearchParams(Array.from(searchParams?.entries() || []));
    params.set("mode", mode);
    params.set("period", nextVal);
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  }

  return (
    <div className={`flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs transition-opacity ${isPending ? "opacity-60 pointer-events-none" : ""}`}>
      <button
        type="button"
        onClick={() => shiftPeriod(-1)}
        className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 transition"
        title="Previous Period"
      >
        <ChevronLeft size={16} />
      </button>
      <div className="flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-800 whitespace-nowrap">
        <Calendar size={14} className="text-slate-400" />
        <span>{periodLabel}</span>
      </div>
      <button
        type="button"
        onClick={() => shiftPeriod(1)}
        className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 transition"
        title="Next Period"
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
