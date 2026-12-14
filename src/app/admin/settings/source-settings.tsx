"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Plug, Save } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { readSourceStatus, sourceAction } from "../_actions/monitor";

type Status = Awaited<ReturnType<typeof readSourceStatus>>;
function Service({ name, initial }: { name: "mteam" | "pansou"; initial: Status }) {
  const [config, setConfig] = useState(initial);
  const [url, setUrl] = useState(initial.url);
  const [value, setValue] = useState("");
  const [clear, setClear] = useState(false);
  const [noToken, setNoToken] = useState(false);
  const [busy, setBusy] = useState<"save" | "test" | null>(null);
  const [info, setInfo] = useState<{ text: string; error?: boolean }>();
  const mt = name === "mteam";
  const env = mt ? config.envM : config.envP;
  const saved = mt ? config.mteam : !!config.url;
  const label = mt ? "M-Team" : "PanSou";
  const dirty = !!(clear || value.trim() || (!mt && (url.trim() !== config.url || noToken)));
  async function run(mode: "test" | "save") {
    setBusy(mode);
    setInfo(undefined);
    try {
      const input = mt
        ? { name: "mteam" as const, mteam: value, clear }
        : { name: "pansou" as const, url, token: value, clear, clearToken: noToken };
      const result = await sourceAction(mode, input);
      if (result.error) setInfo({ text: result.error, error: true });
      else if (result.config) {
        setConfig(result.config);
        setValue("");
        setUrl(result.config.url);
        setClear(false);
        setNoToken(false);
        setInfo({ text: clear ? "已清除配置" : "配置已保存" });
      } else if (result.message) setInfo({ text: result.message + (dirty ? "。当前为草稿，尚未保存。" : "") });
    } catch {
      setInfo({ text: "请求未完成，请检查网络后重试", error: true });
    } finally {
      setBusy(null);
    }
  }
  return (
    <fieldset
      aria-label={label}
      disabled={!!busy}
      onChange={() => setInfo(undefined)}
      className="flex min-w-0 flex-col gap-3 rounded-xl border bg-background/50 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium">{label}</h3>
        <span className="text-xs text-muted-foreground">
          {env ? "环境变量" : dirty ? "未保存" : saved ? "已配置" : "未配置"}
        </span>
      </div>
      {!mt && (
        <Input
          type="url"
          aria-label="PanSou 地址"
          value={url}
          disabled={env || clear}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://pan.example.com"
        />
      )}
      <Input
        type="password"
        autoComplete="new-password"
        aria-label={mt ? "M-Team API Key" : "PanSou Token"}
        disabled={env || clear || noToken}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={
          (mt ? config.mteam : config.token) ? "已保存，留空保留" : mt ? "M-Team API Key" : "Bearer Token（可选）"
        }
      />
      {!mt && !env && config.token && (
        <label className="text-xs">
          <input
            type="checkbox"
            disabled={clear}
            checked={noToken}
            onChange={(e) => setNoToken(e.target.checked)}
          />{" "}
          不使用令牌并移除原令牌
        </label>
      )}
      {saved && !env && (
        <label className="text-xs text-muted-foreground">
          <input type="checkbox" checked={clear} onChange={(e) => setClear(e.target.checked)} /> 清除{label}配置
        </label>
      )}
      <div className="mt-auto flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={clear || !(mt ? value.trim() || saved : url.trim())}
          onClick={() => run("test")}
        >
          {busy === "test" ? <Loader2 className="animate-spin" /> : <Plug />}测试 {label}
        </Button>
        {!env && (
          <Button
            size="sm"
            variant={clear ? "destructive" : "default"}
            disabled={!dirty}
            onClick={() => run("save")}
          >
            {busy === "save" ? <Loader2 className="animate-spin" /> : <Save />}
            {clear ? "确认清除" : "保存"} {label}
          </Button>
        )}
      </div>
      {info && (
        <p role="status" className={"text-xs " + (info.error ? "text-amber-300" : "text-primary")}>
          {info.text}
        </p>
      )}
    </fieldset>
  );
}

export function SourceSettings() {
  const [data, setData] = useState<Status | null>();
  useEffect(() => {
    let active = true;
    readSourceStatus()
      .then((r) => {
        if (active) setData(r);
      })
      .catch(() => {
        if (active) setData(null);
      });
    if (location.hash === "#sources") document.getElementById("sources")?.scrollIntoView();
    return () => {
      active = false;
    };
  }, []);
  return (
    <section id="sources" className="scroll-mt-5 space-y-4 rounded-xl border bg-card p-5 sm:p-6">
      <div className="flex justify-between gap-3">
        <h2 className="font-semibold">追剧监控来源</h2>
        <Link href="/admin/monitor" className="text-sm text-primary">
          查看监控 ↗
        </Link>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">
        可直接测试输入的配置，测试不会保存。密钥仅在服务端加密存储。修改 PanSou 地址时请重新填写令牌。
      </p>
      {!data ? (
        <p>{data === null ? "读取来源失败，请刷新" : "正在读取配置…"}</p>
      ) : data.locked ? (
        <p className="text-amber-300">无法解密，请检查部署密钥，原数据已保留。</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {(["mteam", "pansou"] as const).map((name) => (
            <Service key={name} name={name} initial={data} />
          ))}
        </div>
      )}
    </section>
  );
}
