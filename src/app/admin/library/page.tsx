export const dynamic = "force-dynamic";

import { getLibraryIndex } from "@/lib/catalog";
import { requireAdmin } from "@/lib/admin";
import { LibraryList } from "./_components/library-list";

export default async function LibraryPage() {
  await requireAdmin();
  const index = await getLibraryIndex();
  return <LibraryList {...index} />;
}
