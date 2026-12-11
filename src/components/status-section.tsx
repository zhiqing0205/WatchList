import { Suspense } from "react";
import { Eye, CheckCircle, Clock, Pause, Radio, CalendarClock } from "lucide-react";
import { MediaGrid, type MediaCardItem } from "@/components/media-card";
import { SortButtons } from "@/components/sort-controls";
import type { StatusValue } from "@/lib/status";

const statusIcons: Partial<Record<StatusValue, React.ReactNode>> = {
  airing: <Radio className="h-4 w-4 text-coral" />,
  upcoming: <CalendarClock className="h-4 w-4 text-focus-teal" />,
  watching: <Eye className="h-4 w-4 text-night-blue dark:text-[#98B4BE]" />,
  completed: <CheckCircle className="h-4 w-4 text-sage" />,
  planned: <Clock className="h-4 w-4 text-ochre" />,
  on_hold: <Pause className="h-4 w-4 text-muted-foreground" />,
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
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex items-baseline gap-2.5">
          <span className="inline-flex items-center translate-y-0.5">
            {statusIcons[status as StatusValue]}
          </span>
          <h2 className="font-serif text-2xl font-normal tracking-tight sm:text-[28px]">
            {label}
          </h2>
          <span className="rounded-[2px] border border-border bg-card px-1.5 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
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
