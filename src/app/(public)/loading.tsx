import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      {/* Hero + Rail Skeleton */}
      <div className="mb-10 grid gap-5 lg:grid-cols-12">
        <Skeleton className="h-[380px] rounded-[18px] sm:h-[430px] lg:col-span-8" />
        <Skeleton className="h-[380px] rounded-[18px] sm:h-[430px] lg:col-span-4" />
      </div>
      {/* Filter Bar Skeleton */}
      <Skeleton className="h-24 w-full rounded-[14px]" />
      {/* Card Grid Skeleton */}
      <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 lg:gap-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="overflow-hidden rounded-[18px] border border-[#2B3444] bg-[#141821]">
            <Skeleton className="aspect-[2/3] w-full rounded-none" />
            <div className="space-y-2 p-3.5">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
