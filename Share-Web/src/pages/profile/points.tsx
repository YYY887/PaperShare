import { useEffect, useState } from "react";

import api from "@/utils/api";
import { formatDateTime } from "@/utils/format";
import { EmptyState } from "@/components/page-loader";
import { ProfileSubPageLayout } from "./_layout";

interface PointRecord {
  id: number;
  points: number;
  balance: number;
  type: string;
  description: string;
  created_at: string;
}

const POINT_TYPE_LABELS: Record<string, string> = {
  register: "注册赠送",
  sign_in: "签到奖励",
  upload: "上传通过",
  download: "下载消耗",
  download_reward: "被下载奖励",
  upload_rejected: "上传未通过",
  ad_reward: "广告奖励",
  admin_adjust: "管理员调整",
};

export default function ProfilePointsPage() {
  const [records, setRecords] = useState<PointRecord[]>([]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const { data } = await api.get("/points/records", {
        params: { limit: 50 },
      });

      setRecords(data);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(e);
    }
  };

  return (
    <ProfileSubPageLayout
      description="所有积分变动明细"
      title="积分记录"
    >
      {records.length === 0 ? (
        <EmptyState description="参与活动可以获得积分奖励" title="暂无积分记录" />
      ) : (
        <div className="surface overflow-hidden rounded-2xl">
          <ul className="divide-y divide-[var(--border)]">
            {records.map((record) => (
              <li
                key={record.id}
                className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-default-50/60 dark:hover:bg-default-100/20"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {record.description}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-default-500">
                    <span className="rounded-md bg-default-100 px-1.5 py-0.5 text-[10px] dark:bg-default-100/40">
                      {POINT_TYPE_LABELS[record.type] || record.type}
                    </span>
                    <span>{formatDateTime(record.created_at)}</span>
                  </p>
                </div>
                <div className="text-right">
                  <p
                    className={`text-base font-semibold tabular-nums ${
                      record.points > 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {record.points > 0 ? "+" : ""}
                    {record.points}
                  </p>
                  <p className="text-[10px] tabular-nums text-default-400">
                    余额 {record.balance}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ProfileSubPageLayout>
  );
}
