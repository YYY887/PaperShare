import { useEffect, useState } from "react";
import { Modal } from "@heroui/react/modal";
import { Button } from "@heroui/react/button";
import { Eye, Download, ExternalLink } from "lucide-react";

import api from "@/utils/api";

interface FilePreviewModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  fileId?: number;
  fileName: string;
  fileType: string;
  fileUrl?: string;
  onDownload?: () => void;
}

const MIME_TO_EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    "pptx",
  "text/plain": "txt",
  "text/markdown": "md",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "application/zip": "zip",
  "application/x-rar-compressed": "rar",
  "application/x-rar": "rar",
};

function normalizeExt(fileType: string, fileName?: string): string {
  const lower = (fileType || "").toLowerCase().trim();

  if (lower && !lower.includes("/")) return lower.replace(/^\./, "");
  if (MIME_TO_EXT[lower]) return MIME_TO_EXT[lower];
  if (fileName) {
    const m = fileName.match(/\.([a-z0-9]+)$/i);

    if (m) return m[1].toLowerCase();
  }

  return lower;
}

export function FilePreviewModal({
  isOpen,
  onOpenChange,
  fileId,
  fileName,
  fileType,
  fileUrl,
  onDownload,
}: FilePreviewModalProps) {
  const ext = normalizeExt(fileType, fileName);
  const isImage = ["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext);
  const isText = ["txt", "md"].includes(ext);
  const supportsServerPreview = ["pdf", "doc", "docx"].includes(ext);

  const [blobUrl, setBlobUrl] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  useEffect(() => {
    if (!isOpen) {
      // 关闭时释放
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
        setBlobUrl("");
      }
      setErrorMsg("");

      return;
    }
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
          err?.response?.data?.detail ||
          err?.message ||
          "无法生成首页预览";

        setErrorMsg(typeof detail === "string" ? detail : "预览失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, fileId, supportsServerPreview]);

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
        <div className="flex h-[40vh] flex-col items-center justify-center gap-2 px-6 text-center">
          <p className="text-sm font-medium text-foreground">预览生成失败</p>
          <p className="text-xs text-default-500">{errorMsg}</p>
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
      <div className="flex h-[40vh] flex-col items-center justify-center gap-2 px-6 text-center">
        <p className="text-sm font-medium text-foreground">暂不支持预览此格式</p>
        <p className="text-xs text-default-500">
          请下载后查看（支持 PDF、Word、图片、文本）
        </p>
      </div>
    );
  };

  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Backdrop>
        <Modal.Container placement="center" scroll="inside" size="lg">
          <Modal.Dialog
            aria-label={`${fileName} 预览`}
            className="w-[min(960px,95vw)] max-w-none"
          >
            <Modal.Header className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
              <div className="flex min-w-0 items-center gap-2">
                <Eye
                  className="h-4 w-4 flex-shrink-0 text-default-500"
                  strokeWidth={2}
                />
                <Modal.Heading className="truncate text-sm font-semibold">
                  {fileName}
                </Modal.Heading>
              </div>
              <span className="rounded-md bg-default-100 px-1.5 py-0.5 text-[10px] uppercase text-default-600 dark:bg-default-100/40">
                {ext || "file"}
              </span>
            </Modal.Header>

            <Modal.Body className="p-0">
              <div className="flex items-center gap-2 border-b border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-600 dark:text-rose-400">
                <span className="text-base">⚠</span>
                <span>仅展示首页预览，完整内容请下载查看</span>
              </div>
              {renderBody()}
            </Modal.Body>

            <Modal.Footer className="flex justify-end gap-2 border-t border-[var(--border)] pt-3">
              <Button
                size="sm"
                variant="outline"
                onPress={() => onOpenChange(false)}
              >
                取消
              </Button>
              {blobUrl && (
                <Button
                  size="sm"
                  variant="outline"
                  onPress={() => window.open(blobUrl, "_blank")}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} />
                    新窗口打开
                  </span>
                </Button>
              )}
              {onDownload && (
                <Button size="sm" variant="primary" onPress={onDownload}>
                  <span className="inline-flex items-center gap-1.5">
                    <Download className="h-3.5 w-3.5" strokeWidth={2} />
                    下载完整版
                  </span>
                </Button>
              )}
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
