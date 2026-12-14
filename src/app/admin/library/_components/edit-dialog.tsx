"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { ExternalLink, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { getMediaItemById } from "@/app/admin/_actions/media";
import { getImageUrl } from "@/lib/tmdb";
import type { EditItem, LibraryIndex, LibraryRow } from "@/lib/catalog";

const spinner = () => <div className="grid h-52 place-items-center"><Loader2 className="animate-spin text-primary" /></div>;
const MediaFields = dynamic(() => import("./media-fields").then(m => m.MediaFields), { loading: spinner });

export function EditDialog({ row, tags, close }: {
  row: LibraryRow; tags: LibraryIndex["tags"]; close: () => void;
}) {
  const [item, setItem] = useState<EditItem | null>();
  const [retry, setRetry] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    let cancelled = false;
    // Fetch the form code alongside its data, not after the network round trip.
    void import("./media-fields").catch(() => {});
    getMediaItemById(row.id)
      .then(data => { if (!cancelled) setItem(data); })
      .catch(() => { if (!cancelled) setItem(null); });
    return () => { cancelled = true; };
  }, [row.id, retry]);
  const dismiss = () => {
    if (saving) return;
    if (dirty) setConfirm(true);
    else close();
  };
  return (
    <Dialog open onOpenChange={open => { if (!open) dismiss(); }}>
      <DialogContent className="admin-theme flex h-[min(92dvh,850px)] max-h-[calc(100dvh-1rem)] flex-col gap-0 overflow-hidden rounded-2xl bg-card p-0 sm:max-w-[640px]"
        onOpenAutoFocus={event => event.preventDefault()}>
        <DialogHeader className="shrink-0 flex-row items-center gap-4 border-b px-5 py-4 pr-12 text-left sm:px-6">
          <Image src={getImageUrl(row.posterPath, "w92")} alt="" className="shrink-0 rounded-md object-cover" width={40} height={60} />
          <div className="min-w-0 flex-1 space-y-1.5">
            <DialogTitle className="truncate text-lg">编辑《{row.title}》</DialogTitle>
            <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              {row.mediaType === "movie" ? "电影" : "剧集"} · {row.releaseDate || "未定档"}
              <Link href={`/admin/library/${row.id}`} target="_blank" prefetch={false} className="inline-flex items-center gap-1 text-primary">
                完整编辑页<ExternalLink size={12} />
              </Link>
            </DialogDescription>
          </div>
        </DialogHeader>
        {confirm && <div role="alert" className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-secondary px-5 py-3 text-sm">
          <p className="mr-auto">放弃未保存的更改？</p>
          <Button size="sm" variant="outline" onClick={() => setConfirm(false)}>继续编辑</Button>
          <Button size="sm" variant="destructive" onClick={close}>放弃更改</Button>
        </div>}
        {item === undefined ? spinner() : item === null ? (
          <div className="space-y-4 p-8 text-center text-muted-foreground">
            <p>暂时无法加载该条目</p>
            <Button variant="outline" onClick={() => { setItem(undefined); setRetry(r => r + 1); }}>重试</Button>
          </div>
        ) : (
          <MediaFields item={item} tags={tags} onSaved={close} onCancel={dismiss} onDirty={setDirty} onBusy={setSaving} />
        )}
      </DialogContent>
    </Dialog>
  );
}
