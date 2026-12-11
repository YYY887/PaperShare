import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  RotateCcw,
  Share2,
  Wifi,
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
  if (typeof document === "undefined") return null;

  const progress =
    phase === "completed"
      ? 100
      : totalBytes > 0
        ? Math.min(99, Math.max(2, Math.round((loadedBytes / totalBytes) * 100)))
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
    toastSuccess("已触发保存", fileName);
  };

  const handleShareFile = async () => {
    if (!blob) return;
    const mimeType =
      blob.type && blob.type !== "application/octet-stream"
        ? blob.type
        : inferMimeType(fileName, fileType);
    const shareFile = new File([blob], fileName, { type: mimeType });

    try {
      if (
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [shareFile] })
      ) {
        await navigator.share({
          files: [shareFile],
          title: fileName,
        });
        return;
      }

      if (typeof navigator.share === "function") {
        await navigator.share({
          title: fileName,
          text: `PaperShare 学习资料：${fileName}`,
          url: window.location.href,
        });
        return;
      }

      await navigator.clipboard.writeText(downloadUrl || window.location.href);
      toastSuccess("已复制分享链接", "当前浏览器不支持系统文件分享，可点击「保存文件」下载到本地");
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      toastError(err, "分享失败，请尝试点击「保存文件」");
    }
  };

  const handleCopyLink = async () => {
    if (!downloadUrl) return;
    try {
      await navigator.clipboard.writeText(downloadUrl);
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
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 8 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 text-[var(--fg)] shadow-2xl"
          >
            <button
              type="button"
              aria-label="关闭下载弹窗"
              onClick={onClose}
              className="absolute top-4 right-4 inline-flex h-8 w-8 items-center justify-center rounded-full bg-default-100 text-default-500 transition hover:bg-default-200 hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>

            {phase === "connecting" && (
              <div className="py-2 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-500">
                  <Wifi className="h-6 w-6 animate-pulse" />
                </div>
                <h3 className="text-base font-bold">正在连接服务器...</h3>
                <p className="mt-1 text-xs text-default-500">
                  正在校验权限并准备资料传输通道
                </p>
                <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-default-100">
                  <div className="h-full w-1/3 animate-[pulse_1.2s_ease-in-out_infinite] rounded-full bg-sky-500" />
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-5 rounded-xl border border-[var(--border)] px-4 py-1.5 text-xs font-medium text-default-600 transition hover:bg-default-100"
                >
                  取消
                </button>
              </div>
            )}

            {phase === "downloading" && (
              <div className="py-2 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-500">
                  <Loader2 className="h-6 w-6 animate-spin" />
                </div>
                <h3 className="text-base font-bold">
                  正在下载{progress !== null ? ` (${progress}%)` : "..."}
                </h3>
                <p className="mt-1 truncate px-4 text-xs text-default-500">
                  {fileName}
                </p>

                <div className="mt-5 h-2.5 w-full overflow-hidden rounded-full bg-default-100">
                  {progress !== null ? (
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 transition-[width] duration-200"
                      style={{ width: `${progress}%` }}
                    />
                  ) : (
                    <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-sky-500 to-indigo-500" />
                  )}
                </div>

                <div className="mt-2.5 flex items-center justify-between text-[11px] text-default-500">
                  <span>已传输 {formatFileSize(loadedBytes)}</span>
                  <span>
                    {totalBytes > 0 ? `总大小 ${formatFileSize(totalBytes)}` : "流式传输中"}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="mt-5 rounded-xl border border-[var(--border)] px-4 py-1.5 text-xs font-medium text-default-600 transition hover:bg-default-100"
                >
                  取消下载
                </button>
              </div>
            )}

            {phase === "completed" && (
              <div className="py-1">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">下载完成</h3>
                    <p className="text-xs text-default-500">
                      点击下方文件即可保存或转发分享
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSaveFile}
                  className="mt-4 flex w-full items-center gap-3 rounded-2xl border border-[var(--border)] bg-default-50/70 p-3.5 text-left transition hover:border-sky-500/40 hover:bg-default-100/70 dark:bg-default-100/10"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--card)] shadow-sm">
                    <FileIcon fileName={fileName} fileType={fileType} size={28} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {fileName}
                    </p>
                    <p className="mt-0.5 text-xs text-default-500">
                      {displaySize > 0 ? formatFileSize(displaySize) : "已就绪"} · 点击立即保存
                    </p>
                  </div>
                  <Download className="h-4 w-4 shrink-0 text-sky-500" />
                </button>

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleSaveFile}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-foreground px-4 py-2.5 text-xs font-semibold text-background transition hover:opacity-90"
                  >
                    <Download className="h-4 w-4" />
                    保存文件
                  </button>
                  <button
                    type="button"
                    onClick={handleShareFile}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-default-100/70 px-4 py-2.5 text-xs font-semibold text-foreground transition hover:bg-default-200/70"
                  >
                    <Share2 className="h-4 w-4" />
                    分享 / 转存
                  </button>
                </div>

                {downloadUrl && (
                  <div className="mt-3 flex justify-center">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex items-center gap-1 text-[11px] text-default-500 transition hover:text-foreground"
                    >
                      <Copy className="h-3 w-3" />
                      复制直链备用
                    </button>
                  </div>
                )}
              </div>
            )}

            {phase === "error" && (
              <div className="py-2 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-500">
                  <AlertCircle className="h-6 w-6" />
                </div>
                <h3 className="text-base font-bold">下载失败</h3>
                <p className="mt-1 text-xs text-default-500">
                  {errorMessage || "网络异常或暂无下载权限，请稍后重试"}
                </p>
                <div className="mt-5 flex justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-medium text-default-600 transition hover:bg-default-100"
                  >
                    关闭
                  </button>
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-foreground px-4 py-2 text-xs font-semibold text-background transition hover:opacity-90"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    重新下载
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
