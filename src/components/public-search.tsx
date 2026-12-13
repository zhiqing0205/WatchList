"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";

export function PublicSearch({ autoFocus = false }: { autoFocus?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  // Keep the input mounted while the server renders results. A late response
  // for a shorter query must never replace the next character being typed.
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? params.get("q") ?? "";
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const composing = useRef(false);

  useEffect(() => {
    const reset = () => {
      if (timer.current) clearTimeout(timer.current);
      setDraft(null);
    };
    window.addEventListener("popstate", reset);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      window.removeEventListener("popstate", reset);
    };
  }, []);

  function search(text: string, now = false) {
    setDraft(text);
    if (timer.current) clearTimeout(timer.current);
    if (composing.current) return;
    const navigate = () => {
      timer.current = null;
      const next = new URLSearchParams();
      for (const key of ["type", "status"]) {
        const filter = params.get(key);
        if (filter) next.set(key, filter);
      }
      if (text.trim()) next.set("q", text.trim());
      const href = next.size ? `/?${next}` : "/";
      if (now) router.push(href);
      else router.replace(href);
    };
    if (now) navigate();
    else timer.current = setTimeout(navigate, 400);
  }

  return (
    <form role="search" className="relative flex items-center md:w-52 lg:w-64" onSubmit={event => {
      event.preventDefault();
      search(value, true);
    }}>
      <Search className="pointer-events-none absolute left-3.5 z-10 size-4 text-white/65" />
      <input ref={input} value={value} autoFocus={autoFocus}
        onChange={event => search(event.target.value)}
        onBlur={() => setDraft(null)}
        onCompositionStart={() => {
          composing.current = true;
          if (timer.current) clearTimeout(timer.current);
        }}
        onCompositionEnd={event => { composing.current = false; search(event.currentTarget.value); }}
        onKeyDown={event => {
          if (event.key === "Escape" && !composing.current) search("", true);
        }}
        placeholder="搜索片名或原名" aria-label="搜索片名"
        className="h-10 w-full rounded-full border border-white/15 bg-black/20 pr-9 pl-10 text-sm text-white backdrop-blur-md transition-colors outline-none placeholder:text-white/55 focus:border-primary/70 focus:bg-black/60" />
      {value && <button type="button" className="absolute right-3" aria-label="清空搜索"
        onClick={() => { search("", true); input.current?.focus(); }}><X className="size-4" /></button>}
    </form>
  );
}
