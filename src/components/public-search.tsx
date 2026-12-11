"use client";

import { useState, useRef, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";

export function PublicSearch() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") || "";
  const [draft, setDraft] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const value = draft ?? urlQuery;

  const navigate = useCallback(
    (next: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next.trim()) {
        params.set("q", next.trim());
      } else {
        params.delete("q");
      }
      params.delete("page");
      const qs = params.toString();
      router.push(qs ? `/?${qs}` : "/");
    },
    [router, searchParams]
  );

  const handleChange = (next: string) => {
    setDraft(next);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      navigate(next);
      setDraft(null);
    }, 380);
  };

  const handleClear = () => {
    setDraft("");
    if (timerRef.current) clearTimeout(timerRef.current);
    navigate("");
    setDraft(null);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && value) {
      handleClear();
    } else if (e.key === "Enter") {
      if (timerRef.current) clearTimeout(timerRef.current);
      navigate(value);
      setDraft(null);
    }
  };

  return (
    <div className="relative flex w-full max-w-[260px] items-center sm:max-w-[320px]">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="搜索片名..."
        aria-label="搜索片名"
        className="h-9 w-full rounded-[10px] border border-[#2B3444] bg-[#141821] pl-9 pr-8 text-sm text-[#F5F2E9] outline-none transition-colors placeholder:text-[#9AA5B6]/70 focus:border-[#F2C14E] focus:bg-[#1B2230]"
      />
      {value && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleClear}
          aria-label="清空搜索"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-[#2B3444] hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
