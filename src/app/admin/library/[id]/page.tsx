export const dynamic = "force-dynamic";

import { notFound } from "next/navigation";
import { getMediaItemById, getAllTags, getRatingHistory } from "@/app/admin/_actions/media";
import { MediaEditForm } from "./_components/edit-form";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function EditMediaPage({ params }: Props) {
  const { id } = await params;
  const [item, allTags, ratingHistoryData] = await Promise.all([
    getMediaItemById(Number(id)), getAllTags(), getRatingHistory(Number(id)),
  ]);

  if (!item) notFound();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">编辑《{item.title}》</h1>
      <MediaEditForm item={item} allTags={allTags} ratingHistory={ratingHistoryData} />
    </div>
  );
}
