export const dynamic = "force-dynamic";

import { getCatalog } from "@/lib/catalog";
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
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const { items, total, totalPages, tags, showDoubanRating } = await getCatalog({ tagSlug: slug, page, field: "updated" });
  const tag = tags.find(t => t.slug === slug);
  if (!tag) notFound();

  return (
    <div className="cinema-wrap py-8">
      <div className="mb-8 flex flex-wrap items-center gap-3 rounded-[14px] border border-border bg-surface p-4 sm:p-5">
        <Link
          href="/"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-raised text-muted-foreground transition-colors hover:border-amber-accent/60 hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          标签归档
        </h1>
        <Badge
          variant="outline"
          className="rounded-full border-border bg-raised px-3 py-0.5 text-sm font-medium"
          style={{ borderColor: tag.color || undefined, color: tag.color || undefined }}
        >
          {tag.name}
        </Badge>
        <span className="ml-auto rounded-full border border-border bg-raised px-3 py-1 font-mono text-xs text-amber-accent num">
          {total} 部
        </span>
      </div>
      <MediaGrid items={items} showDoubanRating={showDoubanRating} />
      <Pagination currentPage={page} totalPages={totalPages} baseUrl={`/tags/${slug}`} />
    </div>
  );
}
