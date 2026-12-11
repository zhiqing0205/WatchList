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
    <div className="mx-auto max-w-[1500px] px-4 py-8 sm:px-6 lg:px-10">
      <div className="mb-8 flex flex-wrap items-center gap-3 rounded-[14px] border border-[#2B3444] bg-[#141821] p-4 sm:p-5">
        <Link
          href="/"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#2B3444] bg-[#1B2230] text-[#9AA5B6] transition-colors hover:border-[#F2C14E]/60 hover:text-[#F5F2E9]"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#F5F2E9] sm:text-3xl">
          标签归档
        </h1>
        <Badge
          variant="outline"
          className="rounded-full border-[#2B3444] bg-[#1B2230] px-3 py-0.5 text-sm font-medium"
          style={{ borderColor: tag.color || undefined, color: tag.color || undefined }}
        >
          {tag.name}
        </Badge>
        <span className="ml-auto rounded-full border border-[#2B3444] bg-[#1B2230] px-3 py-1 font-mono text-xs text-[#F2C14E] num">
          {total} 部
        </span>
      </div>
      <MediaGrid items={items} showDoubanRating={showDoubanRating} />
      <Pagination currentPage={page} totalPages={totalPages} baseUrl={`/tags/${slug}`} />
    </div>
  );
}
