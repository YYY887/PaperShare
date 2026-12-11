import { useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  Check,
  CloudDownload,
  Copy,
  Download,
  RotateCcw,
  Share2,
  X,
} from "lucide-react";

import { FileIcon } from "@/components/file-icon";
import { formatFileSize } from "@/utils/format";
import { toastError, toastSuccess } from "@/utils/toast";

export type DownloadPhase = "connecting" | "downloading" | "completed" | "error";

interface FileDownloadModalProps {
  open: boolean;
  phase: DownloadPhase;
  fileName: string;
  fileType?: string;
  totalBytes: number;
  loadedBytes: number;
  blobUrl: string | null;
  blob: Blob | null;
  downloadUrl: string | null;
  errorMessage?: string;
  onClose: () => void;
  onRetry: () => void;
}

function inferMimeType(fileName: string, fallbackType?: string): string {
  const ext = (fileName.split(".").pop() || fallbackType || "").toLowerCase();
  const map: Record<string, string> = {
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    zip: "application/zip",
    rar: "application/vnd.rar",
    "7z": "application/x-7z-compressed",
    txt: "text/plain;charset=utf-8",
    md: "text/markdown;charset=utf-8",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
  };
  return map[ext] || "application/octet-stream";
}

const STEPS = [
  { key: "connecting", label: "建立连接" },
  { key: "downloading", label: "传输文件" },
  { key: "completed", label: "准备就绪" },
] as const;

export function FileDownloadModal({
  open,
  phase,
  fileName,
  fileType,
  totalBytes,
  loadedBytes,
  blobUrl,
  blob,
  downloadUrl,
  errorMessage,
  onClose,
  onRetry,
}: FileDownloadModalProps) {
  const [copied, setCopied] = useState(false);

  if (typeof document === "undefined") return null;

  const progress =
    phase === "completed"
      ? 100
      : totalBytes > 0
        ? Math.min(99, Math.max(2, Math.round((loadedBytes / totalBytes) * 100)))
        : null;

  const displaySize = blob?.size || totalBytes || loadedBytes;
  const activeStepIdx =
    phase === "connecting" ? 0 : phase === "downloading" ? 1 : phase === "completed" ? 2 : -1;

  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    progress !== null
      ? ringCircumference - (progress / 100) * ringCircumference
      : ringCircumference * 0.72;

  const handleSaveFile = () => {
    if (!blobUrl) return;
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toastSuccess("已开始保存文件", fileName);
  };

  const handleShareFile = async () => {
    if (!blob) return;
    const mimeType =
      blob.type && blob.type !== "application/octet-stream"
        ? blob.type
        : inferMimeType(fileName, fileType);
    const shareFile = new File([blob], fileName, { type: mimeType });

    // 1. 优先尝试系统原生文件分享
    if (
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [shareFile] })
    ) {
      try {
        await navigator.share({
          files: [shareFile],
          title: fileName,
        });
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") return;
        // 部分浏览器对 docx/pdf 等文件类型会抛出 NotAllowedError，继续降级为链接分享
      }
    }

    // 2. 降级为系统链接分享
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: fileName,
          text: `PaperShare 学习资料：${fileName}`,
          url: window.location.href,
        });
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") return;
      }
    }

    // 3. 最终降级为复制链接，并引导直接保存文件
    try {
      await navigator.clipboard.writeText(downloadUrl || window.location.href);
      toastSuccess("已复制分享链接", "当前浏览器限制了系统直接分享，可点击「保存文件」下载到本地");
    } catch {
      toastError({ message: "当前环境不支持系统分享，请点击「保存文件」直接保存" });
    }
  };

  const handleCopyLink = async () => {
    if (!downloadUrl) return;
    try {
      await navigator.clipboard.writeText(downloadUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      toastSuccess("下载直链已复制");
    } catch {
      toastError({ message: "复制失败，请手动保存文件" });
    }
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
          className="fixed inset-0 z-[95] flex items-end justify-center bg-zinc-950/55 p-3 backdrop-blur-md sm:items-center sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[420px] overflow-hidden rounded-[28px] border border-zinc-200/80 bg-gradient-to-b from-white via-white to-zinc-50/95 p-6 text-zinc-900 shadow-[0_24px_80px_-16px_rgba(0,0,0,0.28)] dark:border-zinc-800 dark:from-zinc-900 dark:via-zinc-900 dark:to-zinc-950 dark:text-zinc-100"
          >
            {/* 顶部微光边线 */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-zinc-300/80 to-transparent dark:via-white/15" />

            {/* 顶部进度步骤条 + 关闭按钮 */}
            <div className="mb-6 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-zinc-100/75 px-2.5 py-1 dark:border-zinc-800 dark:bg-zinc-800/70">
                {STEPS.map((step, idx) => {
                  const isDone = activeStepIdx > idx;
                  const isActive = activeStepIdx === idx;
                  return (
                    <div key={step.key} className="flex items-center gap-1.5">
                      {idx > 0 && (
                        <span
                          className={`h-px w-3 transition-colors duration-300 ${
                            isDone || isActive
                              ? "bg-zinc-900 dark:bg-zinc-200"
                              : "bg-zinc-300 dark:bg-zinc-700"
                          }`}
                        />
                      )}
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium">
                        <span
                          className={`h-1.5 w-1.5 rounded-full transition-all duration-300 ${
                            isDone
                              ? "bg-emerald-500"
                              : isActive
                                ? "scale-125 bg-zinc-900 dark:bg-white"
                                : "bg-zinc-300 dark:bg-zinc-600"
                          }`}
                        />
                        <span
                          className={
                            isActive || isDone
                              ? "text-zinc-900 dark:text-zinc-100"
                              : "text-zinc-400 dark:text-zinc-500"
                          }
                        >
                          {step.label}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                aria-label="关闭下载弹窗"
                onClick={onClose}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-200/80 bg-white text-zinc-500 shadow-xs transition hover:bg-zinc-100 hover:text-zinc-900 active:scale-95 dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <AnimatePresence mode="wait">
              {phase === "connecting" && (
                <motion.div
                  key="connecting"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="py-2 text-center"
                >
                  {/* 雷达波纹连接动效 */}
                  <div className="relative mx-auto mb-5 flex h-20 w-20 items-center justify-center">
                    <motion.span
                      animate={{ scale: [0.8, 1.55], opacity: [0.45, 0] }}
                      transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
                      className="absolute inset-0 rounded-full border border-zinc-400/50 dark:border-zinc-500/50"
                    />
                    <motion.span
                      animate={{ scale: [0.8, 1.55], opacity: [0.45, 0] }}
                      transition={{
                        duration: 1.8,
                        repeat: Infinity,
                        ease: "easeOut",
                        delay: 0.9,
                      }}
                      className="absolute inset-0 rounded-full border border-zinc-400/50 dark:border-zinc-500/50"
                    />
                    <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-200/90 bg-white shadow-md dark:border-zinc-700 dark:bg-zinc-800">
                      <CloudDownload className="h-6 w-6 text-zinc-800 dark:text-zinc-100" />
                    </div>
                  </div>

                  <h3 className="text-base font-semibold tracking-tight">
                    正在连接传输通道
                  </h3>
                  <p className="mt-1 truncate px-4 text-xs text-zinc-500 dark:text-zinc-400">
                    {fileName}
                  </p>

                  {/* 连续滑移光束条 */}
                  <div className="relative mt-5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200/80 dark:bg-zinc-800">
                    <motion.div
                      animate={{ x: ["-45%", "135%"] }}
                      transition={{ duration: 1.25, repeat: Infinity, ease: "easeInOut" }}
                      className="h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-zinc-900 to-transparent dark:via-zinc-100"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    className="mt-6 inline-flex h-9 items-center justify-center rounded-xl border border-zinc-200 bg-white px-5 text-xs font-medium text-zinc-600 shadow-xs transition hover:bg-zinc-100 hover:text-zinc-900 active:scale-[0.98] dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    取消连接
                  </button>
                </motion.div>
              )}

              {phase === "downloading" && (
                <motion.div
                  key="downloading"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="py-1 text-center"
                >
                  {/* 环形进度指示器 + 文件图标 */}
                  <div className="relative mx-auto mb-4 flex h-24 w-24 items-center justify-center">
                    <svg className="h-24 w-24 -rotate-90" viewBox="0 0 80 80">
                      <circle
                        cx="40"
                        cy="40"
                        r={ringRadius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="4"
                        className="text-zinc-200/80 dark:text-zinc-800"
                      />
                      <motion.circle
                        cx="40"
                        cy="40"
                        r={ringRadius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        animate={
                          progress !== null
                            ? { strokeDashoffset: ringOffset }
                            : { strokeDashoffset: [ringCircumference * 0.75, ringCircumference * 0.25, ringCircumference * 0.75] }
                        }
                        transition={
                          progress !== null
                            ? { duration: 0.25, ease: "easeOut" }
                            : { duration: 1.4, repeat: Infinity, ease: "easeInOut" }
                        }
                        className="text-zinc-900 dark:text-zinc-100"
                      />
                    </svg>
                    <div className="absolute flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200/80 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-800">
                      <FileIcon fileName={fileName} fileType={fileType} size={28} />
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-2">
                    <h3 className="text-base font-semibold tracking-tight">正在下载资料</h3>
                    {progress !== null && (
                      <span className="rounded-md bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-white dark:bg-zinc-100 dark:text-zinc-900">
                        {progress}%
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate px-4 text-xs text-zinc-500 dark:text-zinc-400">
                    {fileName}
                  </p>

                  {/* 线性进度条 */}
                  <div className="relative mt-5 h-2 w-full overflow-hidden rounded-full bg-zinc-200/80 dark:bg-zinc-800">
                    {progress !== null ? (
                      <motion.div
                        animate={{ width: `${progress}%` }}
                        transition={{ duration: 0.2, ease: "easeOut" }}
                        className="relative h-full overflow-hidden rounded-full bg-zinc-900 dark:bg-zinc-100"
                      >
                        <motion.div
                          animate={{ x: ["-100%", "200%"] }}
                          transition={{ duration: 1.1, repeat: Infinity, ease: "linear" }}
                          className="h-full w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent dark:via-zinc-900/25"
                        />
                      </motion.div>
                    ) : (
                      <motion.div
                        animate={{ x: ["-45%", "135%"] }}
                        transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
                        className="h-full w-2/5 rounded-full bg-zinc-900 dark:bg-zinc-100"
                      />
                    )}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                    <span>已接收 {formatFileSize(loadedBytes)}</span>
                    <span>{totalBytes > 0 ? formatFileSize(totalBytes) : "流式传输"}</span>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    className="mt-5 inline-flex h-9 items-center justify-center rounded-xl border border-zinc-200 bg-white px-5 text-xs font-medium text-zinc-600 shadow-xs transition hover:bg-zinc-100 hover:text-zinc-900 active:scale-[0.98] dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    取消下载
                  </button>
                </motion.div>
              )}

              {phase === "completed" && (
                <motion.div
                  key="completed"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.24 }}
                >
                  <div className="flex items-center gap-3">
                    <motion.div
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: "spring", stiffness: 420, damping: 22 }}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/25 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                    >
                      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none">
                        <motion.path
                          d="M5 13l4 4L19 7"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.35, delay: 0.08, ease: "easeOut" }}
                        />
                      </svg>
                    </motion.div>
                    <div>
                      <h3 className="text-base font-semibold tracking-tight">资料已准备就绪</h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        可直接保存到本地，或调用系统分享转发
                      </p>
                    </div>
                  </div>

                  {/* 有质感的文件实体卡片 */}
                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={handleSaveFile}
                    className="group mt-4 flex w-full items-center gap-3.5 rounded-2xl border border-zinc-200/90 bg-zinc-100/70 p-3.5 text-left shadow-inner transition hover:border-zinc-300 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800/60 dark:hover:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-zinc-200/80 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
                      <FileIcon fileName={fileName} fileType={fileType} size={28} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {fileName}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        {displaySize > 0 ? formatFileSize(displaySize) : "文件已缓存"}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg border border-zinc-200/90 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 shadow-xs transition group-hover:border-zinc-300 group-hover:text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                      点击保存
                    </span>
                  </motion.button>

                  {/* 均衡的双操作按钮 */}
                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleSaveFile}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-zinc-900 px-4 text-xs font-semibold text-white shadow-md shadow-zinc-900/15 transition hover:bg-zinc-800 active:scale-[0.98] dark:bg-zinc-100 dark:text-zinc-900 dark:shadow-none dark:hover:bg-white"
                    >
                      <Download className="h-4 w-4" />
                      保存文件
                    </button>
                    <button
                      type="button"
                      onClick={handleShareFile}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-800 shadow-xs transition hover:border-zinc-300 hover:bg-zinc-50 active:scale-[0.98] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                    >
                      <Share2 className="h-4 w-4" />
                      分享 / 转存
                    </button>
                  </div>

                  {downloadUrl && (
                    <div className="mt-3.5 flex justify-center">
                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-500" />
                            <span>已复制直链</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>复制下载直链</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </motion.div>
              )}

              {phase === "error" && (
                <motion.div
                  key="error"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="py-2 text-center"
                >
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/20 bg-rose-500/10 text-rose-500">
                    <AlertCircle className="h-6 w-6" />
                  </div>
                  <h3 className="text-base font-semibold">下载未能完成</h3>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {errorMessage || "网络波动或暂无下载权限，请稍后重试"}
                  </p>
                  <div className="mt-5 flex justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={onClose}
                      className="inline-flex h-10 items-center justify-center rounded-xl border border-zinc-200 bg-white px-5 text-xs font-medium text-zinc-700 shadow-xs transition hover:bg-zinc-100 active:scale-[0.98] dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300"
                    >
                      关闭
                    </button>
                    <button
                      type="button"
                      onClick={onRetry}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-zinc-800 active:scale-[0.98] dark:bg-zinc-100 dark:text-zinc-900"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      重新下载
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
