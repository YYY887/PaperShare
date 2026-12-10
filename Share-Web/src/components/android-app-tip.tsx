import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Download, Smartphone, X } from "lucide-react";

import { useAppReleases } from "@/hooks/use-app-releases";

const STORAGE_KEY = "papershare_android_app_tip_dismissed";

export function AndroidAppTip() {
  const [visible, setVisible] = useState(false);
  const releases = useAppReleases();

  useEffect(() => {
    const ua = navigator.userAgent || "";
    const isAndroid = /Android/i.test(ua);
    const isWechat = /MicroMessenger/i.test(ua);
    const dismissed = sessionStorage.getItem(STORAGE_KEY) === "1";
    if (isAndroid && !isWechat && !dismissed) {
      setVisible(true);
    }
  }, []);

  const handleClose = () => {
    sessionStorage.setItem(STORAGE_KEY, "1");
    setVisible(false);
  };

  const downloadHref = releases.android.download_url || releases.releases_url;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          transition={{ type: "spring", stiffness: 320, damping: 28 }}
          className="fixed inset-x-4 bottom-20 z-50 mx-auto max-w-md sm:bottom-6"
        >
          <div className="relative overflow-hidden rounded-3xl border border-emerald-500/20 bg-white/95 p-4 shadow-[0_20px_60px_-15px_rgba(16,185,129,0.28)] backdrop-blur-xl dark:bg-zinc-900/95">
            <button
              type="button"
              aria-label="关闭安卓客户端提示"
              onClick={handleClose}
              className="absolute top-3 right-3 inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-start gap-3.5 pr-6">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <Smartphone className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-zinc-900 dark:text-white">
                  下载 PaperShare 安卓客户端
                </div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  检测到你正在使用 Android 手机，安装专属 App 浏览试卷、预览封面与下载资料更顺滑。
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <a
                    href={downloadHref}
                    target="_blank"
                    rel="noreferrer"
                    onClick={handleClose}
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {releases.android.version
                        ? `下载 APK (${releases.android.version})`
                        : "前往下载 APK"}
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="rounded-full px-3 py-1.5 text-xs font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  >
                    继续网页浏览
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
