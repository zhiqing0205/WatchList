"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Tags } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { FILTER_STATUS_OPTIONS } from "@/lib/status";
import type { Tag } from "@/db/schema";

const typeFilters = [
  { value: "", label: "全部" },
  { value: "tv", label: "剧集" },
  { value: "movie", label: "电影" },
];

export function TagMenu({ tags }: { tags: Tag[] }) {
  if (!tags.length) return null;
  return (
    <Popover>
      <PopoverTrigger className="inline-flex items-center gap-1.5 py-1 hover:text-primary">
        <Tags size={15} />标签
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-72 flex-wrap gap-2 border-white/10 bg-[#16181e] p-4 shadow-2xl">
        {tags.map(tag => <Link key={tag.id} href={`/tags/${tag.slug}`}
          className="rounded-md bg-white/5 px-3 py-1.5 text-xs text-white/80 hover:bg-primary hover:text-black">{tag.name}</Link>)}
      </PopoverContent>
    </Popover>
  );
}

export function FilterBar({ tags }: { tags: Tag[] }) {
  const params = useSearchParams();
  function buildUrl(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    if (!next.has("status") && !next.has("type") && !next.has("q")) next.set("all", "1");
    return `/?${next}`;
  }
  const groups = [
    { key: "type", filters: typeFilters },
    { key: "status", filters: FILTER_STATUS_OPTIONS },
  ];
  return (
    <div className="mb-8 flex flex-wrap items-center gap-3 border-b border-white/10 pb-5 text-sm text-white/65 md:gap-6">
      {groups.map(({key, filters}) => <div key={key} className="cinema-scroll flex max-w-full items-center gap-1 overflow-x-auto">
        {filters.map(filter => (
          <Link key={filter.value} href={buildUrl(key, filter.value)}
            className={`shrink-0 rounded-full px-3 py-1.5 transition-colors ${(params.get(key) || "") === filter.value ? "bg-white/10 font-medium text-primary" : "hover:text-white"}`}>
            {filter.label}
          </Link>
        ))}
      </div>)}
      <TagMenu tags={tags} />
    </div>
  );
}
