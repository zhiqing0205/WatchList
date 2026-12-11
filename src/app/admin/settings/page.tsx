"use client";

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
import { getSiteConfig, setConfigValue } from "@/app/admin/_actions/media";
import {
  saveWebDAVConfig,
  getBackupInfo,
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
      const [data, backupInfo] = await Promise.all([
        getSiteConfig(),
        getBackupInfo(),
      ]);
      setConfig(data as Record<string, string>);
      setWebdavUrl(backupInfo.webdavUrl);
      setWebdavUsername(backupInfo.webdavUsername);
      setWebdavPassword(backupInfo.webdavPassword);
      setLastBackupTime(backupInfo.lastBackupTime);
      setLoading(false);
    }
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      for (const field of configFields) {
        const value = config[field.key];
        if (value !== undefined && value !== null) {
          await setConfigValue(field.key, value);
        }
      }
      toast.success("设置已保存");
    } catch {
      toast.error("保存失败");
    } finally {
      setSaving(false);
    }
  };

  const showDoubanRating = config.show_douban_rating !== "false";
  const doubanSyncInCron = config.douban_sync_in_cron !== "false";
  const doubanSyncIntervalDays = config.douban_sync_interval_days || "7";
  const doubanProxyUrl = config.douban_proxy_url || "";

  const handleSaveDouban = async () => {
    setSavingDouban(true);
    try {
      await setConfigValue(
        "show_douban_rating",
        showDoubanRating ? "true" : "false"
      );
      await setConfigValue(
        "douban_sync_in_cron",
        doubanSyncInCron ? "true" : "false"
      );
      await setConfigValue("douban_sync_interval_days", doubanSyncIntervalDays);
      await setConfigValue("douban_proxy_url", doubanProxyUrl.trim());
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
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4 rounded-[6px] border border-border bg-background/60 p-3">
            <div className="space-y-0.5">
              <Label className="text-sm font-medium">前台显示豆瓣评分与链接</Label>
              <p className="text-xs text-muted-foreground">
                开启后，首页卡片、悬停预览及详情页会同时展示豆瓣评分和 TMDB 评分（有值即显示）。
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
              <Label className="text-sm font-medium">每日定时任务轮询豆瓣评分（防反爬模式）</Label>
              <p className="text-xs text-muted-foreground">
                每次定时任务最多按间隔周期抽检 8 部最久未更新的绑定条目，自动带随机延迟并在连续失败 2 次时触发熔断。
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
              placeholder="password"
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
