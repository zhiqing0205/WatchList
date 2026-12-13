"use client";

import { useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";

export function LibrarySearch({ initial, onChange }: { initial: string; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const query = draft ?? initial;
  return (
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input ref={input} value={query}
        onCompositionStart={() => { composing.current = true; }}
        onCompositionEnd={event => {
          composing.current = false;
          onChange(event.currentTarget.value);
          setDraft(null);
        }}
        onChange={event => composing.current ? setDraft(event.target.value) : onChange(event.target.value)}
        placeholder="搜索片名或原名" aria-label="搜索片名或原名" className="h-10 pr-8 pl-9" />
      {query && (
        <button type="button" aria-label="清除搜索" className="absolute top-1/2 right-2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
          onClick={() => { setDraft(null); onChange(""); input.current?.focus(); }}>
          <X size={15} />
        </button>
      )}
    </div>
  );
}
