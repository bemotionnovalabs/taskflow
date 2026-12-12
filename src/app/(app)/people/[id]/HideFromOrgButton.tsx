"use client";

import { useState, useTransition } from "react";
import { EyeOff, Eye } from "lucide-react";
import { toggleHideFromOrg } from "@/lib/actions/admin";

export default function HideFromOrgButton({
  employeeId,
  initialHidden,
}: {
  employeeId: string;
  initialHidden: boolean;
}) {
  const [hidden, setHidden] = useState(initialHidden);
  const [isPending, startTransition] = useTransition();

  function handleToggle() {
    const next = !hidden;
    startTransition(async () => {
      const res = await toggleHideFromOrg(employeeId, next);
      if (res && "ok" in res && res.ok) {
        setHidden(next);
      }
    });
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={isPending}
      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
        hidden
          ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
      } ${isPending ? "opacity-60 pointer-events-none" : ""}`}
      title={hidden ? "Show this employee in Org Structure" : "Hide this employee from Org Structure"}
    >
      {hidden ? <Eye size={14} /> : <EyeOff size={14} />}
      <span>{hidden ? "Hidden from Org (Show)" : "Hide from Org Structure"}</span>
    </button>
  );
}
