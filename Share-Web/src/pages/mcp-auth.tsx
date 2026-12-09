import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import axios from "axios";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  XCircle,
} from "lucide-react";

import { useAuth } from "@/contexts/AuthContext";
import api from "@/utils/api";
import { toastError, toastSuccess } from "@/utils/toast";
import logoImg from "@/assets/icons/logo.png";

interface ApprovalResult {
  approved: boolean;
  code: string;
  expires_in_hours: number;
  expires_at: string;
  username: string;
}

const PERMISSIONS = [
  "查看你的账号昵称、当前积分与签到状态",
  "查询今日已上传文件数与剩余上传额度",
  "检索 PaperShare 公开学习资料与 AI 摘要",
  "仅限本次授权，24 小时后自动失效且不可续期",
];

function getMcpBaseUrl(): string {
  const base = api.defaults.baseURL || "/api";
  if (base.endsWith("/api")) {
    return `${base.slice(0, -4)}/mcp`;
  }
  return "/mcp";
}

export default function McpAuthPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const queryCode = useMemo(
    () => (searchParams.get("code") || "").trim().toUpperCase(),
    [searchParams]
  );
  const mcpBase = useMemo(() => getMcpBaseUrl(), []);

  const [sessionState, setSessionState] = useState<
    "missing_code" | "checking" | "valid" | "expired"
  >(queryCode ? "checking" : "missing_code");
  const [submitting, setSubmitting] = useState(false);
  const [rejected, setRejected] = useState(false);
  const [result, setResult] = useState<ApprovalResult | null>(null);

  useEffect(() => {
    if (!queryCode) {
      setSessionState("missing_code");
      return;
    }
    let cancelled = false;
    setSessionState("checking");
    axios
      .get(`${mcpBase}/auth/session/${encodeURIComponent(queryCode)}`)
      .then(({ data }) => {
        if (cancelled) return;
        setSessionState(data?.valid ? "valid" : "expired");
      })
      .catch(() => {
        if (!cancelled) setSessionState("expired");
      });
    return () => {
      cancelled = true;
    };
  }, [queryCode, mcpBase]);

  const handleApprove = async () => {
    if (!queryCode) return;
    const token = localStorage.getItem("access_token");
    if (!token) {
      navigate("/login");
      return;
    }
    setSubmitting(true);
    try {
      const { data } = await axios.post<ApprovalResult>(
        `${mcpBase}/auth/approve`,
        { code: queryCode },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );
      setResult(data);
      toastSuccess("授权成功", "24 小时一次性授权已生效");
    } catch (err) {
      toastError(err, "授权失败，请重试");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#fafafa] px-4 py-12 text-zinc-900 dark:bg-[#18181b] dark:text-zinc-100">
      {/* Ambient Aurora */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 -z-0 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-sky-400/20 via-indigo-500/15 to-emerald-400/20 blur-3xl"
      />

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-md overflow-hidden rounded-[2rem] bg-white/90 p-7 shadow-[0_28px_80px_-20px_rgba(15,23,42,0.18)] backdrop-blur-xl sm:p-9 dark:bg-zinc-900/90 dark:shadow-[0_28px_80px_-20px_rgba(0,0,0,0.6)]"
      >
        {/* Connection Header: PaperShare <-> AI Client */}
        <div className="flex items-center justify-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 p-2 shadow-sm dark:bg-zinc-800">
            <img
              src={logoImg}
              alt="PaperShare"
              className="h-full w-full object-contain"
            />
          </div>

          <div className="flex items-center gap-1 text-sky-500">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          </div>

          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500/15 to-indigo-500/20 text-sky-600 shadow-sm dark:text-sky-400">
            <Bot className="h-6 w-6" />
          </div>
        </div>

        <div className="mt-5 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-sky-600 dark:text-sky-400">
            <Clock className="h-3 w-3" />
            <span>一次性授权 · 有效期 24 小时</span>
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight">
            MCP 客户端授权确认
          </h1>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
            {queryCode
              ? `授权会话：${queryCode}`
              : "需要通过 AI 客户端生成的专用授权链接访问"}
          </p>
        </div>

        {/* Body States */}
        {sessionState === "missing_code" ? (
          <div className="mt-7 space-y-4">
            <div className="rounded-2xl bg-amber-500/10 p-5 text-center">
              <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
              <p className="mt-3 text-sm font-semibold text-amber-700 dark:text-amber-300">
                缺少有效授权会话参数
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                直接访问此页面无法发起授权。请先在支持 MCP 的 AI 客户端中触发授权请求，再打开 AI 返回的专用链接。
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/")}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <span>返回 PaperShare 首页</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        ) : rejected ? (
          <div className="mt-7 rounded-2xl bg-zinc-100 p-5 text-center dark:bg-zinc-800/70">
            <XCircle className="mx-auto h-10 w-10 text-zinc-400" />
            <p className="mt-3 text-sm font-medium">已取消本次授权</p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              未向任何 AI 客户端授权，你可以安全关闭此页面。
            </p>
            <button
              type="button"
              onClick={() => navigate("/")}
              className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-5 py-2 text-xs font-semibold text-white dark:bg-white dark:text-zinc-950"
            >
              <span>返回首页</span>
            </button>
          </div>
        ) : result ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mt-7 space-y-5"
          >
            <div className="rounded-2xl bg-emerald-500/10 p-6 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
              <div className="mt-3 text-base font-bold text-emerald-700 dark:text-emerald-300">
                授权已生效（24 小时）
              </div>
              <p className="mt-2 text-xs leading-relaxed text-emerald-700/85 dark:text-emerald-300/85">
                已为账号「{result.username}」自动关联 AI 客户端（编号 {result.code}），可直接关闭页面回到对话继续操作。
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate("/")}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <span>返回 PaperShare</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </motion.div>
        ) : sessionState === "expired" ? (
          <div className="mt-7 rounded-2xl bg-amber-500/10 p-5 text-center">
            <Clock className="mx-auto h-10 w-10 text-amber-500" />
            <p className="mt-3 text-sm font-semibold text-amber-700 dark:text-amber-300">
              授权链接已过期或已被使用
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              一次性授权链接仅 10 分钟内有效且只能使用一次，请让 AI 重新生成。
            </p>
          </div>
        ) : authLoading ? (
          <div className="mt-8 py-8 text-center text-sm text-zinc-400">
            正在校验登录状态...
          </div>
        ) : !user ? (
          <div className="mt-7 space-y-4">
            <div className="rounded-2xl bg-zinc-100 p-5 text-center dark:bg-zinc-800/70">
              <Lock className="mx-auto h-9 w-9 text-zinc-400" />
              <p className="mt-3 text-sm font-semibold">请先登录 PaperShare 账号</p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                登录后即可确认本次 24 小时一次性授权。
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <span>前往登录</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {/* Logged in user pill */}
            <div className="flex items-center justify-between rounded-2xl bg-zinc-100 px-4 py-3 dark:bg-zinc-800/80">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400">
                  <UserCheck className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    当前授权账号
                  </div>
                  <div className="text-sm font-semibold">{user.username}</div>
                </div>
              </div>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                已登录
              </span>
            </div>

            {/* Permissions List */}
            <div className="space-y-2.5 px-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                <span>授权后 AI 客户端将获得以下权限：</span>
              </div>
              <ul className="space-y-2">
                {PERMISSIONS.map((perm) => (
                  <li
                    key={perm}
                    className="flex items-start gap-2.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300"
                  >
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-500" />
                    <span>{perm}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setRejected(true)}
                className="flex-1 rounded-2xl bg-zinc-100 px-4 py-3 text-sm font-medium text-zinc-700 transition hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              >
                拒绝
              </button>
              <button
                type="button"
                disabled={submitting || sessionState === "checking"}
                onClick={handleApprove}
                className="inline-flex flex-[1.5] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-sky-500/25 transition hover:opacity-95 disabled:opacity-50"
              >
                <span>{submitting ? "授权中..." : "确认授权 (24h)"}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
