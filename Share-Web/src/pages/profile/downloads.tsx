import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Skeleton } from "@heroui/react/skeleton";
import { Download } from "lucide-react";

import api from "@/utils/api";
import { formatDateTime } from "@/utils/format";
import { EmptyState } from "@/components/page-loader";
import { FileIcon } from "@/components/file-icon";
import { ProfileSubPageLayout } from "./_layout";

interface DownloadRecord {
  id: number;
  file_id: number;
  file_name: string;
  file_type: string;
  category: string | null;
  points_cost: number;
  created_at: string;
}

export default function ProfileDownloadsPage() {
  const navigate = useNavigate();
  const [records, setRecords] = useState<DownloadRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/files/downloads", {
        params: { limit: 50 },
      });

      setRecords(data);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ProfileSubPageLayout
      description="近期下载过的资料记录"
      title="我的下载"
    >
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : records.length === 0 ? (
        <EmptyState
          description="去首页发现感兴趣的资料"
          icon={<Download className="h-5 w-5" strokeWidth={1.8} />}
          title="暂无下载记录"
        />
      ) : (
        <div className="space-y-2">
          {records.map((r) => (
            <button
              key={r.id}
              className="surface group flex w-full items-start justify-between gap-3 rounded-xl p-4 text-left transition-colors hover:bg-default-50/40 dark:hover:bg-default-100/10"
              type="button"
              onClick={() => navigate(`/file/${r.file_id}`)}
            >
              <div className="flex min-w-0 items-start gap-3">
                <FileIcon
                  className="flex-shrink-0"
                  fileName={r.file_name}
                  fileType={r.file_type}
                  size={40}
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground transition-colors group-hover:text-primary">
                    {r.file_name}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-default-500">
                    {r.category && (
                      <span className="rounded-md bg-default-100 px-1.5 py-0.5 text-[10px] dark:bg-default-100/40">
                        {r.category}
                      </span>
                    )}
                    <span className="uppercase">{r.file_type}</span>
                    <span>{formatDateTime(r.created_at)}</span>
                  </p>
                </div>
              </div>
              {r.points_cost > 0 && (
                <span className="rounded-md bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-600 tabular-nums dark:text-rose-400">
                  -{r.points_cost} 积分
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </ProfileSubPageLayout>
  );
}
