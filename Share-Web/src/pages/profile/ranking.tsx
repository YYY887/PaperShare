import { useEffect, useState } from "react";
import { Avatar } from "@heroui/react/avatar";
import { Skeleton } from "@heroui/react/skeleton";
import { Award, Crown, Medal, Trophy } from "lucide-react";

import api from "@/utils/api";
import { useAuth } from "@/contexts/AuthContext";
import { avatarUrl } from "@/utils/format";
import { EmptyState } from "@/components/page-loader";
import { ProfileSubPageLayout } from "./_layout";

interface RankingUser {
  rank: number;
  user_id: number;
  username: string;
  avatar: string;
  share_count: number;
}

export default function ProfileRankingPage() {
  const { user } = useAuth();
  const [rankings, setRankings] = useState<RankingUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchRankings();
  }, []);

  const fetchRankings = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/users/ranking", {
        params: { limit: 50 },
      });

      setRankings(data);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const renderRank = (rank: number) => {
    if (rank === 1)
      return (
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-amber-400/15 text-amber-500">
          <Crown className="h-4 w-4" strokeWidth={2.5} />
        </span>
      );
    if (rank === 2)
      return (
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-default-200/40 text-default-700">
          <Medal className="h-4 w-4" strokeWidth={2.5} />
        </span>
      );
    if (rank === 3)
      return (
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-orange-400/15 text-orange-500">
          <Award className="h-4 w-4" strokeWidth={2.5} />
        </span>
      );

    return (
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-default-100 text-xs font-semibold tabular-nums text-default-600 dark:bg-default-100/30">
        {rank}
      </span>
    );
  };

  return (
    <ProfileSubPageLayout
      description="分享越多，排名越高"
      title="排行榜"
    >
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : rankings.length === 0 ? (
        <EmptyState
          description="快去上传资料抢占榜首吧"
          icon={<Trophy className="h-5 w-5" strokeWidth={1.8} />}
          title="暂无排行数据"
        />
      ) : (
        <div className="surface overflow-hidden rounded-2xl">
          <ul className="divide-y divide-[var(--border)]">
            {rankings.map((u) => {
              const isMe = u.user_id === user?.id;

              return (
                <li
                  key={u.user_id}
                  className={`flex items-center gap-3 px-4 py-3 ${
                    isMe ? "bg-primary/5 dark:bg-primary/10" : ""
                  }`}
                >
                  {renderRank(u.rank)}
                  <Avatar size="sm">
                    <Avatar.Image
                      alt={u.username}
                      src={avatarUrl(u.username, u.avatar)}
                    />
                    <Avatar.Fallback>{u.username.slice(0, 1)}</Avatar.Fallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-sm font-medium text-foreground">
                      {u.username}
                      {isMe && (
                        <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-primary">
                          我
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-default-500">资料贡献者</p>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-semibold tabular-nums text-foreground">
                      {u.share_count}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-default-500">
                      分享
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </ProfileSubPageLayout>
  );
}
