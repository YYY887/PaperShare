import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Card } from "@heroui/react/card";
import { Button } from "@heroui/react/button";
import { Avatar } from "@heroui/react/avatar";
import { motion } from "motion/react";
import { ArrowLeft, ChevronDown, ChevronUp, Download, Heart, Sparkles } from "lucide-react";

import DefaultLayout from "@/layouts/default";
import api from "@/utils/api";
import { useAuth } from "@/contexts/AuthContext";
import { EmptyState, PageLoader } from "@/components/page-loader";
import { FilePreviewInline } from "@/components/file-preview-inline";
import { FileIcon, getDisplayFileName } from "@/components/file-icon";
import { toastError, toastSuccess } from "@/utils/toast";
import { avatarUrl, formatDateTime, formatFileSize } from "@/utils/format";

interface FileDetail {
  id: number;
  name: string;
  description: string;
  category: string;
  file_size: number;
  file_type: string;
  uploader_id: number;
  uploader_name: string;
  uploader_avatar: string;
  download_count: number;
  like_count: number;
  ai_summary?: string;
  created_at: string;
}

export default function FileDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [file, setFile] = useState<FileDetail | null>(null);
  const [liked, setLiked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [downloadCost, setDownloadCost] = useState<number | null>(null);
  const [hasDownloaded, setHasDownloaded] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    fetchFileDetail();
    fetchLikeStatus();
    fetchDownloadCost();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const fetchFileDetail = async () => {
    try {
      const { data } = await api.get(`/files/${id}`);

      setFile(data);
    } finally {
      setLoading(false);
    }
  };

  const fetchLikeStatus = async () => {
    if (!user) return;
    try {
      const { data } = await api.get(`/files/${id}/like`);

      setLiked(data.liked);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(e);
    }
  };

  const fetchDownloadCost = async () => {
    try {
      const { data } = await api.get("/admin/configs/public");

      if (typeof data?.download_cost === "number") {
        setDownloadCost(data.download_cost);
      }
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(e);
    }
  };

  const handleLike = async () => {
    if (!user) return navigate("/login");
    try {
      const { data } = await api.post(`/files/${id}/like`);

      setLiked(data.liked);
      if (file) setFile({ ...file, like_count: data.like_count });
    } catch (err) {
      toastError(err);
    }
  };

  const isWechat = /MicroMessenger/i.test(navigator.userAgent);

  const handleDownload = async () => {
    if (!user) return navigate("/login");
    if (isWechat) {
      toastError({ message: "请点击右上角「...」选择「在浏览器中打开」后下载" });

      return;
    }
    try {
      const { data } = await api.get(`/files/${id}/download`);

      // 直接跳转到下载链接（手机兼容性最好）
      window.location.href = data.download_url;

      // 同时复制链接到剪贴板作为备用
      try {
        await navigator.clipboard.writeText(data.download_url);
      } catch {
        /* 剪贴板不可用时忽略 */
      }

      if (data.is_new_download) {
        if (file) setFile({ ...file, download_count: file.download_count + 1 });
        setHasDownloaded(true);
        toastSuccess("下载链接已复制", "如未自动下载，请粘贴链接到浏览器打开");
        refreshUser();
      } else {
        setHasDownloaded(true);
        toastSuccess("下载链接已复制", "如未自动下载，请粘贴链接到浏览器打开");
      }
    } catch (err) {
      toastError(err, "下载失败");
    }
  };

  if (loading) {
    return (
      <DefaultLayout>
        <PageLoader />
      </DefaultLayout>
    );
  }

  if (!file) {
    return (
      <DefaultLayout>
        <Card className="surface">
          <EmptyState
            description="链接可能已失效或资料已被删除"
            title="资料不存在"
          />
        </Card>
      </DefaultLayout>
    );
  }

  const showCostHint =
    downloadCost !== null && downloadCost > 0 && !hasDownloaded;

  return (
    <DefaultLayout>
      <div className="mx-auto max-w-3xl pb-28 sm:pb-8">
        <button
          className="mb-4 inline-flex items-center gap-1.5 text-xs text-default-500 transition-colors hover:text-foreground"
          type="button"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
          返回
        </button>

        <motion.div
          animate={{ opacity: 1, y: 0 }}
          className="space-y-5"
          initial={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.3 }}
        >
          {/* Hero 资料卡 */}
          <div className="surface relative overflow-hidden rounded-2xl">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(60% 60% at 0% 0%, rgba(99,102,241,0.10), transparent 60%), radial-gradient(40% 40% at 100% 0%, rgba(168,85,247,0.08), transparent 60%)",
              }}
            />
            <div className="relative p-5 sm:p-6">
              <div className="flex items-start gap-4">
                <FileIcon
                  className="flex-shrink-0"
                  fileName={file.name}
                  fileType={file.file_type}
                  size={56}
                />
                <div className="min-w-0 flex-1">
                  <h1 className="break-words text-xl font-semibold leading-tight tracking-tight text-foreground sm:text-2xl">
                    {getDisplayFileName(file.name, file.file_type)}
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-default-100 px-2 py-0.5 font-medium text-default-700 dark:bg-default-100/40">
                      {file.category}
                    </span>
                    <span className="text-default-500 tabular-nums">
                      {formatFileSize(file.file_size)}
                    </span>
                    <span className="text-default-400">·</span>
                    <span className="text-default-500">
                      {formatDateTime(file.created_at)}
                    </span>
                  </div>
                </div>
              </div>

              {/* 上传者条 */}
              <div className="mt-5 flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2.5">
                <Avatar size="sm">
                  <Avatar.Image
                    alt={file.uploader_name}
                    src={avatarUrl(file.uploader_name, file.uploader_avatar)}
                  />
                  <Avatar.Fallback>
                    {file.uploader_name.slice(0, 1)}
                  </Avatar.Fallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {file.uploader_name}
                  </p>
                  <p className="text-[11px] text-default-500">资料贡献者</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-default-100 px-2 py-0.5 text-[11px] font-medium text-default-700 tabular-nums dark:bg-default-100/40">
                    <Download className="h-3 w-3" strokeWidth={2} />
                    {file.download_count}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-600 tabular-nums dark:text-rose-400">
                    <Heart className="h-3 w-3" strokeWidth={2} />
                    {file.like_count}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 描述 / AI 摘要 */}
          {(file.description || file.ai_summary) && (
            <div className="surface space-y-4 rounded-2xl p-5 sm:p-6">
              {file.description && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-default-500">
                    资料描述
                  </h3>
                  <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-default-700 dark:text-default-300">
                    {file.description}
                  </p>
                </div>
              )}

              {file.ai_summary && (
                <div className="rounded-xl border border-indigo-500/15 bg-indigo-500/5 p-4">
                  <h3 className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    <Sparkles className="h-3 w-3" strokeWidth={2.5} />
                    AI 摘要
                  </h3>
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-default-700 dark:text-default-300">
                    {file.ai_summary}
                  </p>
                </div>
              )}

              {showCostHint && (
                <p className="text-[11px] text-default-500">
                  下载将消耗
                  <span className="mx-0.5 font-semibold text-foreground tabular-nums">
                    {downloadCost}
                  </span>
                  积分；同一资料重复下载不再扣分
                </p>
              )}
            </div>
          )}

          {/* 内联预览 - 可折叠 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-default-500">
                首页预览
              </h3>
              <button
                aria-expanded={previewOpen}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-[11px] font-medium text-default-600 transition-colors hover:border-foreground/30 hover:text-foreground"
                type="button"
                onClick={() => setPreviewOpen((v) => !v)}
              >
                {previewOpen ? (
                  <>
                    <ChevronUp className="h-3 w-3" strokeWidth={2.5} />
                    收起预览
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3 w-3" strokeWidth={2.5} />
                    展开预览
                  </>
                )}
              </button>
            </div>
            {previewOpen && (
              <FilePreviewInline
                fileId={file.id}
                fileName={file.name}
                fileType={file.file_type}
              />
            )}
          </div>
        </motion.div>
      </div>

      {/* 底部操作栏：移动端 fixed，桌面端 sticky 浮岛 */}
      <div className="fixed inset-x-0 bottom-16 z-30 border-t border-[var(--border)] bg-[color-mix(in_oklab,var(--bg)_88%,transparent)] backdrop-blur-xl pb-[env(safe-area-inset-bottom)] sm:sticky sm:bottom-4 sm:mx-auto sm:mt-6 sm:max-w-3xl sm:rounded-2xl sm:border sm:bg-[var(--card)] sm:shadow-[var(--shadow-lg)]">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
          <Button
            className="flex-1"
            variant={liked ? "danger-soft" : "outline"}
            onPress={handleLike}
          >
            <span className="inline-flex items-center gap-1.5">
              <Heart
                className="h-4 w-4"
                fill={liked ? "currentColor" : "none"}
                strokeWidth={2}
              />
              {liked ? "已点赞" : "点赞"}
            </span>
          </Button>
          <Button
            className="group flex-1"
            variant="primary"
            onPress={handleDownload}
          >
            <span className="inline-flex items-center gap-1.5">
              <Download
                className="h-4 w-4 transition-transform group-hover:translate-y-0.5"
                strokeWidth={2}
              />
              下载完整版
              {showCostHint && (
                <span className="ml-0.5 rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-medium tabular-nums">
                  -{downloadCost}
                </span>
              )}
            </span>
          </Button>
        </div>
      </div>
    </DefaultLayout>
  );
}
