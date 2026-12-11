import { useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, Download, RotateCcw, Share2, X } from "lucide-react";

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

function getFileBadgeStyle(fileName: string, fileType?: string) {
  const ext = (fileName.split(".").pop() || fileType || "FILE").toUpperCase().slice(0, 4);
  const key = ext.toLowerCase();
  if (key === "pdf") {
    return { label: ".PDF", bg: "#ff5c6f", fold: "#b93146" };
  }
  if (key === "doc" || key === "docx") {
    return { label: `.${ext}`, bg: "#4e8df5", fold: "#2958ab" };
  }
  if (key === "ppt" || key === "pptx") {
    return { label: `.${ext}`, bg: "#ff8a4c", fold: "#b9501b" };
  }
  if (key === "xls" || key === "xlsx") {
    return { label: `.${ext}`, bg: "#2ecc8f", fold: "#18885c" };
  }
  if (key === "zip" || key === "rar" || key === "7z") {
    return { label: `.${ext}`, bg: "#f5b041", fold: "#ad7316" };
  }
  return { label: `.${ext}`, bg: "#7c6ff6", fold: "#4c41b5" };
}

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

  const badge = getFileBadgeStyle(fileName, fileType);
  const progress =
    phase === "completed"
      ? 100
      : totalBytes > 0
        ? Math.min(99, Math.max(4, Math.round((loadedBytes / totalBytes) * 100)))
        : null;

  const displaySize = blob?.size || totalBytes || loadedBytes;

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
      }
    }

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

    try {
      await navigator.clipboard.writeText(downloadUrl || window.location.href);
      toastSuccess("已复制分享链接", "当前浏览器限制了系统直接分享，可点击「保存」下载到本地");
    } catch {
      toastError({ message: "当前环境不支持系统分享，请点击「保存」直接下载" });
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
      toastError({ message: "复制失败，请直接点击保存" });
    }
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-zinc-950/35 p-4 backdrop-blur-sm dark:bg-black/55"
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[420px] overflow-hidden rounded-2xl border border-zinc-200/90 bg-white/95 p-5 text-zinc-900 shadow-[0_24px_65px_-14px_rgba(15,23,42,0.2)] backdrop-blur-xl dark:border-[#4c628a]/70 dark:bg-[#324567]/95 dark:text-white dark:shadow-[0_22px_55px_-12px_rgba(15,23,42,0.6)]"
          >
            {/* 头部：我的下载 + 状态 + 关闭 */}
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="text-[17px] font-bold tracking-tight text-zinc-900 dark:text-white">
                  我的下载
                </h3>
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-white/10 dark:text-[#cbd8f0]">
                  {phase === "connecting" && "连接中"}
                  {phase === "downloading" &&
                    (progress !== null ? `${progress}%` : "传输中")}
                  {phase === "completed" && "已完成"}
                  {phase === "error" && "失败"}
                </span>
              </div>
              <button
                type="button"
                aria-label="关闭下载卡片"
                onClick={onClose}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 active:scale-95 dark:text-[#b7c7e4] dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 下载条目 */}
            <div className="flex items-start gap-3.5">
              {/* 折角文件类型徽章 */}
              <motion.button
                type="button"
                whileHover={phase === "completed" ? { scale: 1.04 } : undefined}
                whileTap={phase === "completed" ? { scale: 0.96 } : undefined}
                onClick={phase === "completed" ? handleSaveFile : undefined}
                disabled={phase !== "completed"}
                className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl shadow-md disabled:cursor-default"
                style={{ backgroundColor: badge.bg }}
                title={phase === "completed" ? "点击保存文件" : fileName}
              >
                {/* 右上角折角：亮色适配白底、暗色适配深蓝灰底 */}
                <span
                  className="pointer-events-none absolute top-0 right-0 h-0 w-0 border-t-[14px] border-l-[14px] border-t-white border-l-transparent dark:border-t-[#324567]"
                />
                <span
                  className="pointer-events-none absolute top-0 right-0 h-0 w-0 border-b-[14px] border-r-[14px] border-r-transparent"
                  style={{ borderBottomColor: badge.fold }}
                />
                <span className="mt-1 text-[11px] font-extrabold tracking-tight text-white">
                  {badge.label}
                </span>
              </motion.button>

              {/* 右侧文件名 + 进度条 + 状态操作行 */}
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="truncate text-[14px] font-semibold text-zinc-900 dark:text-white">
                  {fileName}
                </p>

                {/* 进度条轨道 */}
                <div className="relative mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200/90 dark:bg-[#5b7198]">
                  {phase === "connecting" && (
                    <motion.div
                      animate={{ x: ["-45%", "135%"] }}
                      transition={{
                        duration: 1.15,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                      className="h-full w-2/5 rounded-full bg-sky-500 dark:bg-[#52f2e8]"
                    />
                  )}

                  {phase === "downloading" &&
                    (progress !== null ? (
                      <motion.div
                        animate={{ width: `${progress}%` }}
                        transition={{ duration: 0.2, ease: "easeOut" }}
                        className="h-full rounded-full bg-sky-500 dark:bg-[#52f2e8]"
                      />
                    ) : (
                      <motion.div
                        animate={{ x: ["-45%", "135%"] }}
                        transition={{
                          duration: 1.15,
                          repeat: Infinity,
                          ease: "easeInOut",
                        }}
                        className="h-full w-2/5 rounded-full bg-sky-500 dark:bg-[#52f2e8]"
                      />
                    ))}

                  {phase === "completed" && (
                    <motion.div
                      initial={{ width: "85%" }}
                      animate={{ width: "100%" }}
                      transition={{ duration: 0.25 }}
                      className="h-full rounded-full bg-emerald-500 dark:bg-[#4ef2b8]"
                    />
                  )}

                  {phase === "error" && (
                    <div className="h-full w-full rounded-full bg-rose-500/80 dark:bg-[#ff6b7d]/75" />
                  )}
                </div>

                {/* 底部信息与动作 */}
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="font-medium tabular-nums text-zinc-500 dark:text-[#d6e1f5]">
                    {phase === "connecting" && "正在连接服务器..."}
                    {phase === "downloading" &&
                      (totalBytes > 0
                        ? `${formatFileSize(loadedBytes)} / ${formatFileSize(totalBytes)}`
                        : `已传输 ${formatFileSize(loadedBytes)}`)}
                    {phase === "completed" &&
                      (displaySize > 0 ? formatFileSize(displaySize) : "已就绪")}
                    {phase === "error" && (errorMessage || "下载失败")}
                  </span>

                  <div className="flex items-center gap-2.5">
                    {(phase === "connecting" || phase === "downloading") && (
                      <button
                        type="button"
                        onClick={onClose}
                        className="font-semibold text-zinc-600 transition hover:text-zinc-900 dark:text-white/90 dark:hover:text-white"
                      >
                        取消
                      </button>
                    )}

                    {phase === "completed" && (
                      <>
                        <button
                          type="button"
                          onClick={handleSaveFile}
                          className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-zinc-800 active:scale-95 dark:bg-[#52f2e8] dark:text-[#15253d] dark:hover:brightness-105"
                        >
                          <Download className="h-3 w-3" />
                          保存
                        </button>
                        <button
                          type="button"
                          onClick={handleShareFile}
                          className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition hover:bg-zinc-200 active:scale-95 dark:bg-white/15 dark:text-white dark:hover:bg-white/25"
                        >
                          <Share2 className="h-3 w-3" />
                          分享
                        </button>
                        {downloadUrl && (
                          <button
                            type="button"
                            onClick={handleCopyLink}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 transition hover:text-zinc-700 dark:text-[#cbd8f0] dark:hover:text-white"
                            title="复制直链"
                          >
                            {copied ? (
                              <Check className="h-3.5 w-3.5 text-emerald-500 dark:text-[#4ef2b8]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </>
                    )}

                    {phase === "error" && (
                      <button
                        type="button"
                        onClick={onRetry}
                        className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-800 transition hover:bg-zinc-200 dark:bg-white/15 dark:text-white dark:hover:bg-white/25"
                      >
                        <RotateCcw className="h-3 w-3" />
                        重试
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
