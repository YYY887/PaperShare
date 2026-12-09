import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { Clock, History, Bot } from "lucide-react";

import DefaultLayout from "@/layouts/default";
import api from "@/utils/api";
import { toastError, toastSuccess } from "@/utils/toast";
import { formatFileSize } from "@/utils/format";
import { useAuth } from "@/contexts/AuthContext";
import { FileIcon, getDisplayFileName } from "@/components/file-icon";

interface ReviewFile {
  id: number;
  name: string;
  description: string;
  file_type: string;
  file_size: number;
  status: string;
  uploader_name: string;
  created_at: string;
  category: string | null;
  ai_reason: string | null;
  reviewed_by_ai: boolean;
  reject_reason?: string | null;
}

type Tab = "pending" | "history";

interface AIReviewLog {
  approved: boolean | null;
  status?: string;
  reason?: string;
  summary?: string;
  reward_points?: number;
  log?: string;
  message?: string;
}

export default function AdminPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("pending");
  const [files, setFiles] = useState<ReviewFile[]>([]);
  const [historyFiles, setHistoryFiles] = useState<ReviewFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [aiReviewLoadingId, setAiReviewLoadingId] = useState<number | null>(null);
  const [aiLog, setAiLog] = useState<AIReviewLog | null>(null);

  useEffect(() => {
    if (user && !user.is_admin) {
      navigate("/");

      return;
    }
    fetchPendingFiles();
    fetchHistoryFiles();
  }, [user]);

  const fetchPendingFiles = async () => {
    try {
      const { data } = await api.get("/admin/files", {
        params: { status: "pending", page_size: 50 },
      });

      setFiles(data.items || []);
    } catch (err) {
      toastError(err, "获取待审核文件失败");
    } finally {
      setLoading(false);
    }
  };

  const fetchHistoryFiles = async () => {
    try {
      const [approved, rejected] = await Promise.all([
        api.get("/admin/files", {
          params: { status: "approved", page_size: 20 },
        }),
        api.get("/admin/files", {
          params: { status: "rejected", page_size: 20 },
        }),
      ]);
      const all = [
        ...(approved.data.items || []),
        ...(rejected.data.items || []),
      ];

      all.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
      setHistoryFiles(all.slice(0, 30));
    } catch {
      // silent
    }
  };

  const handleApprove = async (fileId: number) => {
    try {
      await api.post(`/files/${fileId}/review`, { status: "approved" });
      toastSuccess("已通过");
      setFiles((prev) => prev.filter((f) => f.id !== fileId));
      fetchHistoryFiles();
    } catch (err) {
      toastError(err, "操作失败");
    }
  };

  const handleReject = async (file: ReviewFile) => {
    const rejectReason = window.prompt(
      "请输入拒绝原因",
      file.reject_reason || file.ai_reason || "",
    );

    if (rejectReason === null) return;

    try {
      await api.post(`/files/${file.id}/review`, {
        status: "rejected",
        reject_reason: rejectReason.trim() || "资料未通过审核，请根据平台要求修改后重新上传",
      });
      toastSuccess("已拒绝");
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
      fetchHistoryFiles();
    } catch (err) {
      toastError(err, "操作失败");
    }
  };

  const handleDelete = async (fileId: number) => {
    if (!window.confirm("确定要删除这个文件吗？此操作不可撤销。")) return;
    try {
      await api.delete(`/admin/files/${fileId}`);
      toastSuccess("已删除");
      setFiles((prev) => prev.filter((f) => f.id !== fileId));
      setHistoryFiles((prev) => prev.filter((f) => f.id !== fileId));
    } catch (err) {
      toastError(err, "删除失败");
    }
  };

  const handleAIReview = async (file: ReviewFile) => {
    setAiReviewLoadingId(file.id);
    try {
      const { data } = await api.post(`/files/${file.id}/ai-review`, null, {
        timeout: 120000,
      });

      setAiLog(data);
      if (data?.approved === true) {
        toastSuccess("AI复审通过，文件已上线");
        setFiles((prev) => prev.filter((f) => f.id !== file.id));
      } else {
        toastError({ message: data?.message || "AI复审未通过，需人工审核" });
      }
      fetchPendingFiles();
      fetchHistoryFiles();
    } catch (err: any) {
      setAiLog({
        approved: null,
        status: file.status,
        message: "AI复审请求失败",
        log: err?.response?.data?.detail || err?.message || "未知错误",
      });
      toastError(err, "AI复审失败");
    } finally {
      setAiReviewLoadingId(null);
    }
  };

  const statusLabel = (status: string) => {
    if (status === "approved") {
      return (
        <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
          已通过
        </span>
      );
    }
    if (status === "rejected") {
      return (
        <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
          已拒绝
        </span>
      );
    }

    return (
      <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
        待审核
      </span>
    );
  };

  const currentList = tab === "pending" ? files : historyFiles;

  return (
    <DefaultLayout>
      <motion.div
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto max-w-4xl"
        initial={{ opacity: 0, y: 12 }}
        transition={{ duration: 0.4 }}
      >
        <div className="mb-5 flex items-center justify-between">
          <h1 className="text-xl font-semibold text-foreground">审核管理</h1>
          <span className="rounded-full bg-default-100 px-3 py-1 text-xs font-medium text-default-600 dark:bg-default-200/40 dark:text-default-400">
            待审核 {files.length}
          </span>
        </div>

        {/* Tabs */}
        <div className="mb-4 flex gap-1 rounded-lg border border-[var(--border)] bg-default-50 p-1 dark:bg-default-100/20">
          <button
            className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              tab === "pending"
                ? "bg-[var(--card)] text-foreground shadow-sm"
                : "text-default-500 hover:text-foreground"
            }`}
            onClick={() => setTab("pending")}
          >
            <Clock className="mr-1.5 inline h-3.5 w-3.5" strokeWidth={2} />
            待审核
          </button>
          <button
            className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              tab === "history"
                ? "bg-[var(--card)] text-foreground shadow-sm"
                : "text-default-500 hover:text-foreground"
            }`}
            onClick={() => setTab("history")}
          >
            <History className="mr-1.5 inline h-3.5 w-3.5" strokeWidth={2} />
            审核历史
          </button>
        </div>

        {loading && tab === "pending" ? (
          <div className="py-20 text-center text-default-400">加载中...</div>
        ) : currentList.length === 0 ? (
          <div className="py-20 text-center">
            <Clock
              className="mx-auto mb-3 h-10 w-10 text-default-300"
              strokeWidth={1.5}
            />
            <p className="text-default-400">
              {tab === "pending" ? "暂无待审核文件" : "暂无审核记录"}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {currentList.map((file) => (
              <div
                key={file.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 sm:p-4 transition-colors hover:border-foreground/10"
              >
                <div className="flex items-center gap-3 sm:gap-4">
                  <FileIcon
                    className="hidden flex-shrink-0 sm:block"
                    fileType={file.file_type}
                    fileName={file.name}
                    size={36}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium text-foreground">
                        {getDisplayFileName(file.name, file.file_type)}
                      </p>
                      {tab === "history" && statusLabel(file.status)}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-default-500">
                      <span>{file.uploader_name}</span>
                      <span>·</span>
                      <span>{formatFileSize(file.file_size)}</span>
                      {file.category && (
                        <>
                          <span>·</span>
                          <span>{file.category}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-shrink-0 items-center gap-1.5">
                    {tab === "pending" && (
                      <>
                        <button
                          className="rounded-md bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-600 transition-colors hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:text-sky-400"
                          disabled={aiReviewLoadingId === file.id}
                          onClick={() => handleAIReview(file)}
                        >
                          {aiReviewLoadingId === file.id ? "复审中..." : "AI复审"}
                        </button>
                        <button
                          className="rounded-md bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-600 transition-colors hover:bg-emerald-500/20 dark:text-emerald-400"
                          onClick={() => handleApprove(file.id)}
                        >
                          通过
                        </button>
                        <button
                          className="rounded-md bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-600 transition-colors hover:bg-amber-500/20 dark:text-amber-400"
                          onClick={() => handleReject(file)}
                        >
                          拒绝
                        </button>
                      </>
                    )}
                    {tab === "history" && (
                      <button
                        className="rounded-md bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-600 transition-colors hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:text-sky-400"
                        disabled={aiReviewLoadingId === file.id}
                        onClick={() => handleAIReview(file)}
                      >
                        {aiReviewLoadingId === file.id ? "复审中..." : "AI复审"}
                      </button>
                    )}
                    <button
                      className="rounded-md bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-500/20 dark:text-rose-400"
                      onClick={() => handleDelete(file.id)}
                    >
                      删除
                    </button>
                  </div>
                </div>

                {/* AI Review section */}
                <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-default-50 px-3 py-2 dark:bg-default-100/20">
                  <Bot className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-default-400" strokeWidth={2} />
                  {file.ai_reason ? (
                    <p className={`text-[11px] leading-relaxed ${
                      file.ai_reason.includes("失败") || file.ai_reason.includes("人工审核")
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-default-600 dark:text-default-400"
                    }`}>
                      {file.ai_reason}
                    </p>
                  ) : (
                    <p className="text-[11px] text-default-400 dark:text-default-500">
                      <span className="inline-block animate-pulse">AI 审核中，请等待...</span>
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.div>

      {aiLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 backdrop-blur-sm">
          <div className="max-h-[82vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">AI复审日志</h2>
                <p className="mt-0.5 text-xs text-default-500">
                  {aiLog.message || "AI复审结果详情"}
                </p>
              </div>
              <button
                className="rounded-full px-2 py-1 text-sm text-default-500 transition-colors hover:bg-default-100 hover:text-foreground dark:hover:bg-default-100/20"
                onClick={() => setAiLog(null)}
              >
                关闭
              </button>
            </div>
            <div className="max-h-[65vh] space-y-4 overflow-y-auto p-5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`rounded-full px-2.5 py-1 font-medium ${
                    aiLog.approved === true
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : aiLog.approved === false
                        ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {aiLog.approved === true
                    ? "AI通过并上线"
                    : aiLog.approved === false
                      ? "AI未通过"
                      : "AI解析/服务异常"}
                </span>
                {aiLog.status && <span className="text-default-500">当前状态：{aiLog.status}</span>}
                <span className="text-default-500">奖励积分：{aiLog.reward_points || 0}</span>
              </div>
              {aiLog.summary && (
                <div className="rounded-xl bg-default-50 p-3 text-sm text-default-700 dark:bg-default-100/10">
                  <p className="mb-1 text-xs font-medium text-default-500">摘要</p>
                  {aiLog.summary}
                </div>
              )}
              <div className="rounded-xl border border-[var(--border)] bg-default-50 dark:bg-default-100/10">
                <div className="border-b border-[var(--border)] px-3 py-2 text-xs font-medium text-default-500">
                  详细日志 / 报错信息
                </div>
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words p-3 text-xs leading-6 text-default-700">
                  {aiLog.log || aiLog.reason || "暂无日志"}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </DefaultLayout>
  );
}
