"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronDown } from "lucide-react";

const sorts = [
  ["date", "播出时间"],
  ["rating", "评分"],
  ["episodes", "集数"],
  ["updated", "更新时间"],
];

export function SortButtons({ statusKey }: { statusKey?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const sortParam = statusKey ? `sort_${statusKey}` : "sort";
  const dirParam = statusKey ? `dir_${statusKey}` : "dir";
  const sort = params.get(sortParam) || "date";
  const ascending = params.get(dirParam) === "asc";
  const Icon = ascending ? ArrowUpNarrowWide : ArrowDownWideNarrow;

  function change(field: string, asc: boolean) {
    const next = new URLSearchParams(params);
    next.set(sortParam, field);
    next.set(dirParam, asc ? "asc" : "desc");
    next.delete("page");
    router.replace(`${pathname}?${next}`, { scroll: false });
  }

  return (
    <div className="flex items-center gap-1.5 text-xs text-white/65 sm:text-sm">
      <button className="py-1 hover:text-primary" title={ascending ? "切换到降序" : "切换到升序"}
        aria-label={ascending ? "切换到降序" : "切换到升序"} onClick={() => change(sort, !ascending)}><Icon size={16} /></button>
      <label className="relative inline-flex items-center gap-1 hover:text-white">
        <span>{sorts.find(([field]) => field === sort)?.[1] ?? "播出时间"}</span><ChevronDown size={13} />
        <select aria-label="排序方式" className="absolute inset-0 w-full opacity-0" value={sort}
          onChange={event => change(event.target.value, false)}>
          {sorts.filter(([field]) => field !== "episodes" || (statusKey !== "movie" && params.get("type") !== "movie")).map(([field, label]) => (
            <option key={field} value={field}>{label}</option>
          ))}
        </select>
      </label>
    </div>
  );
}
