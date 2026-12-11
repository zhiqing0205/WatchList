export const dynamic = "force-dynamic";

import { getMediaByTag, getPublicDisplayConfig } from "@/app/admin/_actions/media";
import { MediaGrid } from "@/components/media-card";
import { Pagination } from "@/components/pagination";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}

export default async function TagPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const page = Number(sp.page) || 1;

  const [{ items, total, totalPages, tag }, { showDoubanRating }] = await Promise.all([
    getMediaByTag(slug, page),
    getPublicDisplayConfig(),
  ]);

  if (!tag) notFound();

  return (
    <div className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12">
      <div className="mb-8 flex flex-wrap items-center gap-3 border-b border-border pb-4">
        <Link
          href="/"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:border-coral/60 hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="font-serif text-[34px] leading-none tracking-tight sm:text-[42px]">
          标签归档
        </h1>
        <Badge
          variant="outline"
          className="rounded-[2px] px-2.5 py-0.5 text-sm font-medium"
          style={{ borderColor: tag.color || undefined, color: tag.color || undefined }}
        >
          {tag.name}
        </Badge>
        <span className="ml-auto rounded-[2px] border border-border bg-card px-2 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
          {total} 部
        </span>
      </div>
      <MediaGrid items={items} showDoubanRating={showDoubanRating} />
      <Pagination currentPage={page} totalPages={totalPages} baseUrl={`/tags/${slug}`} />
    </div>
  );
}
