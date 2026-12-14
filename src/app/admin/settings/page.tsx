"use client";

import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Save, Loader2, CloudUpload, Download, Upload, Plug } from "lucide-react";
import { toast } from "sonner";
import { getSiteConfig, setConfigValues } from "@/app/admin/_actions/media";
import {
  saveWebDAVConfig,
  testWebDAVConnection,
  backupToWebDAV,
  importData,
  exportData,
} from "@/app/admin/_actions/backup";

const configFields = [
  { key: "site_title", label: "站点名称", placeholder: "追剧清单", type: "text" },
  { key: "site_description", label: "站点描述", placeholder: "个人追剧/观影进度管理", type: "text" },
  { key: "items_per_page", label: "每页显示数量", placeholder: "20", type: "number" },
  { key: "default_play_url_template", label: "默认播放链接模板", placeholder: "https://example.com/play/{tmdb_id}", type: "text" },
];

export default function SettingsPage() {
  const [config, setConfig] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingDouban, setSavingDouban] = useState(false);

  // Backup state
  const [webdavUrl, setWebdavUrl] = useState("");
  const [webdavUsername, setWebdavUsername] = useState("");
  const [webdavPassword, setWebdavPassword] = useState("");
  const [lastBackupTime, setLastBackupTime] = useState<string | null>(null);
  const [savingWebDAV, setSavingWebDAV] = useState(false);
  const [testing, setTesting] = useState(false);
  const [backing, setBacking] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    async function load() {
      try {
        const data = await getSiteConfig();
        setConfig(data as Record<string, string>);
        setWebdavUrl(data.webdav_url || "");
        setWebdavUsername(data.webdav_username || "");
        setLastBackupTime(data.last_backup_time || null);
      } catch { toast.error("读取设置失败，请刷新重试"); }
      finally { setLoading(false); }
    }
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await setConfigValues(Object.fromEntries(configFields
        .filter(field => config[field.key] != null)
        .map(field => [field.key, config[field.key]])));
      toast.success("设置已保存");
    } catch {
      toast.error("保存失败");
    } finally {
      setSaving(false);
    }
  };

  const showDoubanRating = config.show_douban_rating !== "false";
  const autoMatch = config.auto_match_douban !== "false";
  const doubanSyncInCron = config.douban_sync_in_cron !== "false";
  const doubanSyncIntervalDays = config.douban_sync_interval_days || "7";
  const doubanProxyUrl = config.douban_proxy_url || "";

  const handleSaveDouban = async () => {
    setSavingDouban(true);
    try {
      await setConfigValues({
        show_douban_rating: String(showDoubanRating),
        auto_match_douban: String(autoMatch),
        douban_sync_in_cron: String(doubanSyncInCron),
        douban_sync_interval_days: doubanSyncIntervalDays,
        douban_proxy_url: doubanProxyUrl.trim(),
      });
      toast.success("豆瓣配置已保存");
    } catch {
      toast.error("保存失败");
    } finally {
      setSavingDouban(false);
    }
  };

  const handleSaveWebDAV = async () => {
    setSavingWebDAV(true);
    try {
      await saveWebDAVConfig({
        url: webdavUrl,
        username: webdavUsername,
        password: webdavPassword,
      });
      if (webdavPassword) setConfig(prev => ({ ...prev, webdav_password_configured: "true" }));
      setWebdavPassword("");
      toast.success("WebDAV 配置已保存");
    } catch {
      toast.error("保存失败");
    } finally {
      setSavingWebDAV(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    try {
      const result = await testWebDAVConnection();
      if (result.ok) {
        toast.success(result.message);
      } else {
        toast.error(result.message);
      }
    } catch {
      toast.error("测试连接失败");
    } finally {
      setTesting(false);
    }
  };

  const handleBackup = async () => {
    setBacking(true);
    try {
      const result = await backupToWebDAV();
      if (result.success) {
        toast.success(result.message);
        setLastBackupTime(new Date().toISOString());
      } else {
        toast.error(result.message);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "备份失败");
    } finally {
      setBacking(false);
    }
  };

  const handleExportLocal = async () => {
    setExporting(true);
    try {
      const data = await exportData();
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `watchlist-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("导出成功");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "导出失败");
    } finally {
      setExporting(false);
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const count = JSON.parse(text)?.tables?.media_items?.length;
      if (!count) { toast.error("备份无有效片单，已取消恢复"); return; }
      if (!window.confirm("将用备份中的 " + count + " 部影视替换当前片库、进度和评分历史。确认恢复？")) return;
      const result = await importData(text);
      toast.success(result.message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "导入失败");
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-32" />
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-20" />
          </CardHeader>
          <CardContent className="space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-9 w-full" />
              </div>
            ))}
            <Skeleton className="h-9 w-24" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-20" />
          </CardHeader>
          <CardContent className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-9 w-full" />
              </div>
            ))}
            <div className="flex gap-2">
              <Skeleton className="h-9 w-24" />
              <Skeleton className="h-9 w-24" />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-3">
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">系统设置</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">站点配置</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {configFields.map((field) => (
            <div key={field.key} className="space-y-2">
              <Label>{field.label}</Label>
              <Input
                type={field.type}
                value={config[field.key] || ""}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, [field.key]: e.target.value }))
                }
                placeholder={field.placeholder}
              />
            </div>
          ))}
          <Button onClick={handleSave} disabled={saving}>
            {saving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            保存设置
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">豆瓣配置</CardTitle>
          <Link href="/admin/monitor#sources" className="text-sm text-primary">配置 M-Team 与 PanSou 追剧监控 ↗</Link>
          {config.cron_configured === "false" && <p className="text-xs text-amber-400">请在部署设置中配置 CRON_SECRET，未配置时定时任务不会运行。</p>}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4 rounded-[6px] border border-border bg-background/60 p-3">
            <div className="space-y-0.5">
              <Label className="text-sm font-medium">前台显示豆瓣评分与链接</Label>
              <p className="text-xs text-muted-foreground">
                开启后会在片单和详情页显示可用的豆瓣信息。
              </p>
            </div>
            <Switch
              checked={showDoubanRating}
              onCheckedChange={(checked) =>
                setConfig((prev) => ({
                  ...prev,
                  show_douban_rating: checked ? "true" : "false",
                }))
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-[10px] border border-border bg-background/60 p-3">
            <div className="space-y-0.5">
              <Label className="text-sm font-medium">自动补齐豆瓣链接</Label>
              <p className="text-xs text-muted-foreground">
                添加影视时自动匹配，每日再检查最多 4 部缺链影视和 3 部多季剧。只补唯一匹配，保留已有链接。
              </p>
            </div>
            <Switch checked={autoMatch} aria-label="自动补齐豆瓣链接"
              onCheckedChange={value => setConfig(prev => ({ ...prev, auto_match_douban: String(value) }))} />
          </div>
          <div className="flex items-center justify-between gap-4 rounded-[10px] border border-border bg-background/60 p-3">
            <div className="space-y-0.5">
              <Label className="text-sm font-medium">定期更新豆瓣评分</Label>
              <p className="text-xs text-muted-foreground">
                每天最多检查 16 部到期的已关联影视，优先补齐评分和人数。服务暂不可用时暂停本轮请求，保留原评分。
              </p>
            </div>
            <Switch
              checked={doubanSyncInCron}
              onCheckedChange={(checked) =>
                setConfig((prev) => ({
                  ...prev,
                  douban_sync_in_cron: checked ? "true" : "false",
                }))
              }
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>豆瓣评分检测周期</Label>
              <Select
                value={doubanSyncIntervalDays}
                onValueChange={(value) =>
                  setConfig((prev) => ({ ...prev, douban_sync_interval_days: value }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="3">每 3 天复查一次</SelectItem>
                  <SelectItem value="7">每 7 天复查一次（推荐）</SelectItem>
                  <SelectItem value="14">每 14 天复查一次</SelectItem>
                  <SelectItem value="30">每 30 天复查一次</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>豆瓣抓取代理地址（可选）</Label>
              <Input
                type="text"
                value={doubanProxyUrl}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, douban_proxy_url: e.target.value }))
                }
                placeholder="https://your-proxy.example.com/?url={url}"
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            若部署在海外节点（如 Vercel）被豆瓣限制访问，可配置自建反代地址（支持 {`{url}`} 占位符或前缀拼接）。
          </p>

          <Button onClick={handleSaveDouban} disabled={savingDouban}>
            {savingDouban ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            保存豆瓣配置
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">数据备份</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>WebDAV 地址</Label>
            <Input
              type="text"
              value={webdavUrl}
              onChange={(e) => setWebdavUrl(e.target.value)}
              placeholder="https://dav.example.com/backup/"
            />
          </div>
          <div className="space-y-2">
            <Label>用户名</Label>
            <Input
              type="text"
              value={webdavUsername}
              onChange={(e) => setWebdavUsername(e.target.value)}
              placeholder="username"
            />
          </div>
          <div className="space-y-2">
            <Label>密码</Label>
            <Input
              type="password"
              value={webdavPassword}
              onChange={(e) => setWebdavPassword(e.target.value)}
              placeholder={config.webdav_password_configured === "true" ? "已设置，留空保留原密码" : "请输入 WebDAV 密码"}
            />
          </div>

          <div className="flex gap-2">
            <Button onClick={handleSaveWebDAV} disabled={savingWebDAV}>
              {savingWebDAV ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              保存配置
            </Button>
            <Button variant="outline" onClick={handleTestConnection} disabled={testing}>
              {testing ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Plug className="mr-2 h-4 w-4" />
              )}
              测试连接
            </Button>
          </div>

          <Separator />

          {lastBackupTime && (
            <p className="text-sm text-muted-foreground">
              上次备份时间：{new Date(lastBackupTime).toLocaleString("zh-CN")}
            </p>
          )}

          <div className="flex gap-2 flex-wrap">
            <Button onClick={handleBackup} disabled={backing}>
              {backing ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <CloudUpload className="mr-2 h-4 w-4" />
              )}
              备份到 WebDAV
            </Button>
            <Button variant="outline" onClick={handleExportLocal} disabled={exporting}>
              {exporting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              导出到本地
            </Button>
            <Button
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
            >
              {importing ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="mr-2 h-4 w-4" />
              )}
              导入数据
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={handleImport}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
