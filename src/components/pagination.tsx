import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  baseUrl: string;
}

export function Pagination({ currentPage, totalPages, baseUrl }: PaginationProps) {
  if (totalPages <= 1) return null;

  const separator = baseUrl.includes("?") ? "&" : "?";

  return (
    <div className="flex items-center justify-center gap-3 py-8">
      {currentPage > 1 ? (
        <Link
          href={`${baseUrl}${separator}page=${currentPage - 1}`}
          className="inline-flex items-center gap-1 rounded-[10px] border border-[#2B3444] bg-[#141821] px-3.5 py-2 text-xs font-medium text-[#F5F2E9] transition-colors hover:border-[#F2C14E]/60 hover:bg-[#1B2230]"
        >
          <ChevronLeft className="h-4 w-4" />
          上一页
        </Link>
      ) : (
        <span className="inline-flex cursor-not-allowed items-center gap-1 rounded-[10px] border border-[#2B3444]/50 bg-[#141821]/50 px-3.5 py-2 text-xs text-[#9AA5B6]/40">
          <ChevronLeft className="h-4 w-4" />
          上一页
        </span>
      )}
      <span className="rounded-full border border-[#2B3444] bg-[#1B2230] px-3 py-1 font-mono text-xs text-[#F5F2E9] tabular-nums">
        {currentPage} / {totalPages}
      </span>
      {currentPage < totalPages ? (
        <Link
          href={`${baseUrl}${separator}page=${currentPage + 1}`}
          className="inline-flex items-center gap-1 rounded-[10px] border border-[#2B3444] bg-[#141821] px-3.5 py-2 text-xs font-medium text-[#F5F2E9] transition-colors hover:border-[#F2C14E]/60 hover:bg-[#1B2230]"
        >
          下一页
          <ChevronRight className="h-4 w-4" />
        </Link>
      ) : (
        <span className="inline-flex cursor-not-allowed items-center gap-1 rounded-[10px] border border-[#2B3444]/50 bg-[#141821]/50 px-3.5 py-2 text-xs text-[#9AA5B6]/40">
          下一页
          <ChevronRight className="h-4 w-4" />
        </span>
      )}
    </div>
  );
}
