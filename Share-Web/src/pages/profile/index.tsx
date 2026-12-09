import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@heroui/react/card";
import { Avatar } from "@heroui/react/avatar";
import { motion } from "motion/react";
import {
  Calendar,
  CheckCircle2,
  ChevronRight,
  Coins,
  Download,
  FileUp,
  History,
  LogOut,
  Settings,
  ShieldCheck,
  Sparkles,
  Trophy,
} from "lucide-react";

import DefaultLayout from "@/layouts/default";
import api from "@/utils/api";
import { useAuth } from "@/contexts/AuthContext";
import { toastError, toastSuccess } from "@/utils/toast";
import { avatarUrl } from "@/utils/format";
import { EmptyState } from "@/components/page-loader";
import { CoinSpin } from "@/components/coin-spin";

interface SignInStatus {
  signed_today: boolean;
  current_points: number;
}

interface CellItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  hint?: string;
  protected?: boolean;
  badge?: string;
}

const CELLS: CellItem[] = [
  { href: "/profile/uploads", label: "我的上传", icon: FileUp },
  { href: "/profile/downloads", label: "我的下载", icon: Download },
  { href: "/profile/points", label: "积分记录", icon: History },
  { href: "/profile/ranking", label: "排行榜", icon: Trophy },
  { href: "/profile/settings", label: "账号设置", icon: Settings },
];

export default function ProfileIndexPage() {
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [signInStatus, setSignInStatus] = useState<SignInStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const fetchedRef = useRef(false);

  useEffect(() => {
    if (!user || fetchedRef.current) return;
    fetchedRef.current = true;
    fetchSignInStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const fetchSignInStatus = async () => {
    try {
      const { data } = await api.get("/points/sign-in/status");

      setSignInStatus(data);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(e);
    }
  };

  const handleSignIn = async () => {
    setLoading(true);
    try {
      const { data } = await api.post("/points/sign-in");

      toastSuccess(data.message || "签到成功");
      await Promise.all([fetchSignInStatus(), refreshUser()]);
    } catch (err) {
      toastError(err, "签到失败");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  if (!user) {
    return (
      <DefaultLayout>
        <Card className="surface">
          <EmptyState title="请先登录" />
        </Card>
      </DefaultLayout>
    );
  }

  return (
    <DefaultLayout>
      <motion.div
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto max-w-2xl space-y-5"
        initial={{ opacity: 0, y: 12 }}
        transition={{ duration: 0.4 }}
      >
        {/* 身份栏 */}
        <div className="flex items-center gap-3 px-1 pt-1">
          <div className="relative">
            <Avatar className="h-14 w-14">
              <Avatar.Image
                alt={user.username}
                src={avatarUrl(user.username, user.avatar)}
              />
              <Avatar.Fallback>
                {user.username.slice(0, 1).toUpperCase()}
              </Avatar.Fallback>
            </Avatar>
            {user.is_admin && (
              <span className="absolute -right-1 bottom-0 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[var(--bg)] bg-amber-500 text-white">
                <ShieldCheck className="h-2.5 w-2.5" strokeWidth={2.5} />
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-lg font-semibold tracking-tight text-foreground">
                {user.username}
              </h2>
              {user.is_admin && (
                <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                  管理员
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs text-default-500">
              {user.email}
            </p>
          </div>
        </div>

        {/* 积分卡：银行卡风格 */}
        <PointsCard
          points={user.points}
          signedToday={!!signInStatus?.signed_today}
          loading={loading}
          username={user.username}
          onSignIn={handleSignIn}
          onUpload={() => navigate("/upload")}
        />

        {/* 入口列表 */}
        <div className="surface overflow-hidden rounded-2xl">
          <ul className="divide-y divide-[var(--border)]">
            {CELLS.map((cell) => {
              const Icon = cell.icon;

              return (
                <li key={cell.href}>
                  <button
                    className="group flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-default-50/60 dark:hover:bg-default-100/20"
                    type="button"
                    onClick={() => navigate(cell.href)}
                  >
                    <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-default-100 text-default-600 dark:bg-default-100/40">
                      <Icon className="h-4 w-4" strokeWidth={2} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-medium text-foreground">
                        {cell.label}
                      </p>
                      {cell.hint && (
                        <p className="text-[11px] text-default-500">
                          {cell.hint}
                        </p>
                      )}
                    </div>
                    {cell.badge && (
                      <span className="rounded-full bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-rose-500">
                        {cell.badge}
                      </span>
                    )}
                    <ChevronRight
                      className="h-4 w-4 text-default-400 transition-transform group-hover:translate-x-0.5"
                      strokeWidth={2}
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* 退出登录 */}
        <div className="surface overflow-hidden rounded-2xl">
          <button
            className="flex w-full items-center justify-center gap-1.5 px-4 py-3.5 text-[14px] font-medium text-rose-500 transition-colors hover:bg-rose-500/10"
            type="button"
            onClick={handleLogout}
          >
            <LogOut className="h-4 w-4" strokeWidth={2} />
            退出登录
          </button>
        </div>
      </motion.div>
    </DefaultLayout>
  );
}

function PointsCard({
  points,
  signedToday,
  loading,
  username,
  onSignIn,
  onUpload,
}: {
  points: number;
  signedToday: boolean;
  loading: boolean;
  username: string;
  onSignIn: () => void;
  onUpload: () => void;
}) {
  return (
    <div
      className="relative overflow-hidden rounded-2xl text-white shadow-[0_18px_40px_-18px_rgba(0,0,0,0.55)] dark:shadow-[0_18px_40px_-18px_rgba(0,0,0,0.85)]"
      style={{
        background:
          "linear-gradient(135deg, #0b0b0f 0%, #18181b 35%, #1f1f24 65%, #2a2a32 100%)",
      }}
    >
      {/* 高光与装饰 */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-90"
        style={{
          background:
            "radial-gradient(60% 60% at 100% 0%, rgba(99,102,241,0.20), transparent 60%), radial-gradient(50% 60% at 0% 100%, rgba(255,255,255,0.06), transparent 60%)",
        }}
      />
      {/* 网格纹理 */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.7) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.7) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
        }}
      />
      {/* 右上装饰圆环 */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 rounded-full"
        style={{
          background:
            "radial-gradient(closest-side, rgba(255,255,255,0.10), transparent 70%)",
        }}
      />

      <div className="relative p-5 sm:p-6">
        {/* 卡头 */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/15 backdrop-blur-md"
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={2.5} />
            </span>
            <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-white/85">
              PaperShare Card
            </span>
          </div>
          {/* 旋转积分硬币 */}
          <CoinSpin size={32} />
        </div>

        {/* 主积分数字 */}
        <div className="mt-7">
          <p className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.22em] text-white/55">
            <Coins className="h-3 w-3" strokeWidth={2.5} />
            当前积分
          </p>
          <p className="mt-1.5 flex items-baseline gap-1.5 text-4xl font-semibold tabular-nums tracking-tight">
            {points.toLocaleString("zh-CN")}
            <span className="text-[12px] font-medium text-white/55">P</span>
          </p>
        </div>

        {/* 卡片号点缀（装饰） */}
        <div
          aria-hidden
          className="mt-3 hidden items-center gap-2 font-mono text-[12px] tracking-[0.32em] text-white/35 sm:flex"
        >
          <span>••••</span>
          <span>••••</span>
          <span>••••</span>
          <span className="text-white/55">
            {String(points).padStart(4, "0").slice(-4)}
          </span>
        </div>

        {/* 卡脚 */}
        <div className="mt-5 flex items-end justify-between gap-3">
          <div>
            <p className="text-[9px] font-medium uppercase tracking-[0.22em] text-white/45">
              持卡人
            </p>
            <p className="mt-0.5 text-[13px] font-medium tracking-wide text-white/95">
              {username}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[12px] font-medium text-white backdrop-blur-md transition-colors hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={signedToday || loading}
              type="button"
              onClick={onSignIn}
            >
              <span className="inline-flex items-center gap-1">
                {signedToday ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2.5} />
                    已签到
                  </>
                ) : (
                  <>
                    <Calendar className="h-3.5 w-3.5" strokeWidth={2.5} />
                    签到
                  </>
                )}
              </span>
            </button>
            <button
              className="rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold text-black transition-colors hover:bg-white/90"
              type="button"
              onClick={onUpload}
            >
              <span className="inline-flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5" strokeWidth={2.5} />
                上传
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
