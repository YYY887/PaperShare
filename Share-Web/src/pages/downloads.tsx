import { useState, useEffect } from "react";
import { Skeleton } from "@heroui/react/skeleton";
import { motion } from "motion/react";
import { Download, Smartphone, Apple, ExternalLink } from "lucide-react";

import DefaultLayout from "@/layouts/default";
import api from "@/utils/api";

interface AppItem {
  id: number;
  name: string;
  description: string;
  platform: "ios" | "android";
  version: string;
  download_url: string;
  icon_url: string;
  screenshots: string[];
  download_count: number;
}

export default function DownloadsPage() {
  const [apps, setApps] = useState<AppItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"all" | "ios" | "android">("all");

  useEffect(() => {
    fetchApps();
  }, []);

  const fetchApps = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/app-downloads/");

      setApps(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const filtered =
    tab === "all" ? apps : apps.filter((a) => a.platform === tab);

  return (
    <DefaultLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">软件下载</h1>
          <p className="mt-1 text-sm text-default-500">
            分享一些好用的app，<span className="text-rose-500">提取密码均为 123456</span>
          </p>
        </div>

        {/* 平台切换 */}
        <div className="flex items-center gap-2">
          {(
            [
              { key: "all", label: "全部" },
              { key: "android", label: "Android" },
              { key: "ios", label: "iOS" },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              className={`rounded-full border px-4 py-1.5 text-[13px] font-medium transition-colors ${
                tab === t.key
                  ? "border-foreground/30 bg-foreground text-background"
                  : "border-[var(--border)] text-default-600 hover:bg-default-50 dark:hover:bg-default-100/20"
              }`}
              type="button"
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* 列表 */}
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="surface rounded-xl p-5">
                <div className="flex gap-4">
                  <Skeleton className="h-16 w-16 rounded-2xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-5 w-2/3 rounded" />
                    <Skeleton className="h-3 w-1/3 rounded" />
                    <Skeleton className="h-3 w-full rounded" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="surface flex flex-col items-center gap-2 rounded-xl py-16 text-center">
            <Download className="h-10 w-10 text-default-300" strokeWidth={1.5} />
            <p className="text-sm text-default-500">暂无可下载的应用</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((app, idx) => (
              <motion.div
                key={app.id}
                animate={{ opacity: 1, y: 0 }}
                initial={{ opacity: 0, y: 12 }}
                transition={{ duration: 0.3, delay: idx * 0.05 }}
              >
                <AppCard app={app} />
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </DefaultLayout>
  );
}

function AppCard({
  app,
}: {
  app: AppItem;
}) {
  const [zoomImg, setZoomImg] = useState<string | null>(null);
  const [showScreenshots, setShowScreenshots] = useState(false);

  return (
    <div className="surface overflow-hidden rounded-2xl border border-[var(--border)]">
      <div className="flex gap-5 p-5 sm:p-6">
        {app.icon_url ? (
          <img
            alt={app.name}
            className="h-20 w-20 flex-shrink-0 rounded-2xl object-cover shadow-md"
            src={app.icon_url}
          />
        ) : (
          <span className="flex h-20 w-20 flex-shrink-0 items-center justify-center rounded-2xl bg-default-100 text-default-500 dark:bg-default-100/40">
            {app.platform === "ios" ? (
              <Apple className="h-9 w-9" strokeWidth={1.5} />
            ) : (
              <Smartphone className="h-9 w-9" strokeWidth={1.5} />
            )}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <h3 className="text-lg font-semibold text-foreground">
              {app.name}
            </h3>
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                app.platform === "ios"
                  ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                  : "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"
              }`}
            >
              {app.platform === "ios" ? "iOS" : "Android"}
            </span>
          </div>
          {app.version && (
            <p className="mt-0.5 text-xs text-default-400">
              v{app.version}
            </p>
          )}
          <p className="mt-2 text-sm text-default-600">
            {app.description || "暂无描述"}
          </p>
          <div className="mt-4 flex items-center gap-3">
            <a
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
              href={app.download_url}
              rel="noopener noreferrer"
              target="_blank"
              onClick={() => {
                try { api.post(`/app-downloads/${app.id}/download-count`); } catch {}
              }}
            >
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} />
              下载
            </a>
            {app.screenshots.length > 0 && (
              <button
                className="text-xs text-primary hover:underline"
                type="button"
                onClick={() => setShowScreenshots(!showScreenshots)}
              >
                {showScreenshots ? "收起截图" : `查看截图 (${app.screenshots.length})`}
              </button>
            )}
            <span className="ml-auto text-xs tabular-nums text-default-400">
              {app.download_count} 次下载
            </span>
          </div>
        </div>
      </div>

      {/* 截图 - 点击展开 */}
      {showScreenshots && app.screenshots.length > 0 && (
        <div className="border-t border-[var(--border)] bg-default-50/50 px-5 py-4 dark:bg-default-100/10">
          <div className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {app.screenshots.map((url, i) => (
              <img
                key={i}
                alt={`${app.name} 截图 ${i + 1}`}
                className="h-80 w-auto flex-shrink-0 cursor-pointer rounded-xl border border-[var(--border)] object-cover shadow-sm transition-all hover:shadow-md hover:brightness-95"
                role="button"
                tabIndex={0}
                src={url}
                onClick={() => setZoomImg(url)}
                onKeyDown={(e) => { if (e.key === "Enter") setZoomImg(url); }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Lightbox 放大 */}
      {zoomImg && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 backdrop-blur-sm"
          role="dialog"
          onClick={() => setZoomImg(null)}
          onKeyDown={(e) => { if (e.key === "Escape") setZoomImg(null); }}
        >
          <button
            className="absolute right-5 top-5 text-2xl text-white/60 hover:text-white"
            onClick={() => setZoomImg(null)}
          >
            ✕
          </button>
          <img
            alt="截图放大"
            className="max-h-[90vh] max-w-[92vw] rounded-xl shadow-2xl"
            src={zoomImg}
          />
        </div>
      )}
    </div>
  );
}
