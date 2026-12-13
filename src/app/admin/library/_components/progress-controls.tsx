"use client";

import { useState, useTransition } from "react";
import { Check, CheckCircle, ChevronDown, Eye, Loader2, Plus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { STATUS_DROPDOWN_CONFIG, type StatusValue } from "@/lib/status";
import { computeTvWatchedInfo, readSeasons, type TvProgressInput } from "@/lib/progress";
import type { MediaChanges } from "@/lib/change-media";
import { saveMedia } from "@/app/admin/_actions/media";

function useProgress(id: number) {
  const [busy, start] = useTransition();
  function save(changes: MediaChanges) {
    start(async () => {
      try {
        const result = await saveMedia(id, changes);
        if (result.error) toast.error(result.error);
      } catch { toast.error("更新失败，请重试"); }
    });
  }
  return { busy, save };
}

export function StatusControl({ mediaItemId, status }: { mediaItemId: number; status: StatusValue }) {
  const { busy, save } = useProgress(mediaItemId);
  const current = STATUS_DROPDOWN_CONFIG.find(option => option.value === status) ?? STATUS_DROPDOWN_CONFIG[0];
  return (
    <label className={`relative inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium focus-within:ring-1 focus-within:ring-primary ${current.bg}`}>
      {busy ? <Loader2 className="size-3 animate-spin" /> : <span className={`size-1.5 rounded-full ${current.dot}`} />}
      {current.label}<ChevronDown className="size-3" />
      <select aria-label="更改观看状态" disabled={busy} value={status}
        className="absolute inset-0 size-full opacity-0"
        onChange={event => save({ status: event.target.value as StatusValue })}>
        {STATUS_DROPDOWN_CONFIG.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

export function MovieProgressControl({ mediaItemId, watched }: { mediaItemId: number; watched: boolean }) {
  const { busy, save } = useProgress(mediaItemId);
  const Icon = busy ? Loader2 : watched ? Check : Eye;
  return (
    <button type="button" disabled={busy} onClick={() => save({ watched: !watched })}
      className="flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
      <Icon className={`size-3.5 ${busy ? "animate-spin" : ""}`} />
      {watched ? "已看完" : "标记看完"}
    </button>
  );
}

export function TvProgressControl({ mediaItemId, progress, status }: {
  mediaItemId: number;
  progress: TvProgressInput;
  status: StatusValue;
}) {
  const { busy, save } = useProgress(mediaItemId);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<number | null>(null);
  const seasons = readSeasons(progress.seasonDetails);
  const season = progress.currentSeason || 1;
  const episode = progress.currentEpisode || 0;
  const { watchedEps, totalEps, isFullyWatched, progressPercent, currentSeasonTotalEpisodes } = computeTvWatchedInfo(progress);
  const active = view ?? season;
  const count = seasons.find(s => s.season_number === active)?.episode_count ?? 0;
  const done = isFullyWatched && status === "completed";
  function update(currentSeason: number, currentEpisode: number, status?: StatusValue) {
    setOpen(false);
    save({ tv: { currentSeason, currentEpisode }, ...(status ? { status } : {}) });
  }
  function advance() {
    if (done) return update(1, 1, "watching");
    if (isFullyWatched) return save({ status: "completed" });
    if (currentSeasonTotalEpisodes && episode >= currentSeasonTotalEpisodes) {
      const next = seasons.find(s => s.season_number > season && s.episode_count > 0);
      if (next) return update(next.season_number, 1);
      return toast.info("暂无下一集");
    }
    update(season, episode + 1);
  }
  return (
    <div className="flex items-center gap-1.5 tabular-nums">
      <Popover open={open} onOpenChange={next => { setOpen(next); setView(null); }}>
        <PopoverTrigger disabled={busy} aria-label="选择观看进度"
          className="relative flex h-8 items-center gap-1 overflow-hidden rounded-md bg-secondary px-2 text-xs text-foreground hover:bg-accent">
          {busy ? <Loader2 className="size-3 animate-spin" /> : done ? <Check className="size-3 text-primary" /> : null}
          {done ? `已看 ${totalEps} 集` : `${seasons.length > 1 ? "S" + season + " · " : ""}${episode}${currentSeasonTotalEpisodes ? "/" + currentSeasonTotalEpisodes : ""} 集`}
          <ChevronDown className="size-3 text-muted-foreground" />
          <span className="absolute inset-x-0 bottom-0 h-[2px] bg-primary" style={{ width: progressPercent + "%" }} />
        </PopoverTrigger>
        <PopoverContent align="center" collisionPadding={12} className="admin-theme max-h-[min(420px,60dvh)] w-[min(340px,92vw)] overflow-y-auto bg-card p-4">
          {seasons.length > 1 && <div className="mb-3 flex flex-wrap gap-1">
            {seasons.map(s => <button key={s.season_number} onClick={() => setView(s.season_number)}
              className={`rounded px-2 py-1 text-xs ${active === s.season_number ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
              第 {s.season_number} 季
            </button>)}
          </div>}
          <div className="grid grid-cols-8 gap-1">
            {Array.from({ length: count }, (_, index) => index + 1).map(ep => (
              <button key={ep} disabled={busy} onClick={() => update(active, ep)}
                className={`h-8 rounded-md text-xs hover:ring-1 hover:ring-primary ${active < season || (active === season && ep <= episode) ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}>
                {ep}
              </button>
            ))}
          </div>
          <div className="my-3 text-xs text-muted-foreground">已看 {watchedEps} / {totalEps} 集 · {progressPercent}%</div>
          <div className="flex items-center justify-between border-t pt-3 text-xs">
            <button onClick={() => { setOpen(false); save({ status: "completed" }); }} className="inline-flex items-center gap-1 text-primary">
              <CheckCircle size={13} />标记全部看完
            </button>
            {episode > 0 && <button onClick={() => update(1, 0)} className="inline-flex items-center gap-1 text-muted-foreground">
              <RotateCcw size={13} />进度归零
            </button>}
          </div>
        </PopoverContent>
      </Popover>
      <button type="button" disabled={busy} onClick={advance} title={done ? "重看" : isFullyWatched ? "标记已看" : "下一集"}
        aria-label={done ? "重看" : isFullyWatched ? "标记已看" : "下一集"} className="inline-flex size-8 items-center justify-center rounded-md border text-muted-foreground hover:bg-accent hover:text-primary">
        {done ? <RotateCcw size={14} /> : isFullyWatched ? <Check size={14} /> : <Plus size={16} />}
      </button>
    </div>
  );
}
