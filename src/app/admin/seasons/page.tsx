import { requireAdmin } from "@/lib/admin";
import { reviewList } from "@/lib/season-review";
import { ReviewCenter } from "./review-center";

export default async function Page() {
  await requireAdmin();
  return <ReviewCenter initial={await reviewList()} />;
}
