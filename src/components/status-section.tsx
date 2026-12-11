import { Suspense } from "react";
import { Eye, CheckCircle, Clock, Pause, Radio, CalendarClock } from "lucide-react";
import { MediaGrid, type MediaCardItem } from "@/components/media-card";
import { SortButtons } from "@/components/sort-controls";
import type { StatusValue } from "@/lib/status";

const statusIcons: Partial<Record<StatusValue, React.ReactNode>> = {
  airing: <Radio className="h-4 w-4 text-[#F27D62]" />,
  upcoming: <CalendarClock className="h-4 w-4 text-[#38BDF8]" />,
  watching: <Eye className="h-4 w-4 text-[#F2C14E]" />,
  completed: <CheckCircle className="h-4 w-4 text-[#4ADE80]" />,
  planned: <Clock className="h-4 w-4 text-[#A78BFA]" />,
  on_hold: <Pause className="h-4 w-4 text-[#9AA5B6]" />,
};

interface StatusSectionProps {
  status: string;
  label: string;
  items: MediaCardItem[];
  total: number;
  showDoubanRating?: boolean;
}

export function StatusSection({
  status,
  label,
  items,
  total,
  showDoubanRating = true,
}: StatusSectionProps) {
  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#2B3444] bg-[#141821]">
            {statusIcons[status as StatusValue]}
          </span>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F5F2E9]">
            {label}
          </h2>
          <span className="rounded-full border border-[#2B3444] bg-[#1B2230] px-2.5 py-0.5 font-mono text-xs text-[#F2C14E] tabular-nums">
            {total}
          </span>
        </div>
        <Suspense fallback={null}>
          <SortButtons statusKey={status} />
        </Suspense>
      </div>
      <MediaGrid
        items={items}
        maxRows={3}
        overflowHref={`/?status=${status}`}
        overflowTotal={total}
        showDoubanRating={showDoubanRating}
      />
    </section>
  );
}
