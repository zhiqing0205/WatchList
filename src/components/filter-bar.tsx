"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { FILTER_STATUS_OPTIONS } from "@/lib/status";
import type { Tag } from "@/db/schema";

const typeFilters = [
  { value: "", label: "全部" },
  { value: "tv", label: "剧集" },
  { value: "movie", label: "电影" },
];

export function FilterBar({ tags, hideStatus }: { tags: Tag[]; hideStatus?: boolean }) {
  const searchParams = useSearchParams();
  const currentStatus = searchParams.get("status") || "";
  const currentType = searchParams.get("type") || "";

  function buildUrl(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    params.delete("page");
    const qs = params.toString();
    return qs ? `/?${qs}` : "/";
  }

  return (
    <div className="rounded-[14px] border border-[#2B3444] bg-[#141821] p-4">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 font-mono text-[11px] uppercase tracking-wider text-[#9AA5B6]">
            类型
          </span>
          {typeFilters.map((filter) => {
            const active = currentType === filter.value;
            return (
              <Link
                key={filter.value}
                href={buildUrl("type", filter.value)}
                className={cn(
                  "inline-flex items-center rounded-full border px-3.5 py-1 text-xs font-medium transition-colors",
                  active
                    ? "border-[#F2C14E] bg-[#F2C14E] font-semibold text-[#0B0D12]"
                    : "border-[#2B3444] bg-[#1B2230] text-[#9AA5B6] hover:border-[#F2C14E]/40 hover:text-[#F5F2E9]"
                )}
              >
                {filter.label}
              </Link>
            );
          })}
        </div>

        {!hideStatus && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#2B3444]/70 pt-3">
            <span className="mr-1 font-mono text-[11px] uppercase tracking-wider text-[#9AA5B6]">
              状态
            </span>
            {FILTER_STATUS_OPTIONS.map((filter) => {
              const active = currentStatus === filter.value;
              return (
                <Link
                  key={filter.value}
                  href={buildUrl("status", filter.value)}
                  className={cn(
                    "inline-flex items-center rounded-full border px-3.5 py-1 text-xs font-medium transition-colors",
                    active
                      ? "border-[#F2C14E] bg-[#F2C14E] font-semibold text-[#0B0D12]"
                      : "border-[#2B3444] bg-[#1B2230] text-[#9AA5B6] hover:border-[#F2C14E]/40 hover:text-[#F5F2E9]"
                  )}
                >
                  {filter.label}
                </Link>
              );
            })}
          </div>
        )}

        {tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[#2B3444]/70 pt-3">
            <span className="mr-1 font-mono text-[11px] uppercase tracking-wider text-[#9AA5B6]">
              标签
            </span>
            {tags.map((tag) => (
              <Link
                key={tag.id}
                href={`/tags/${tag.slug}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#2B3444] bg-[#1B2230]/80 px-2.5 py-0.5 text-xs text-[#9AA5B6] transition-colors hover:border-[#F27D62]/60 hover:bg-[#1B2230] hover:text-[#F5F2E9]"
              >
                {tag.color && (
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: tag.color }}
                  />
                )}
                <span>{tag.name}</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
