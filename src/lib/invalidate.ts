import { revalidatePath, revalidateTag } from "next/cache";
import { CATALOG_TAG } from "@/lib/catalog";

export function invalidateCatalog() {
  revalidateTag(CATALOG_TAG, { expire: 0 });
  revalidatePath("/");
}

export function revalidateAll(mediaItemId?: number) {
  invalidateCatalog();
  revalidatePath("/admin/library");
  revalidatePath("/admin");
  if (mediaItemId) {
    revalidatePath(`/admin/library/${mediaItemId}`);
    revalidatePath(`/${mediaItemId}`);
  }
}
