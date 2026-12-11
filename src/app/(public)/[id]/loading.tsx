import { Skeleton } from "@/components/ui/skeleton";

export default function DetailLoading() {
  return (
    <div className="mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-6 lg:px-10">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-24 rounded-full" />
        <Skeleton className="h-4 w-40" />
      </div>
      <Skeleton className="h-[420px] w-full rounded-[18px]" />
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <Skeleton className="h-48 w-full rounded-[14px]" />
          <Skeleton className="h-56 w-full rounded-[14px]" />
        </div>
        <div className="space-y-6 lg:col-span-4">
          <Skeleton className="h-52 w-full rounded-[14px]" />
          <Skeleton className="h-64 w-full rounded-[14px]" />
        </div>
      </div>
    </div>
  );
}
