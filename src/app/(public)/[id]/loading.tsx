import { Skeleton } from "@/components/ui/skeleton";

export default function DetailLoading() {
  return (
    <div className="cinema-wrap pt-[5.25rem] pb-6 md:pt-28 md:pb-9" aria-label="正在加载影视详情" aria-busy>
      <Skeleton className="h-9 w-28 rounded-full" />
      <div className="review-space"/>
      <div className="grid grid-cols-[82px_minmax(0,1fr)] items-end gap-5 md:grid-cols-[180px_minmax(0,1fr)] md:gap-x-8 lg:grid-cols-[210px_minmax(0,1fr)]">
        <Skeleton className="aspect-[2/3] w-full rounded-xl md:row-span-2" />
        <div className="space-y-4">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-9 w-2/3 md:h-16" />
        </div>
        <div className="col-span-full max-w-[630px] space-y-4 self-start md:col-span-1">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-11 w-28 rounded-full" />
        </div>
      </div>
      <Skeleton className="mt-9 h-14 w-full" />
      <div className="mt-9 grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-72 rounded-xl lg:col-span-2" />
        <Skeleton className="h-52 rounded-xl" />
      </div>
    </div>
  );
}
