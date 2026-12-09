import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@heroui/react/button";
import { Skeleton } from "@heroui/react/skeleton";
import {
  Upload,
  Trash2,
  Download,
  Heart,
  CheckCircle2,
  Clock,
  XCircle,
  FileText,
} from "lucide-react";

import api from "@/utils/api";
import { toastError, toastSuccess } from "@/utils/toast";
import { formatDateTime, formatFileSize } from "@/utils/format";
import { EmptyState } from "@/components/page-loader";
import { confirmDialog } from "@/components/confirm-dialog";
import { ProfileSubPageLayout } from "./_layout";

interface UploadedFile {
  id: number;
  name: string;
  description: string;
  category: string;
  file_size: number;
  status: string;
  download_count: number;
  like_count: number;
  created_at: string;
}

const STATUS_META: Record<
  string,
  {
    text: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    cls: string;
  }
> = {
  pending: {
    text: "待审核",
    icon: Clock,
    cls: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
  approved: {
    text: "已通过",
    icon: CheckCircle2,
    cls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  },
  rejected: {
    text: "已拒绝",
    icon: XCircle,
    cls: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
  },
};

export default function ProfileUploadsPage() {
  const navigate = useNavigate();
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUploads();
  }, []);

  const fetchUploads = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/files/my");

      setFiles(data);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (fileId: number, name: string) => {
    const ok = await confirmDialog({
      title: "删除资料",
      message: `确定要删除《${name}》吗？此操作不可撤销。`,
      variant: "danger",
      confirmText: "删除",
    });

    if (!ok) return;
    try {
      await api.delete(`/files/${fileId}`);
      toastSuccess("已删除");
      fetchUploads();
    } catch (err) {
      toastError(err, "删除失败");
    }
  };

  return (
    <ProfileSubPageLayout
      description="管理你已上传的所有资料"
      title="我的上传"
    >
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : files.length === 0 ? (
        <EmptyState
          action={
            <Button size="sm" variant="primary" onPress={() => navigate("/upload")}>
              <span className="inline-flex items-center gap-1.5">
                <Upload className="h-3.5 w-3.5" strokeWidth={2} />
                立即上传
              </span>
            </Button>
          }
          description="分享你的第一份资料，赢取积分奖励"
          icon={<Upload className="h-5 w-5" strokeWidth={1.8} />}
          title="还没有上传任何资料"
        />
      ) : (
        <div className="space-y-3">
          {files.map((file) => {
            const meta = STATUS_META[file.status] || {
              text: file.status,
              icon: FileText,
              cls: "bg-default-100 text-default-600",
            };
            const Icon = meta.icon;

            return (
              <div
                key={file.id}
                className="surface group rounded-xl p-4 transition-colors hover:bg-default-50/40 dark:hover:bg-default-100/10"
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    className="min-w-0 flex-1 text-left"
                    type="button"
                    onClick={() => navigate(`/file/${file.id}`)}
                  >
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                        {file.name}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${meta.cls}`}
                      >
                        <Icon className="h-2.5 w-2.5" strokeWidth={2.5} />
                        {meta.text}
                      </span>
                    </div>
                    <p className="mb-2 line-clamp-1 text-[12px] text-default-600">
                      {file.description || "暂无描述"}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-default-500">
                      <span className="rounded-md bg-default-100 px-1.5 py-0.5 dark:bg-default-100/40">
                        {file.category}
                      </span>
                      <span className="tabular-nums">
                        {formatFileSize(file.file_size)}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Download className="h-3 w-3" strokeWidth={2} />
                        {file.download_count}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Heart className="h-3 w-3" strokeWidth={2} />
                        {file.like_count}
                      </span>
                      <span>{formatDateTime(file.created_at)}</span>
                    </div>
                  </button>
                  <Button
                    aria-label="删除"
                    isIconOnly
                    size="sm"
                    variant="ghost"
                    onPress={() => handleDelete(file.id, file.name)}
                  >
                    <Trash2 className="h-4 w-4 text-rose-500" strokeWidth={2} />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </ProfileSubPageLayout>
  );
}
