"use client";
import { useRef, useState } from "react";
import { useShelf } from "@/components/use-shelf";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { getImageUrl } from "@/lib/tmdb";

export function Stills({ paths, title }: { paths: string[]; title: string }) {
  const [index, setIndex] = useState<number | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const { edges, move } = useShelf(track, true, paths);
  const n = index ?? 0;
  const change = (step: number) => setIndex((n + step + paths.length) % paths.length);
  return (
    <section aria-label="剧照" className="space-y-4">
      <div className="flex items-center gap-3">
        <h2 className="text-lg font-semibold">剧照</h2>
        <span className="text-xs text-white/50">TMDB · {paths.length} 张</span>
        {!(edges.first && edges.last) && (
          <div className="ml-auto flex gap-2">
            {([-1, 1] as const).map((step) => (
              <button
                type="button"
                key={step}
                aria-label={step < 0 ? "上一组剧照" : "下一组剧照"}
                disabled={step < 0 ? edges.first : edges.last}
                className="grid size-9 place-items-center rounded-full border border-white/20 text-white/85 transition-colors enabled:hover:border-primary enabled:hover:text-primary disabled:opacity-30"
                onClick={() => move(step)}
              >
                {step < 0 ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
              </button>
            ))}
          </div>
        )}
      </div>
      <div
        ref={track}
        className="cinema-scroll grid grid-flow-col auto-cols-[72%] gap-3 overflow-x-auto sm:auto-cols-[45%] lg:auto-cols-[40%]"
      >
        {paths.map((path, i) => (
          <button
            type="button"
            key={path}
            onClick={() => setIndex(i)}
            aria-label={"查看剧照 " + (i + 1)}
            className="relative aspect-video overflow-hidden rounded-lg bg-white/5"
          >
            <Image
              src={getImageUrl(path, "w780")}
              alt=""
              fill
              sizes="(max-width: 700px) 70vw, 380px"
              quality={85}
              className="object-cover transition-transform hover:scale-105"
            />
          </button>
        ))}
      </div>
      <Dialog
        open={index !== null}
        onOpenChange={(open) => {
          if (!open) setIndex(null);
        }}
      >
        <DialogContent
          aria-describedby={undefined}
          className="max-w-[94vw] gap-2 border-white/15 bg-[#181815] p-3 text-white sm:max-w-[min(94vw,1200px)]"
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") change(1);
            if (e.key === "ArrowLeft") change(-1);
          }}
        >
          <DialogTitle className="px-2 py-1 text-sm">
            {title} · {n + 1} / {paths.length}
          </DialogTitle>
          <div className="relative aspect-video max-h-[76dvh] w-full">
            <Image
              src={getImageUrl(paths[n], "original")}
              alt={title + "剧照"}
              fill
              sizes="94vw"
              quality={90}
              className="object-contain"
            />
            {paths.length > 1 && (
              <>
                {[-1, 1].map((step) => (
                  <button
                    key={step}
                    aria-label={step === 1 ? "下一张" : "上一张"}
                    onClick={() => change(step)}
                    className={
                      "absolute top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 " +
                      (step === 1 ? "right-2" : "left-2")
                    }
                  >
                    {step === 1 ? <ChevronRight /> : <ChevronLeft />}
                  </button>
                ))}
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
