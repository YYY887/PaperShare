import { useEffect, useState } from "react";
import { ExternalLink, FileQuestion, RotateCw } from "lucide-react";

import api from "@/utils/api";
import { getFileExt } from "@/components/file-icon";

interface FilePreviewInlineProps {
  fileId?: number;
  fileName: string;
  fileType: string;
  fileUrl?: string;
  className?: string;
}

export function FilePreviewInline({
  fileId,
  fileName,
  fileType,
  fileUrl,
  className,
}: FilePreviewInlineProps) {
  const ext = getFileExt(fileType, fileName);
  const isImage = ["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext);
  const isText = ["txt", "md"].includes(ext);
  const supportsServerPreview = ["pdf", "doc", "docx"].includes(ext);
  const isWechat = /MicroMessenger/i.test(navigator.userAgent);

  const [blobUrl, setBlobUrl] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!supportsServerPreview || !fileId) return;

    let cancelled = false;
    let createdUrl = "";

    setLoading(true);
    setErrorMsg("");
    api
      .get(`/files/${fileId}/preview`, { responseType: "blob" })
      .then((resp) => {
        if (cancelled) return;
        const blob = new Blob([resp.data], { type: "application/pdf" });

        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        const detail =
          err?.response?.data?.detail || err?.message || "无法生成首页预览";

        setErrorMsg(typeof detail === "string" ? detail : "预览失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [fileId, supportsServerPreview, reloadKey]);

  const renderBody = () => {
    if (loading) {
      return (
        <div className="flex h-[55vh] items-center justify-center">
          <div className="flex flex-col items-center gap-2 text-default-500">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-default-200 border-t-foreground" />
            <p className="text-xs">正在生成首页预览...</p>
          </div>
        </div>
      );
    }

    if (supportsServerPreview && blobUrl) {
      return (
        <iframe
          className="block h-[65vh] w-full bg-white"
          src={`${blobUrl}#toolbar=0&navpanes=0&view=FitH`}
          title={`${fileName} 预览`}
        />
      );
    }

    if (supportsServerPreview && errorMsg) {
      return (
        <div className="flex h-[40vh] flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="text-sm font-medium text-foreground">预览生成失败</p>
          <p className="text-xs text-default-500">{errorMsg}</p>
          <button
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs text-default-600 transition-colors hover:border-foreground/30 hover:text-foreground"
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
          >
            <RotateCw className="h-3.5 w-3.5" strokeWidth={2} />
            重试
          </button>
        </div>
      );
    }

    if (isImage && fileUrl) {
      return (
        <div className="flex max-h-[70vh] items-center justify-center overflow-auto bg-default-50 p-4 dark:bg-default-100/20">
          <img
            alt={fileName}
            className="max-h-full max-w-full object-contain"
            src={fileUrl}
          />
        </div>
      );
    }

    if (isText && fileUrl) {
      return (
        <iframe
          className="block h-[65vh] w-full bg-white"
          src={fileUrl}
          title={`${fileName} 预览`}
        />
      );
    }

    return (
      <div className="flex h-[40vh] flex-col items-center justify-center gap-3 px-6 text-center">
        <FileQuestion className="h-8 w-8 text-default-400" strokeWidth={1.6} />
        <p className="text-sm font-medium text-foreground">暂不支持预览此格式</p>
        <p className="text-xs text-default-500">
          请下载后查看（支持 PDF、Word、图片、文本）
        </p>
      </div>
    );
  };

  // 微信浏览器不支持 iframe 预览 PDF
  if (isWechat && !isImage) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-3 rounded-xl border border-[var(--border)] bg-default-50 px-6 py-12 text-center dark:bg-default-100/20 ${className ?? ""}`}
      >
        <FileQuestion className="h-10 w-10 text-default-300" strokeWidth={1.5} />
        <p className="text-sm font-medium text-foreground">
          微信内无法预览文件
        </p>
        <p className="text-xs text-default-500">
          请点击右上角「...」选择「在浏览器中打开」查看预览
        </p>
      </div>
    );
  }

  return (
    <div
      className={`surface overflow-hidden rounded-2xl ${className ?? ""}`.trim()}
    >
      {/* 顶部红色提示条 */}
      <div className="flex items-center justify-between gap-3 border-b border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-600 dark:text-rose-400">
        <span className="flex items-center gap-2">
          <span className="text-base leading-none">⚠</span>
          仅展示首页预览，完整内容请下载查看
        </span>
        {blobUrl && (
          <button
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-300"
            type="button"
            onClick={() => window.open(blobUrl, "_blank")}
          >
            <ExternalLink className="h-3 w-3" strokeWidth={2} />
            新窗口
          </button>
        )}
      </div>
      {renderBody()}
    </div>
  );
}
