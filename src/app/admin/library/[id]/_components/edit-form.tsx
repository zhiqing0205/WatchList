"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { MediaFields } from "../../_components/media-fields";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, Plus, Check, Star, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { getImageUrl } from "@/lib/tmdb";
import { scopeLabel } from "@/lib/douban-seasons";
import { formatDoubanVotes } from "@/lib/douban";
import {
  checkMediaInLibrary,
  importMediaByTmdbId,
} from "@/app/admin/_actions/media";
import type { MediaItem, Tag, TvProgress, MovieProgress } from "@/db/schema";


import { RatingTrendChart } from "@/components/rating-trend-chart";

interface CastMember {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
}

interface PersonCredit {
  id: number;
  title?: string;
  name?: string;
  media_type: string;
  poster_path: string | null;
  vote_average: number;
  release_date?: string;
  first_air_date?: string;
  character?: string;
}

interface EditFormProps {
  item: MediaItem & {
    progress: TvProgress | MovieProgress | null;
    tags: Tag[];
  };
  allTags: Tag[];
  ratingHistory: { voteAverage: number; recordedAt: string | null }[];
}

export function MediaEditForm({ item, allTags: initialTags, ratingHistory }: EditFormProps) {
  const doubanRating = String(item.doubanRating ?? "");
  const doubanVotes = item.doubanVotes;
  const doubanUrl = item.doubanUrl ?? "";
  const [cast, setCast] = useState<CastMember[]>([]);

  // The editor can be used while the optional cast list is still loading.
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/tmdb/details/${item.mediaType}/${item.tmdbId}`, { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!controller.signal.aborted) setCast(data?.credits?.cast?.slice(0, 20) ?? []); })
      .catch(() => { /* Cast is optional. */ });
    return () => controller.abort();
  }, [item.mediaType, item.tmdbId]);

  // Filmography dialog
  const [selectedPerson, setSelectedPerson] = useState<CastMember | null>(null);
  const [credits, setCredits] = useState<PersonCredit[]>([]);
  const [creditsLoading, setCreditsLoading] = useState(false);
  const [displayCount, setDisplayCount] = useState(20);
  const [libraryMap, setLibraryMap] = useState<Record<number, number>>({});
  const [importing, setImporting] = useState<Set<number>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);

  const handlePersonClick = async (person: CastMember) => {
    setSelectedPerson(person);
    setCreditsLoading(true);
    setDisplayCount(20);
    setCredits([]);
    setLibraryMap({});

    try {
      const res = await fetch(`/api/tmdb/person/${person.id}/credits`);
      const data = await res.json();
      const sortedCredits = (data.cast || [])
        .filter(
          (c: PersonCredit) =>
            c.poster_path &&
            (c.media_type === "movie" || c.media_type === "tv")
        )
        .sort(
          (a: PersonCredit, b: PersonCredit) =>
            (b.vote_average || 0) - (a.vote_average || 0)
        );
      setCredits(sortedCredits);

      if (sortedCredits.length > 0) {
        const tmdbIds = sortedCredits.map((c: PersonCredit) => c.id);
        const uniqueIds = [...new Set(tmdbIds)] as number[];
        const map = await checkMediaInLibrary(uniqueIds);
        setLibraryMap(map);
      }
    } catch {
      toast.error("获取演员作品失败");
    } finally {
      setCreditsLoading(false);
    }
  };

  const handleImport = async (credit: PersonCredit) => {
    const mediaType = credit.media_type as "movie" | "tv";
    setImporting((prev) => new Set(prev).add(credit.id));
    try {
      const result = await importMediaByTmdbId(credit.id, mediaType);
      if (result.success) {
        toast.success("导入成功");
        setLibraryMap((prev) => ({ ...prev, [credit.id]: result.id! }));
      } else if (result.error) {
        toast.info(result.error);
        if (result.id)
          setLibraryMap((prev) => ({ ...prev, [credit.id]: result.id! }));
      }
    } catch {
      toast.error("导入失败");
    } finally {
      setImporting((prev) => {
        const next = new Set(prev);
        next.delete(credit.id);
        return next;
      });
    }
  };

  // Infinite scroll handler for filmography
  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 100) {
      setDisplayCount((prev) => Math.min(prev + 20, credits.length));
    }
  }, [credits.length]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener("scroll", handleScroll);
    return () => el.removeEventListener("scroll", handleScroll);
  }, [handleScroll, selectedPerson]);

  return (
    <>
      <div className="grid gap-6 md:grid-cols-3">
        {/* Left column: Poster + Synopsis + Cast in one card */}
        <div>
          <Card>
            <CardContent className="p-4">
              <div className="relative mx-auto aspect-[2/3] w-full max-w-[200px] overflow-hidden rounded-lg">
                <Image
                  src={getImageUrl(item.posterPath)}
                  alt={item.title}
                  sizes="200px" fill
                  className="object-cover"
                />
              </div>
              <div className="mt-4 space-y-1 text-center">
                <h2 className="font-display text-xl font-semibold">
                  {item.title}
                </h2>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {item.voteAverage != null && item.voteAverage > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB547]/40 bg-[#FFB547]/10 px-2.5 py-0.5 font-mono text-xs text-[#FFB547]">
                      <Star className="h-3 w-3 fill-[#FFB547] text-[#FFB547]" />
                      TMDB {item.voteAverage.toFixed(1)}
                    </span>
                  )}
                  {doubanRating.trim() !== "" && Number(doubanRating) > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-[4px] border border-douban/35 bg-douban/10 px-2 py-0.5 font-mono text-xs text-douban">
                      豆瓣 {scopeLabel(item.progress && "totalSeasons" in item.progress ? item.progress.totalSeasons : null, item.doubanSeasons)} {Number(doubanRating).toFixed(1)}
                    </span>
                  )}
                </div>
                {doubanUrl.trim() && (
                  <div className="pt-0.5">
                    <a
                      href={doubanUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-douban hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" />
                      查看豆瓣条目
                      {doubanVotes && formatDoubanVotes(Number(doubanVotes))
                        ? ` (${formatDoubanVotes(Number(doubanVotes))})`
                        : ""}
                    </a>
                  </div>
                )}
                {item.originalTitle && item.originalTitle !== item.title && (
                  <p className="text-sm text-muted-foreground">{item.originalTitle}</p>
                )}
                <p className="text-sm text-muted-foreground">
                  {item.mediaType === "tv" ? "剧集" : "电影"}
                  {` · ${item.releaseDate || "播出时间未定"}`}
                </p>
                <RatingTrendChart data={ratingHistory} currentRating={item.voteAverage} className="mt-3" />
              </div>

              {/* Synopsis */}
              {item.overview && (
                <div className="mt-4 border-t pt-4">
                  <h3 className="mb-2 text-sm font-medium">简介</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {item.overview}
                  </p>
                </div>
              )}

              {/* Cast */}
              {cast.length > 0 && (
                <div className="mt-4 border-t pt-4">
                  <h3 className="mb-3 text-sm font-medium">演员</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {cast.map((member) => (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => handlePersonClick(member)}
                        className="flex items-center gap-2 rounded-md p-1.5 text-left transition-colors hover:bg-accent"
                      >
                        <div className="relative h-8 w-8 flex-shrink-0 overflow-hidden rounded-full bg-muted">
                          {member.profile_path ? (
                            <Image
                              src={getImageUrl(member.profile_path, "w92")}
                              alt={member.name}
                              sizes="48px" fill
                              className="object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                              {member.name[0]}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium leading-tight">
                            {member.name}
                          </p>
                          <p className="truncate text-[10px] text-muted-foreground">
                            {member.character}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="self-start overflow-hidden rounded-xl border bg-card md:col-span-2">
          <MediaFields key={JSON.stringify([item.updatedAt, item.doubanUpdatedAt, item.doubanUrl, item.doubanSeasons, item.status, item.progress, item.tags, item.rating, item.notes, item.playUrl, item.isVisible])} item={item} tags={initialTags} />
        </div>
      </div>

      {/* Filmography dialog */}
      <Dialog
        open={!!selectedPerson}
        onOpenChange={(open) => !open && setSelectedPerson(null)}
      >
        <DialogContent className="flex max-h-[80vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="border-b px-6 py-4">
            <DialogTitle className="flex items-center gap-3">
              {selectedPerson?.profile_path && (
                <div className="relative h-10 w-10 overflow-hidden rounded-full bg-muted">
                  <Image
                    src={getImageUrl(selectedPerson.profile_path, "w92")}
                    alt=""
                    fill
                    className="object-cover"
                  />
                </div>
              )}
              <div>
                <span>{selectedPerson?.name}</span>
                {!creditsLoading && credits.length > 0 && (
                  <span className="ml-2 text-sm font-normal text-muted-foreground">
                    {credits.length} 部作品
                  </span>
                )}
              </div>
            </DialogTitle>
          </DialogHeader>

          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto overscroll-contain"
            style={{ scrollbarWidth: "thin", scrollbarColor: "hsl(var(--muted-foreground) / 0.3) transparent" }}
          >
            {creditsLoading ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                <p className="text-sm text-muted-foreground">加载中...</p>
              </div>
            ) : credits.length === 0 ? (
              <p className="py-12 text-center text-muted-foreground">
                暂无作品信息
              </p>
            ) : (
              <div className="divide-y">
                {credits.slice(0, displayCount).map((credit, idx) => {
                  const title = credit.title || credit.name || "Unknown";
                  const year = (
                    credit.release_date || credit.first_air_date
                  )?.substring(0, 4);
                  const inLibrary = libraryMap[credit.id] !== undefined;

                  return (
                    <div
                      key={`${credit.id}-${credit.media_type}-${idx}`}
                      className="flex items-center gap-3 px-6 py-3 transition-colors hover:bg-accent/50"
                    >
                      <div className="relative h-[72px] w-12 flex-shrink-0 overflow-hidden rounded-md bg-muted shadow-sm">
                        {credit.poster_path && (
                          <Image
                            src={getImageUrl(credit.poster_path, "w92")}
                            alt={title}
                            sizes="48px" fill
                            className="object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{title}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                          <Badge variant="outline" className="h-4 px-1 text-[10px]">
                            {credit.media_type === "tv" ? "剧集" : "电影"}
                          </Badge>
                          {year && <span>{year}</span>}
                          {credit.vote_average > 0 && (
                            <span className="flex items-center gap-0.5">
                              <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                              {credit.vote_average.toFixed(1)}
                            </span>
                          )}
                        </div>
                        {credit.character && (
                          <p className="mt-0.5 truncate text-xs text-muted-foreground/70">
                            饰 {credit.character}
                          </p>
                        )}
                      </div>
                      <div className="flex-shrink-0">
                        {inLibrary ? (
                          <Badge
                            variant="secondary"
                            className="gap-1 bg-green-500/10 text-green-600 hover:bg-green-500/15"
                          >
                            <Check className="h-3 w-3" />
                            已在库中
                          </Badge>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1 text-xs"
                            onClick={() => handleImport(credit)}
                            disabled={importing.has(credit.id)}
                          >
                            {importing.has(credit.id) ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Plus className="h-3 w-3" />
                            )}
                            导入
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {!creditsLoading && displayCount < credits.length && (
              <div className="flex justify-center border-t py-4">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
