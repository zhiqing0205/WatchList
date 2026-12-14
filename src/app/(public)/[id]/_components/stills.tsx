"use client";
import { useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { getImageUrl } from "@/lib/tmdb";

export function Stills({ paths, title }: { paths: string[]; title: string }) {
  const [index, setIndex] = useState<number | null>(null);
  const n = index ?? 0;
  const change = (step: number) => setIndex((n + step + paths.length) % paths.length);
  return (
    <section aria-label="剧照" className="space-y-4">
      <div className="flex items-baseline gap-3">
        <h2 className="text-lg font-semibold">剧照</h2>
        <span className="text-xs text-white/50">TMDB · {paths.length} 张</span>
      </div>
      <div className="cinema-scroll grid grid-flow-col auto-cols-[72%] gap-3 overflow-x-auto sm:auto-cols-[45%] lg:auto-cols-[40%]">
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
