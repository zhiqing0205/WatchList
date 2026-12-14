import { Suspense } from "react";
import { requireAdmin } from "@/lib/admin";
import { getSuggestions } from "../_actions/discover";
import { Picks } from "./picks";
async function Content() {
  return <Picks initial={await getSuggestions(0)} />;
}
export default async function DiscoverPage() {
  await requireAdmin();
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <h1 className="text-2xl font-semibold">为你推荐</h1>
      <Suspense
        fallback={
          <div className="grid animate-pulse grid-cols-2 gap-4 lg:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="aspect-[2/3] rounded-xl bg-card" />
            ))}
          </div>
        }
      >
        <Content />
      </Suspense>
    </div>
  );
}
