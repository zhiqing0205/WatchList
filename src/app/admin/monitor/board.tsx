"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { toast } from "sonner";
import { BellRing, Loader2, RefreshCw, Settings2, Square } from "lucide-react";
import { getImageUrl } from "@/lib/tmdb";
import { STATUS_LABELS } from "@/lib/status";
import type { MonitorRow } from "@/lib/monitor";
import type { sourceStatus } from "@/lib/monitor-sources";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateSources, testSource, updateMonitor } from "../_actions/monitor";

type Sources = Awaited<ReturnType<typeof sourceStatus>>;
function SourcesPanel({ initial, onSave }: { initial: Sources; onSave: (config: Sources) => void }) {
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState(initial.url);
  const [key, setKey] = useState("");
  const [token, setToken] = useState("");
  const [clearM, setClearM] = useState(false);
  const [clearP, setClearP] = useState(false);
  const [message, setMessage] = useState("");
  async function act(test?: "mteam" | "pansou") {
    setBusy(true);
    setMessage("");
    try {
      if (test) {
        const result = await testSource(test);
        setMessage((test === "mteam" ? "M-Team" : "PanSou") + " · " + result);
        return;
      }
      const result = await updateSources({ mteam: key, url, token, clearM, clearP });
      if (!result.config) {
        setMessage(result.error);
        return;
      }
      onSave(result.config);
      setUrl(result.config.url);
      setKey("");
      setToken("");
      setClearM(false);
      setClearP(false);
      setMessage("已保存。可以分别测试连接。");
    } catch {
      setMessage("操作失败，请检查配置或稍后重试");
    } finally {
      setBusy(false);
    }
  }
  const dirty = !!(key || token || url !== initial.url || clearM || clearP);
  return (
    <section id="sources" className="scroll-mt-4 space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <Settings2 size={18} />
        监控来源
      </h2>
      <p className="text-xs leading-5 text-muted-foreground">
        TMDB 提供播出信息。启用外部来源后，只向对应服务查询剧名，保留集数和全集线索。密钥加密保存，留空沿用。修改
        PanSou 地址时需要重新输入令牌。
      </p>
      {initial.locked && <p className="text-sm text-amber-300">原密钥无法解密，请先清除两项后重新填写。</p>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border p-4">
          <h3 className="flex items-center justify-between text-sm font-medium">
            M-Team{" "}
            <span className="text-xs text-muted-foreground">
              {initial.envM ? "环境变量" : initial.mteam ? "密钥已保存" : "未配置"}
            </span>
          </h3>
          <Input
            type="password"
            aria-label="M-Team API Key"
            autoComplete="new-password"
            value={key}
            disabled={busy || initial.envM || clearM}
            onChange={(e) => setKey(e.target.value)}
            placeholder={initial.mteam ? "已保存，留空保留" : "M-Team API Key"}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            {!initial.envM && (initial.mteam || initial.locked) && (
              <label>
                <input type="checkbox" checked={clearM} onChange={(e) => setClearM(e.target.checked)} /> 清除密钥
              </label>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={!initial.mteam || dirty || busy}
              onClick={() => act("mteam")}
            >
              测试 M-Team
            </Button>
          </div>
        </div>
        <div className="space-y-3 rounded-xl border p-4">
          <h3 className="flex items-center justify-between text-sm font-medium">
            PanSou{" "}
            <span className="text-xs text-muted-foreground">
              {initial.envP ? "环境变量" : initial.url ? "地址已保存" : "未配置"}
            </span>
          </h3>
          <Input
            aria-label="PanSou 地址"
            value={url}
            disabled={busy || initial.envP || clearP}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://pan.example.com"
          />
          <Input
            type="password"
            aria-label="PanSou Token"
            value={token}
            autoComplete="new-password"
            disabled={busy || initial.envP || clearP}
            onChange={(e) => setToken(e.target.value)}
            placeholder={initial.token ? "令牌已保存，留空保留" : "Bearer Token（服务未开启认证可留空）"}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            {!initial.envP && (initial.url || initial.locked) && (
              <label>
                <input type="checkbox" checked={clearP} onChange={(e) => setClearP(e.target.checked)} /> 清除配置
              </label>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={!initial.url || busy || dirty}
              onClick={() => act("pansou")}
            >
              测试 PanSou
            </Button>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" onClick={() => act()} disabled={busy || !dirty}>
          {busy && <Loader2 className="animate-spin" />}保存来源配置
        </Button>
        <span role="status" className="text-sm">
          {message}
        </span>
      </div>
    </section>
  );
}
function matches(r: MonitorRow, tab: string) {
  if (tab === "全部剧集") return true;
  if (!r.enabled) return false;
  if (tab === "未读") return r.unread;
  if (tab === "有新集") return r.behind;
  if (tab === "已完结") return r.state.state === "已完结";
  return true;
}
export function MonitorBoard({ initial, sources }: { initial: MonitorRow[]; sources: Sources }) {
  const [rows, setRows] = useState(initial);
  const [config, setConfig] = useState(sources);
  const [tab, setTab] = useState("监控中");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState("");
  const stop = useRef(false);
  const enrolled = rows.filter((r) => r.enabled);
  const items = rows
    .filter((r) => matches(r, tab) && r.title.toLowerCase().includes(query.trim().toLowerCase()))
    .sort(
      (a, b) =>
        Number(b.unread) - Number(a.unread) ||
        Number(b.enabled) - Number(a.enabled) ||
        Number(b.behind) - Number(a.behind),
    );
  async function run(list: MonitorRow[], action: Parameters<typeof updateMonitor>[1]) {
    stop.current = false;
    let failed = 0;
    try {
      for (const [i, r] of list.entries()) {
        if (i && (config.mteam || config.url)) await new Promise((resolve) => setTimeout(resolve, 1300));
        if (stop.current) break;
        setBusy(i + 1 + "/" + list.length + " · " + r.title);
        const row = await updateMonitor(r.id, action);
        if (!row) {
          failed++;
          continue;
        }
        if (action === "check" && row.state.errors.length) failed++;
        setRows((prev) => prev.map((old) => (old.id === r.id ? row : old)));
      }
      if (failed) toast.warning(failed + " 部有来源暂不可用或状态变化，请查看条目");
      else toast.success(stop.current ? "已停止" : action === "check" ? "监控检查完成" : "已更新");
    } catch {
      toast.error("请求失败，已完成的检查结果保留");
    } finally {
      setBusy("");
    }
  }
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">追剧监控</h1>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <a href="#sources">
              <Settings2 />
              来源设置
            </a>
          </Button>
          {busy ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                stop.current = true;
              }}
            >
              <Square />
              {busy} · 停止
            </Button>
          ) : (
            <Button size="sm" disabled={!enrolled.length} onClick={() => run(enrolled, "check")}>
              <RefreshCw />
              检查全部 · {enrolled.length}
            </Button>
          )}
        </div>
      </header>
      <section className="rounded-2xl border bg-gradient-to-br from-[#1f322d] to-card p-5">
        <div className="flex flex-wrap items-center gap-3">
          <BellRing className="size-5 text-primary" />
          <strong>{enrolled.filter((r) => r.unread).length} 条未读动态</strong>
          <span className="text-xs text-muted-foreground">北京时间每日零点轮询</span>
        </div>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          默认关注在看、热映中和待播剧集。可在「全部剧集」中调整。监控结果不会改动已看集数。
        </p>
        <div className="mt-3 flex flex-wrap gap-3 text-xs">
          <span className="text-primary">TMDB · 播出信息</span>
          <a href="#sources">M-Team · {config.mteam ? "已配置" : "待配置"}</a>
          <a href="#sources">PanSou · {config.url ? "已配置" : "待配置"}</a>
        </div>
      </section>
      <div className="flex flex-wrap gap-1.5">
        {["监控中", "未读", "有新集", "已完结", "全部剧集"].map((t) => (
          <Button key={t} size="sm" variant={tab === t ? "secondary" : "ghost"} onClick={() => setTab(t)}>
            {t} {rows.filter((r) => matches(r, t)).length}
          </Button>
        ))}
        <Input
          placeholder="搜索剧名"
          className="w-full lg:ml-auto lg:w-44"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {!items.length && (
        <p className="rounded-lg border py-12 text-center text-muted-foreground">当前没有匹配的剧集</p>
      )}
      <div className="grid gap-3 xl:grid-cols-2">
        {items.map((r) => {
          const { last, next, state, errors, checked } = r.state;
          return (
            <article key={r.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-4">
              <div className="flex gap-3">
                <Image
                  className="h-[108px] w-[72px] shrink-0 rounded-lg object-cover"
                  width={72}
                  height={108}
                  src={getImageUrl(r.poster, "w300")}
                  alt=""
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start gap-2">
                    <Link
                      href={"/admin/library/" + r.id}
                      className="mr-auto line-clamp-2 font-semibold hover:text-primary"
                    >
                      {r.title}
                    </Link>
                    <span className="shrink-0 rounded bg-white/5 px-2 py-1 text-xs">
                      {state || STATUS_LABELS[r.status]}
                    </span>
                  </div>
                  <p className="text-sm">
                    {last ? (
                      <span className={r.behind ? "text-primary" : ""}>
                        已播 S{last.season} E{last.number}
                      </span>
                    ) : checked ? (
                      "暂无已播信息"
                    ) : (
                      "等待首次检查"
                    )}
                    <span className="ml-2 text-xs text-muted-foreground">
                      已看 S{r.current || 1} E{r.episode || 0}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {next
                      ? "下集 S" + next.season + " E" + next.number + " · " + (next.date || "待定档")
                      : last?.date
                        ? "最近播出 " + last.date
                        : "暂无下集日期"}
                  </p>
                  {checked && (
                    <p className="text-xs text-muted-foreground">
                      检查于{" "}
                      {new Date(checked).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}
                    </p>
                  )}
                </div>
              </div>
              {(["mteam", "pansou"] as const).map((source) => {
                const hint = r.state[source];
                if (!hint || !(source === "mteam" ? config.mteam : config.url)) return null;
                return (
                  <p key={source} className="text-xs text-muted-foreground">
                    {source === "mteam" ? "M-Team" : "PanSou"} · S{r.state.season} ·{" "}
                    {hint.count ? hint.count + " 条线索" : "暂无匹配"}
                    {hint.latest > 0 ? " · 更新至 " + hint.latest + " 集" : ""}
                    {hint.full ? " · 有全集标注" : ""}
                  </p>
                );
              })}
              {!!errors.length && (
                <p className="text-xs text-amber-300">{errors.join("、")} 暂不可用，已有结果保留</p>
              )}
              <div className="mt-auto flex flex-wrap items-center gap-2 border-t pt-3">
                {r.unread && r.enabled && (
                  <Button
                    disabled={!!busy}
                    size="sm"
                    variant="ghost"
                    className="text-primary"
                    onClick={() => run([r], "read")}
                  >
                    标为已读
                  </Button>
                )}
                <Button
                  className="ml-auto"
                  disabled={!!busy}
                  size="sm"
                  variant="ghost"
                  onClick={() => run([r], r.enabled ? "disable" : "enable")}
                >
                  {r.enabled ? "停止监控" : "加入监控"}
                </Button>
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => run([r], "check")}>
                  检查更新
                </Button>
              </div>
            </article>
          );
        })}
      </div>
      <SourcesPanel initial={sources} onSave={setConfig} />
    </div>
  );
}
