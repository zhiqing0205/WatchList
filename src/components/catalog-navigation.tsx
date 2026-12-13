"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

// This is only set by an in-tab catalog navigation. A direct visit, a new tab
// or a full reload always has a safe link back to the home page.
let origin: { id: number; url: string; top: number } | undefined;

export function rememberCatalog(id: number) {
  origin = { id, url: location.href, top: window.scrollY };
}

export function restoreCatalog() {
  if (!origin || origin.url !== location.href) return;
  const { top } = origin;
  origin = undefined;
  window.scrollTo(0, top);
}

export function BackToCatalog({ id }: { id: number }) {
  const router = useRouter();
  return (
    <Link href="/" onNavigate={event => {
      if (origin?.id === id) {
        event.preventDefault();
        router.back();
      }
    }} className="inline-flex h-9 items-center gap-2 rounded-full border border-white/20 bg-black/30 px-4 text-sm text-white backdrop-blur-md hover:bg-black/50 hover:text-primary">
      <ArrowLeft size={16} />返回片单
    </Link>
  );
}
