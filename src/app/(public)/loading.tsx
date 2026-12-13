import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div aria-label="正在加载片单" role="status">
      <div className="cinema-hero flex flex-col justify-end bg-gradient-to-br from-white/5 to-transparent pb-16">
        <div className="cinema-wrap space-y-6">
          <Skeleton className="h-14 w-64" />
          <Skeleton className="h-4 w-full max-w-96" />
          <Skeleton className="h-11 w-36 rounded-full" />
        </div>
      </div>
      <div className="cinema-wrap pt-5">
        <Skeleton className="mb-5 h-7 w-24" />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          {[1,2,3].map(n => <Skeleton key={n} className="aspect-video rounded-xl" />)}
        </div>
      </div>
    </div>
  );
}
