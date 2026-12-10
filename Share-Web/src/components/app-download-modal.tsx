import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import { Download, ExternalLink, Smartphone, X } from "lucide-react";

import { useAppReleases } from "@/hooks/use-app-releases";

interface AppDownloadModalProps {
  open: boolean;
  onClose: () => void;
}

export function AppDownloadModal({ open, onClose }: AppDownloadModalProps) {
  const releases = useAppReleases();

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 14 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 10 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl overflow-hidden rounded-[2rem] bg-white p-6 text-zinc-900 shadow-2xl sm:p-8 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <button
              type="button"
              aria-label="关闭客户端下载弹窗"
              onClick={onClose}
              className="absolute top-5 right-5 inline-flex h-9 w-9 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 transition hover:bg-zinc-200 hover:text-zinc-900 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold tracking-tight">
                  PaperShare 移动端客户端下载
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  手机扫码或直接下载 GitHub Release 安装包（Android APK / iOS IPA）
                </p>
              </div>
            </div>

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              {/* Android Card */}
              <div className="flex flex-col items-center rounded-3xl bg-zinc-50 p-5 text-center dark:bg-zinc-800/70">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-emerald-500/15 px-3 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    Android APK
                  </span>
                  {releases.android.version && (
                    <span className="font-mono text-[11px] text-zinc-400">
                      {releases.android.version}
                    </span>
                  )}
                </div>

                <div className="mt-4 rounded-2xl bg-white p-3 shadow-sm">
                  <QRCodeSVG
                    value={releases.android.download_url}
                    size={136}
                    level="M"
                  />
                </div>
                <p className="mt-2.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  安卓手机扫码直接获取安装包
                </p>

                <a
                  href={releases.android.download_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>下载 Android APK</span>
                </a>
              </div>

              {/* iOS Card */}
              <div className="flex flex-col items-center rounded-3xl bg-zinc-50 p-5 text-center dark:bg-zinc-800/70">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-sky-500/15 px-3 py-0.5 text-xs font-semibold text-sky-600 dark:text-sky-400">
                    iOS IPA
                  </span>
                  {releases.ios.version && (
                    <span className="font-mono text-[11px] text-zinc-400">
                      {releases.ios.version}
                    </span>
                  )}
                </div>

                <div className="mt-4 rounded-2xl bg-white p-3 shadow-sm">
                  <QRCodeSVG
                    value={releases.ios.download_url}
                    size={136}
                    level="M"
                  />
                </div>
                <p className="mt-2.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  未签名 IPA · 支持自签 / AltStore / TrollStore
                </p>

                <a
                  href={releases.ios.download_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-zinc-950 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>下载 iOS IPA</span>
                </a>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/70 pt-4 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <span>所有安装包均托管于 GitHub Releases 公开构建</span>
              <a
                href={releases.releases_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                <span>查看全部历史版本</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
