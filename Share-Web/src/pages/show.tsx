import { ReactNode, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import {
  ArrowRight,
  Check,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  Maximize2,
  Moon,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Terminal,
  X,
  Zap,
} from "lucide-react";

import { QRCodeSVG } from "qrcode.react";
import { Navbar } from "@/components/navbar";
import { AsciiOceanBackground } from "@/lib/ascii-sharks/react";
import { GithubIcon } from "@/components/icons";
import { SSRWhaleCardModal } from "@/components/ssr-whale-card";
import { useAppReleases } from "@/hooks/use-app-releases";
import { siteConfig } from "@/config/site";

import homeLightImg from "@/assets/show/home-light.png";
import homeDarkImg from "@/assets/show/home-dark.png";
import fileDetailImg from "@/assets/show/file-detail.png";
import aiReviewVisual from "@/assets/show/ai-review-visual.jpg";

const MOBILE_SCREENSHOT_MODULES = import.meta.glob<{ default: string }>(
  "../assets/show/mobile/*.{png,jpg,jpeg,webp}",
  { eager: true }
);
const MOBILE_SCREENSHOTS = Object.entries(MOBILE_SCREENSHOT_MODULES)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, mod], idx) => ({
    src: mod.default,
    alt: `PaperShare 移动端界面预览 ${idx + 1}`,
  }));

const REPO_URL = siteConfig.links.github;
const MCP_SNIPPET = `{
  "mcpServers": {
    "papershare": {
      "type": "http",
      "url": "https://share.qianqiu.dev/mcp"
    }
  }
}`;

const SKILL_SNIPPET = `---
name: papershare
description: 通过 PaperShare MCP 检索校园学习资料、详情元数据与个人积分额度。所有操作均须在用户完成 24 小时一次性浏览器授权后执行。
---

# PaperShare MCP Skill

## 1. 服务连接

- **MCP Endpoint（Streamable HTTP）**：\`https://share.qianqiu.dev/mcp\`
- 客户端配置示例：
\`\`\`json
{
  "mcpServers": {
    "papershare": {
      "type": "http",
      "url": "https://share.qianqiu.dev/mcp"
    }
  }
}
\`\`\`

## 2. 前置强制步骤：24 小时一次性授权

**任何检索、详情、统计或个人资料操作前，必须先持有有效的 24 小时 \`mcp_token\`：**

1. 调用 \`request_user_auth()\`（无参数）：由服务端随机生成一次性授权码 \`code\`（格式 \`PS-XXXXXX\`，10 分钟内有效，**严禁自行编造 \`code\`**）及专用授权链接 \`auth_url\`（\`https://share.qianqiu.dev/mcp-auth?code=PS-XXXXXX\`）。
2. 将 \`auth_url\` 发给用户，引导用户在浏览器登录账号并点击 **「确认授权 (24h)」**。
3. 用户确认后，调用 \`check_auth_status({ "code": "PS-XXXXXX" })\` 一次性领取 24 小时有效的 \`mcp_token\`（领取后 \`code\` 立即作废）。
4. 若超过 24 小时或工具返回未授权错误，重复步骤 1–3 重新授权。

## 3. 可用工具与参数

| 工具名 | 参数 | 说明 |
| :--- | :--- | :--- |
| \`request_user_auth\` | 无 | 生成一次性 \`code\` 与 \`auth_url\` |
| \`check_auth_status\` | \`code\`（必填） | 领取 24 小时 \`mcp_token\` |
| \`list_categories\` | \`mcp_token\`（必填） | 获取所有启用学科分类及已审核资料数 |
| \`search_materials\` | \`mcp_token\`（必填）, \`keyword?\`, \`category_id?\`, \`limit?\` (1-20) | 按关键词或分类检索已审核资料 |
| \`get_material_detail\` | \`mcp_token\`（必填）, \`file_id\`（必填） | 获取单份资料详情、大小、封面与链接 |
| \`get_platform_stats\` | \`mcp_token\`（必填） | 获取平台已审核资料总量、累计下载与热门资料 |
| \`get_my_profile\` | \`mcp_token\`（必填） | 查询当前用户积分、今日剩余上传额度与最近上传 |
| \`download_material\` | \`mcp_token\`（必填）, \`file_id\`（必填） | 获取指定资料的签名下载直链（遵循积分/限免与限流规则） |

## 4. 检索与回复规范

1. 用户未指定分类时，优先调用 \`list_categories\` 获取 \`category_id\`，再调用 \`search_materials\`。
2. 回答时清晰列出：**资料标题、分类、简介、大小、下载/点赞数**，并附上详情页直达链接（\`detail_url\`，即 \`https://share.qianqiu.dev/file/{id}\`）。
3. 严禁编造未由 MCP 返回的资料 ID、摘要或链接。`;

const MCP_TOOLS = [
  "list_categories",
  "search_materials",
  "get_material_detail",
  "download_material",
  "get_my_profile",
];
const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const STACK_GROUPS = [
  {
    eyebrow: "前端体验",
    title: "React 19 · Vite · Tailwind v4",
    desc: "HeroUI v3 与 Motion 驱动的丝滑交互，原生支持亮色与中性炭黑暗夜模式切换。",
  },
  {
    eyebrow: "后端引擎",
    title: "FastAPI · uv · PyMuPDF",
    desc: "异步高并发接口，自动提取 PDF / Word 首页高清封面图，内置多级防刷限流。",
  },
  {
    eyebrow: "智能与开放生态",
    title: "DeepSeek AI · MCP · Skill",
    desc: "上传即触发 AI 合规审核与摘要；原生开放 /mcp 端点与 Agent Skill，直连 Claude、Cursor 等 AI 客户端检索资料。",
  },
];

const HIGHLIGHTS = [
  {
    icon: FileText,
    title: "所见即所得的首页封面预览",
    desc: "告别千篇一律的文件图标。上传 PDF 或 Word 后自动渲染清晰首页预览图，逛资料库就像翻阅实体书架。",
  },
  {
    icon: Sparkles,
    title: "DeepSeek 驱动的智能审核与摘要",
    desc: "自动识别低质水贴、广告与违规内容，提炼核心知识点与标签，让每份资料都可快速检索、放心下载。",
  },
  {
    icon: Zap,
    title: "轻量积分循环与限流守护",
    desc: "签到、分享赚积分，支持灵活开启福利限免下载；单账号 5 分钟 5 次下载限流，兼顾公平共享与防刷保护。",
  },
  {
    icon: ShieldCheck,
    title: "七牛云对象存储 & 本地双模式",
    desc: "一条环境变量即可切换云端 CDN 加速或本地存储，配合封面持久化缓存机制，首屏加载快如闪电。",
  },
  {
    icon: Cpu,
    title: "原生 MCP 服务接口（/mcp）",
    desc: "内置 Streamable HTTP MCP 服务端，无需额外部署中间层即可直连 Claude、Cursor、Antigravity 检索资料。",
  },
  {
    icon: Terminal,
    title: "配套通用 Agent Skill",
    desc: "仓库内置标准 SKILL.md 规范，安装后可让任意 AI 助手自动查分类、搜真题并输出结构化复习建议。",
  },
];

interface TiltFrameProps {
  children: ReactNode;
  className?: string;
  onClick: () => void;
  maxTilt?: number;
  holoCard?: boolean;
}

function TiltFrame({
  children,
  className = "",
  onClick,
  maxTilt = 4.5,
  holoCard = false,
}: TiltFrameProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const glowX = useMotionValue(50);
  const glowY = useMotionValue(50);
  const [hovered, setHovered] = useState(false);

  const rotateX = useSpring(
    useTransform(mouseY, [-0.5, 0.5], [maxTilt, -maxTilt]),
    { stiffness: 220, damping: 22 }
  );
  const rotateY = useSpring(
    useTransform(mouseX, [-0.5, 0.5], [-maxTilt, maxTilt]),
    { stiffness: 220, damping: 22 }
  );
  const shiftX = useSpring(
    useTransform(mouseX, [-0.5, 0.5], holoCard ? [-14, 14] : [0, 0]),
    { stiffness: 200, damping: 22 }
  );
  const shiftY = useSpring(
    useTransform(mouseY, [-0.5, 0.5], holoCard ? [-10, 10] : [0, 0]),
    { stiffness: 200, damping: 22 }
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    mouseX.set(px - 0.5);
    mouseY.set(py - 0.5);
    glowX.set(px * 100);
    glowY.set(py * 100);
  };

  const handleMouseLeave = () => {
    setHovered(false);
    mouseX.set(0);
    mouseY.set(0);
  };

  const spotlightBg = useTransform(
    [glowX, glowY],
    ([x, y]) =>
      `radial-gradient(420px circle at ${x}% ${y}%, rgba(255,255,255,0.18), transparent 65%)`
  );

  const holoFoilBg = useTransform(
    [glowX, glowY],
    ([x, y]) =>
      `radial-gradient(360px circle at ${x}% ${y}%, rgba(56,189,248,0.38), rgba(232,121,249,0.28) 38%, rgba(250,204,21,0.22) 65%, transparent 82%)`
  );

  return (
    <div style={{ perspective: 1100 }}>
      <motion.div
        ref={frameRef}
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick();
          }
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          x: shiftX,
          y: shiftY,
          rotateX,
          rotateY,
          transformStyle: "preserve-3d",
        }}
        whileHover={holoCard ? { scale: 1.025 } : undefined}
        whileTap={{ scale: 0.985 }}
        className={`group relative cursor-zoom-in overflow-hidden rounded-3xl will-change-transform ${className}`}
      >
        {children}

        {/* Rainbow holographic foil layer for holoCard */}
        {holoCard && (
          <motion.div
            aria-hidden="true"
            style={{ background: holoFoilBg }}
            animate={{ opacity: hovered ? 0.85 : 0 }}
            transition={{ duration: 0.25 }}
            className="pointer-events-none absolute inset-0 z-10 mix-blend-color-dodge"
          />
        )}

        {/* Interactive cursor spotlight */}
        <motion.div
          aria-hidden="true"
          style={{ background: spotlightBg }}
          animate={{ opacity: hovered ? 1 : 0 }}
          transition={{ duration: 0.25 }}
          className="pointer-events-none absolute inset-0 z-10"
        />
      </motion.div>
    </div>
  );
}

export default function ShowPage() {
  const navigate = useNavigate();
  const releases = useAppReleases();
  const [previewTheme, setPreviewTheme] = useState<"light" | "dark">("light");
  const [copied, setCopied] = useState(false);
  const [mcpTab, setMcpTab] = useState<"mcp" | "skill">("mcp");
  const [copiedMcp, setCopiedMcp] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(
    null
  );
  const [ssrCardOpen, setSsrCardOpen] = useState(false);

  const heroStageRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  const { scrollYProgress: heroStageProgress } = useScroll({
    target: heroStageRef,
    offset: ["start end", "end start"],
  });
  const heroStageY = useTransform(heroStageProgress, [0, 0.5, 1], [24, 0, -18]);
  const heroStageScale = useTransform(
    heroStageProgress,
    [0, 0.45, 1],
    [0.97, 1, 0.985]
  );

  useEffect(() => {
    if (!lightbox && !ssrCardOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightbox(null);
        setSsrCardOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightbox, ssrCardOpen]);

  const handleCopyClone = async () => {
    try {
      await navigator.clipboard.writeText("git clone https://github.com/YYY887/PaperShare.git");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  const handleCopyMcp = async () => {
    try {
      await navigator.clipboard.writeText(
        mcpTab === "mcp" ? MCP_SNIPPET : SKILL_SNIPPET
      );
      setCopiedMcp(true);
      setTimeout(() => setCopiedMcp(false), 2000);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#fafafa] text-[#09090b] dark:bg-[#18181b] dark:text-[#f4f4f5]">
      <AsciiOceanBackground />

      {/* Scroll progress hairline */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: smoothProgress }}
        className="fixed top-0 right-0 left-0 z-50 h-[2px] origin-left bg-gradient-to-r from-sky-500 via-indigo-500 to-emerald-500"
      />

      <div className="relative z-10">
      <div className="hidden md:block">
        <Navbar />
      </div>

      {/* 1. Full-Bleed Hero Section */}
      <section className="relative isolate overflow-hidden pt-16 pb-20 sm:pt-24 sm:pb-32">
        {/* Breathing ambient aurora */}
        <motion.div
          aria-hidden="true"
          animate={{
            scale: [1, 1.07, 1],
            opacity: [0.75, 1, 0.75],
          }}
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute -top-36 left-1/2 -z-10 h-[520px] w-[960px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-sky-400/20 via-indigo-400/15 to-emerald-400/20 blur-3xl dark:from-sky-500/15 dark:via-indigo-500/10 dark:to-emerald-500/15"
        />

        <div className="mx-auto max-w-6xl px-5 md:px-8">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE_OUT }}
            className="mx-auto max-w-3xl text-center"
          >
            <motion.a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              className="inline-flex items-center gap-2 rounded-full bg-black/[0.045] px-4 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-black/[0.08] dark:bg-white/[0.07] dark:text-zinc-300 dark:hover:bg-white/[0.12]"
            >
              <GithubIcon size={14} />
              <span>开源校园资料共享平台 · MIT License</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-60" />
            </motion.a>

            <h1 className="mt-7 text-4xl font-bold tracking-tight text-zinc-950 sm:text-6xl sm:leading-[1.1] dark:text-white">
              让每一份校园学习资料
              <span className="mt-1 block bg-gradient-to-r from-sky-500 via-indigo-500 to-emerald-500 bg-clip-text text-transparent">
                流动起来，触手可及
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-zinc-600 sm:text-lg dark:text-zinc-400">
              PaperShare 是专为高校学子打造的开源资料共享社区。
              上传即自动生成高清首页预览，结合 DeepSeek AI 智能审核与摘要，
              让复习资料、历年真题与实验报告清晰呈现、自由共享。
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
              <motion.button
                type="button"
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => navigate("/")}
                className="inline-flex items-center gap-2 rounded-full bg-zinc-950 px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-zinc-950/15 transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:shadow-white/10 dark:hover:bg-zinc-200"
              >
                <span>进入资料库</span>
                <ArrowRight className="h-4 w-4" />
              </motion.button>

              <motion.a
                href={REPO_URL}
                target="_blank"
                rel="noreferrer"
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                className="inline-flex items-center gap-2 rounded-full bg-white/80 px-7 py-3.5 text-sm font-semibold text-zinc-900 shadow-sm backdrop-blur transition-colors hover:bg-white dark:bg-zinc-800/80 dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                <GithubIcon size={16} />
                <span>GitHub 源码仓库</span>
              </motion.a>
            </div>
          </motion.div>

          {/* Floating Stage Visual — 3D Tilt + Colorful aurora + Scroll Parallax */}
          <motion.div
            ref={heroStageRef}
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.15, ease: EASE_OUT }}
            style={{ y: heroStageY, scale: heroStageScale }}
            className="relative mx-auto mt-16 max-w-5xl will-change-transform"
          >
            {/* Breathing colorful aurora glow behind the preview */}
            <motion.div
              aria-hidden="true"
              animate={{
                scale: [1, 1.03, 1],
                opacity: [0.7, 0.95, 0.7],
              }}
              transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
              className="pointer-events-none absolute -inset-4 -z-10 rounded-[2.5rem] bg-gradient-to-r from-sky-400/25 via-indigo-500/20 to-emerald-400/25 blur-2xl dark:from-sky-500/25 dark:via-indigo-500/25 dark:to-emerald-500/25"
            />

            <TiltFrame
              onClick={() =>
                setLightbox({
                  src: previewTheme === "light" ? homeLightImg : homeDarkImg,
                  alt:
                    previewTheme === "light"
                      ? "PaperShare 日间模式首页预览"
                      : "PaperShare 炭黑暗夜模式首页预览",
                })
              }
              className="shadow-[0_28px_80px_-18px_rgba(56,189,248,0.22),0_16px_40px_-12px_rgba(99,102,241,0.18)] dark:shadow-[0_28px_80px_-18px_rgba(56,189,248,0.2),0_16px_40px_-12px_rgba(16,185,129,0.15)]"
            >
              <AnimatePresence mode="wait">
                <motion.img
                  key={previewTheme}
                  src={previewTheme === "light" ? homeLightImg : homeDarkImg}
                  alt="PaperShare 平台界面预览"
                  initial={{ opacity: 0, scale: 1.015 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.99 }}
                  transition={{ duration: 0.28, ease: EASE_OUT }}
                  className="w-full object-cover"
                />
              </AnimatePresence>
              <div className="pointer-events-none absolute right-4 bottom-4 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white opacity-0 backdrop-blur transition group-hover:opacity-100">
                <Maximize2 className="h-3.5 w-3.5" />
                <span>点击查看大图</span>
              </div>
            </TiltFrame>

            {/* Interactive Light / Dark Mode Sliding Pill */}
            <div className="mt-7 flex items-center justify-center">
              <div className="inline-flex items-center gap-1 rounded-full bg-black/[0.045] p-1 backdrop-blur dark:bg-white/[0.06]">
                {(
                  [
                    { id: "light", label: "日间极简", icon: Sun },
                    { id: "dark", label: "炭黑暗夜", icon: Moon },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = previewTheme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPreviewTheme(opt.id)}
                      className={`relative inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? "text-white dark:text-zinc-900"
                          : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="themePill"
                          transition={{
                            type: "spring",
                            stiffness: 380,
                            damping: 30,
                          }}
                          className="absolute inset-0 -z-10 rounded-full bg-zinc-900 shadow-sm dark:bg-white"
                        />
                      )}
                      <Icon className="h-3.5 w-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Alternating Editorial Feature: AI Review & Security */}
      <section className="relative py-20 sm:py-28">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 md:grid-cols-12 md:gap-16 md:px-8">
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.18 }}
            transition={{ duration: 0.65, ease: EASE_OUT }}
            className="md:col-span-6"
          >
            <TiltFrame
              onClick={() => setSsrCardOpen(true)}
              maxTilt={10}
              holoCard
              className="bg-gradient-to-br from-sky-500/25 via-fuchsia-500/20 to-amber-400/25 p-[3px] shadow-[0_24px_60px_-15px_rgba(99,102,241,0.28)]"
            >
              <div className="relative overflow-hidden rounded-[calc(1.5rem-3px)] bg-white dark:bg-zinc-900">
                <img
                  src={aiReviewVisual}
                  alt="DeepSeek AI 智能审核与内容防护"
                  className="w-full rounded-[calc(1.5rem-3px)] object-cover"
                />
                {/* Sweeping rainbow holo foil beam */}
                <motion.div
                  aria-hidden="true"
                  animate={{ x: ["-130%", "240%"] }}
                  transition={{
                    duration: 2.8,
                    repeat: Infinity,
                    repeatDelay: 2.4,
                    ease: "easeInOut",
                  }}
                  className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-cyan-300/40 via-fuchsia-400/35 to-transparent mix-blend-screen"
                />
              </div>
              <div className="pointer-events-none absolute right-5 bottom-5 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white opacity-0 backdrop-blur transition group-hover:opacity-100">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>点击展开 SSR 闪卡</span>
              </div>
            </TiltFrame>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.18 }}
            transition={{ duration: 0.65, delay: 0.1, ease: EASE_OUT }}
            className="md:col-span-6"
          >
            <span className="text-xs font-semibold tracking-widest text-indigo-600 uppercase dark:text-indigo-400">
              AI-Powered Quality Gate
            </span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-white">
              DeepSeek 智能审核，
              <br />
              让好资料一眼可见
            </h2>
            <p className="mt-5 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
              每次上传都会经过 DeepSeek 大模型的自动语义分析：过滤广告与无关水贴，
              自动归纳资料核心提纲与学科分类，大幅降低人工整理成本，让同学们把时间真正花在学习上。
            </p>

            <div className="mt-8 grid grid-cols-2 gap-6">
              <div>
                <div className="text-2xl font-bold text-zinc-950 dark:text-white">
                  PDF &amp; Word
                </div>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                  自动转码提取首页高清封面
                </p>
              </div>
              <div>
                <div className="text-2xl font-bold text-zinc-950 dark:text-white">
                  5 次 / 5 分钟
                </div>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                  单账户限流保护，防止恶意刷取
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 3. Alternating Editorial Feature: Immersive Document Preview */}
      <section className="relative py-20 sm:py-28">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-transparent via-zinc-100/70 to-transparent dark:via-white/[0.02]"
        />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 md:grid-cols-12 md:gap-16 md:px-8">
          <motion.div
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.18 }}
            transition={{ duration: 0.65, ease: EASE_OUT }}
            className="order-2 md:order-1 md:col-span-5"
          >
            <span className="text-xs font-semibold tracking-widest text-emerald-600 uppercase dark:text-emerald-400">
              Instant First-Page Preview
            </span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-white">
              先看清内容，
              <br />
              再决定是否下载
            </h2>
            <p className="mt-5 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
              资料详情页直接展示清晰的高清首页预览图与完整信息，不再盲目下载「标题党」文件。
              支持无限滚动瀑布流浏览与关键词检索，移动端和桌面端同样顺滑。
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <motion.button
                type="button"
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => navigate("/")}
                className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white shadow-md shadow-emerald-600/20 transition-colors hover:bg-emerald-500"
              >
                <Download className="h-4 w-4" />
                <span>立即浏览资料</span>
              </motion.button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.18 }}
            transition={{ duration: 0.65, delay: 0.1, ease: EASE_OUT }}
            className="order-1 md:order-2 md:col-span-7"
          >
            <TiltFrame
              onClick={() =>
                setLightbox({
                  src: fileDetailImg,
                  alt: "PaperShare 资料详情与高清封面预览",
                })
              }
              className="shadow-[0_28px_80px_-20px_rgba(15,23,42,0.2)] dark:shadow-[0_28px_80px_-20px_rgba(0,0,0,0.6)]"
            >
              <img
                src={fileDetailImg}
                alt="PaperShare 资料详情与高清封面预览"
                className="w-full object-cover"
              />
              <div className="pointer-events-none absolute right-4 bottom-4 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white opacity-0 backdrop-blur transition group-hover:opacity-100">
                <Maximize2 className="h-3.5 w-3.5" />
                <span>点击查看大图</span>
              </div>
            </TiltFrame>
          </motion.div>
        </div>
      </section>

      {/* 3.5 Mobile App Showcase (Screenshots + Android/iOS Download & QR) */}
      <section id="app-download" className="relative py-20 sm:py-28">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-transparent via-emerald-500/[0.03] to-transparent dark:via-emerald-500/[0.04]"
        />
        <div className="mx-auto max-w-6xl px-5 md:px-8">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.18 }}
            transition={{ duration: 0.6, ease: EASE_OUT }}
            className="flex flex-col justify-between gap-6 md:flex-row md:items-end"
          >
            <div className="max-w-2xl">
              <span className="text-xs font-semibold tracking-widest text-emerald-600 uppercase dark:text-emerald-400">
                Native Mobile Experience
              </span>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-white">
                原生移动客户端，
                <br />
                随时随地翻阅与下载
              </h2>
              <p className="mt-4 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
                已在 GitHub Releases 同步发布 Android APK 与 iOS IPA 安装包，
                在手机上同样拥有丝滑的资料瀑布流、高清首页预览与文件管理体验。
              </p>
            </div>

            <a
              href={releases.releases_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-2 self-start rounded-full bg-black/[0.05] px-5 py-2.5 text-xs font-semibold text-zinc-800 transition hover:bg-black/[0.09] md:self-auto dark:bg-white/[0.08] dark:text-zinc-200 dark:hover:bg-white/[0.14]"
            >
              <Smartphone className="h-4 w-4 text-emerald-500" />
              <span>前往 GitHub Releases 查看全部版本</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-60" />
            </a>
          </motion.div>

          {/* Mobile Screenshots Gallery */}
          {MOBILE_SCREENSHOTS.length > 0 && (
            <div className="mt-12 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
              {MOBILE_SCREENSHOTS.map((shot, idx) => (
                <motion.div
                  key={shot.src}
                  initial={{ opacity: 0, y: 26 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{
                    duration: 0.55,
                    delay: idx * 0.08,
                    ease: EASE_OUT,
                  }}
                >
                  <TiltFrame
                    maxTilt={7}
                    onClick={() =>
                      setLightbox({
                        src: shot.src,
                        alt: shot.alt,
                      })
                    }
                    className="rounded-[1.75rem] bg-zinc-950/5 p-1.5 shadow-[0_24px_60px_-18px_rgba(15,23,42,0.2)] dark:bg-white/[0.06] dark:shadow-[0_24px_60px_-18px_rgba(0,0,0,0.65)]"
                  >
                    <img
                      src={shot.src}
                      alt={shot.alt}
                      className="aspect-[9/19.5] w-full rounded-[1.45rem] object-cover"
                    />
                    <div className="pointer-events-none absolute right-3 bottom-3 z-20 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 backdrop-blur transition group-hover:opacity-100">
                      <Maximize2 className="h-3 w-3" />
                      <span>大图</span>
                    </div>
                  </TiltFrame>
                </motion.div>
              ))}
            </div>
          )}

          {/* Download Buttons + QR Codes */}
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {/* Android APK */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.55, ease: EASE_OUT }}
              className="flex flex-col items-center justify-between gap-6 rounded-3xl bg-white/80 p-6 shadow-[0_20px_50px_-20px_rgba(16,185,129,0.2)] backdrop-blur sm:flex-row dark:bg-zinc-900/75"
            >
              <div className="text-center sm:text-left">
                <div className="inline-flex items-center gap-2">
                  <span className="rounded-full bg-emerald-500/15 px-3 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    Android 客户端
                  </span>
                  {releases.android.version && (
                    <span className="font-mono text-xs text-zinc-400">
                      {releases.android.version}
                    </span>
                  )}
                </div>
                <h3 className="mt-3 text-xl font-bold text-zinc-950 dark:text-white">
                  下载 Android APK
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  扫码或在安卓手机上直接点击下载，安装即可使用。
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2.5 sm:justify-start">
                  <a
                    href={releases.android.download_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>下载 APK</span>
                  </a>
                  <a
                    href={releases.android.release_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-4 py-2.5 text-xs font-medium text-zinc-700 transition hover:bg-black/[0.09] dark:bg-white/[0.08] dark:text-zinc-200"
                  >
                    <span>Release 页面</span>
                    <ExternalLink className="h-3 w-3 opacity-60" />
                  </a>
                </div>
              </div>

              <div className="hidden shrink-0 flex-col items-center sm:flex">
                <div className="rounded-2xl bg-white p-2.5 shadow-sm">
                  <QRCodeSVG
                    value={releases.android.download_url}
                    size={104}
                    level="M"
                  />
                </div>
                <span className="mt-1.5 text-[10px] text-zinc-400">
                  手机扫码下载
                </span>
              </div>
            </motion.div>

            {/* iOS IPA */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.55, delay: 0.08, ease: EASE_OUT }}
              className="flex flex-col items-center justify-between gap-6 rounded-3xl bg-white/80 p-6 shadow-[0_20px_50px_-20px_rgba(56,189,248,0.2)] backdrop-blur sm:flex-row dark:bg-zinc-900/75"
            >
              <div className="text-center sm:text-left">
                <div className="inline-flex items-center gap-2">
                  <span className="rounded-full bg-sky-500/15 px-3 py-0.5 text-xs font-semibold text-sky-600 dark:text-sky-400">
                    iOS 客户端
                  </span>
                  {releases.ios.version && (
                    <span className="font-mono text-xs text-zinc-400">
                      {releases.ios.version}
                    </span>
                  )}
                </div>
                <h3 className="mt-3 text-xl font-bold text-zinc-950 dark:text-white">
                  下载 iOS IPA
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  提供未签名 IPA 包，支持 AltStore / TrollStore 或个人自签安装。
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2.5 sm:justify-start">
                  <a
                    href={releases.ios.download_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-5 py-2.5 text-xs font-semibold text-white shadow-md transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>下载 IPA</span>
                  </a>
                  <a
                    href={releases.ios.release_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-4 py-2.5 text-xs font-medium text-zinc-700 transition hover:bg-black/[0.09] dark:bg-white/[0.08] dark:text-zinc-200"
                  >
                    <span>Release 页面</span>
                    <ExternalLink className="h-3 w-3 opacity-60" />
                  </a>
                </div>
              </div>

              <div className="hidden shrink-0 flex-col items-center sm:flex">
                <div className="rounded-2xl bg-white p-2.5 shadow-sm">
                  <QRCodeSVG
                    value={releases.ios.download_url}
                    size={104}
                    level="M"
                  />
                </div>
                <span className="mt-1.5 text-[10px] text-zinc-400">
                  手机扫码下载
                </span>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 4. Borderless 2x2 Capability Strip */}
      <section className="py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-5 md:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, ease: EASE_OUT }}
            className="max-w-2xl"
          >
            <span className="text-xs font-semibold tracking-widest text-sky-600 uppercase dark:text-sky-400">
              Built for Students &amp; Self-Hosters
            </span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-white">
              轻巧架构，开箱即用的全部能力
            </h2>
          </motion.div>

          <div className="mt-14 grid gap-x-12 gap-y-12 sm:grid-cols-2">
            {HIGHLIGHTS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 22 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{
                    duration: 0.5,
                    delay: idx * 0.08,
                    ease: EASE_OUT,
                  }}
                  whileHover={{ x: 4 }}
                  className="group flex gap-5"
                >
                  <motion.div
                    whileHover={{ scale: 1.14, rotate: -6 }}
                    transition={{ type: "spring", stiffness: 360, damping: 18 }}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500/15 to-indigo-500/15 text-sky-600 dark:text-sky-400"
                  >
                    <Icon className="h-5 w-5" />
                  </motion.div>
                  <div>
                    <h3 className="text-lg font-semibold text-zinc-950 transition-colors group-hover:text-sky-600 dark:text-white dark:group-hover:text-sky-400">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {item.desc}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4.5 AI Ecosystem: MCP & Agent Skill Showcase */}
      <section className="relative py-20 sm:py-28">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-transparent via-sky-500/[0.035] to-transparent dark:via-sky-500/[0.04]"
        />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 md:grid-cols-12 md:gap-14 md:px-8">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.18 }}
            transition={{ duration: 0.6, ease: EASE_OUT }}
            className="md:col-span-5"
          >
            <span className="text-xs font-semibold tracking-widest text-sky-600 uppercase dark:text-sky-400">
              MCP &amp; Agent Skill Ready
            </span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-white">
              接入你的 AI 工作流，
              <br />
              对话即可检索资料
            </h2>
            <p className="mt-5 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
              PaperShare 原生提供只读{" "}
              <code className="rounded bg-black/[0.05] px-1.5 py-0.5 font-mono text-xs dark:bg-white/[0.08]">
                Streamable HTTP MCP
              </code>{" "}
              服务端点与通用{" "}
              <code className="rounded bg-black/[0.05] px-1.5 py-0.5 font-mono text-xs dark:bg-white/[0.08]">
                SKILL.md
              </code>
              。在 Claude Desktop、Cursor、Antigravity 或 OpenCode 中配置后，
              即可直接让 AI 帮你检索课程试卷、读取资料摘要并生成复习提纲。
            </p>

            <div className="mt-6 flex flex-wrap gap-2">
              {MCP_TOOLS.map((tool) => (
                <span
                  key={tool}
                  className="rounded-full bg-black/[0.045] px-3 py-1 font-mono text-xs text-zinc-700 dark:bg-white/[0.07] dark:text-zinc-300"
                >
                  {tool}
                </span>
              ))}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.18 }}
            transition={{ duration: 0.6, delay: 0.08, ease: EASE_OUT }}
            className="md:col-span-7"
          >
            <div className="relative overflow-hidden rounded-3xl bg-zinc-950 p-5 text-zinc-100 shadow-[0_24px_70px_-15px_rgba(14,165,233,0.22)] sm:p-6 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative z-0 inline-flex items-center gap-1 rounded-full bg-white/[0.1] p-1">
                  {(
                    [
                      { id: "mcp", label: "MCP 配置" },
                      { id: "skill", label: "Agent Skill" },
                    ] as const
                  ).map((tab) => {
                    const active = mcpTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setMcpTab(tab.id)}
                        className={`relative rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
                          active ? "text-zinc-950" : "text-zinc-300 hover:text-white"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="mcpTabPill"
                            transition={{
                              type: "spring",
                              stiffness: 380,
                              damping: 30,
                            }}
                            className="absolute inset-0 z-0 rounded-full bg-white shadow-sm"
                          />
                        )}
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={handleCopyMcp}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/20"
                >
                  {copiedMcp ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>已复制</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{mcpTab === "mcp" ? "复制配置" : "复制提示词"}</span>
                    </>
                  )}
                </motion.button>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={mcpTab}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  className="relative mt-5 overflow-hidden rounded-2xl bg-black/40"
                >
                  <pre
                    className={`p-4 font-mono text-xs leading-relaxed text-sky-200 sm:text-[13px] ${
                      mcpTab === "skill"
                        ? "max-h-44 overflow-hidden whitespace-pre-wrap break-words"
                        : "overflow-x-auto"
                    }`}
                  >
                    <code>{mcpTab === "mcp" ? MCP_SNIPPET : SKILL_SNIPPET}</code>
                  </pre>
                  {mcpTab === "skill" && (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-center bg-gradient-to-t from-zinc-950 via-zinc-950/85 to-transparent pt-10 pb-3">
                      <span className="text-[11px] text-zinc-400">
                        已折叠完整 Skill 规范 · 点击右上角即可一键复制全文
                      </span>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 5. Minimalist Tech Stack Row (No heavy boxes) */}
      <section className="py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-5 md:px-8">
          <div className="grid gap-10 border-t border-zinc-200/70 pt-14 md:grid-cols-3 dark:border-zinc-800/80">
            {STACK_GROUPS.map((group, idx) => (
              <motion.div
                key={group.eyebrow}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: 0.5,
                  delay: idx * 0.1,
                  ease: EASE_OUT,
                }}
              >
                <div className="text-xs font-semibold tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
                  {group.eyebrow}
                </div>
                <div className="mt-2 text-lg font-semibold text-zinc-950 dark:text-white">
                  {group.title}
                </div>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {group.desc}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Open-Source Deployment CTA Band */}
      <section className="pb-16 pt-8 sm:pb-24">
        <div className="mx-auto max-w-6xl px-5 md:px-8">
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.18 }}
            transition={{ duration: 0.65, ease: EASE_OUT }}
            className="relative overflow-hidden rounded-[2rem] bg-zinc-950 px-6 py-14 text-white shadow-2xl sm:px-14 sm:py-20 dark:bg-zinc-900"
          >
            <motion.div
              aria-hidden="true"
              animate={{ scale: [1, 1.15, 1], opacity: [0.22, 0.35, 0.22] }}
              transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
              className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-sky-500/25 blur-3xl"
            />
            <motion.div
              aria-hidden="true"
              animate={{ scale: [1.1, 1, 1.1], opacity: [0.18, 0.3, 0.18] }}
              transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
              className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-emerald-500/20 blur-3xl"
            />

            <div className="relative mx-auto max-w-3xl text-center">
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                100% 开源，五分钟部署你自己的校园资料库
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-base">
                完整前后端源码已托管于 GitHub，支持 Docker / GitHub Actions 一键自动化构建发布。
                欢迎 Star、Fork 或提交 PR 共建更好的学习共享生态。
              </p>

              {/* Copyable Clone Command */}
              <div className="mx-auto mt-8 flex max-w-xl items-center justify-between gap-3 rounded-2xl bg-white/[0.08] px-4 py-3 text-left backdrop-blur">
                <code className="truncate font-mono text-xs text-zinc-200 sm:text-sm">
                  git clone https://github.com/YYY887/PaperShare.git
                </code>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={handleCopyClone}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>已复制</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>复制</span>
                    </>
                  )}
                </motion.button>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <motion.a
                  href={REPO_URL}
                  target="_blank"
                  rel="noreferrer"
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
                >
                  <GithubIcon size={16} />
                  <span>前往 GitHub 点亮 Star</span>
                </motion.a>
                <motion.button
                  type="button"
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => navigate("/")}
                  className="inline-flex items-center gap-2 rounded-full bg-white/10 px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/20"
                >
                  <span>立即在线体验</span>
                  <ArrowRight className="h-4 w-4" />
                </motion.button>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Lightbox Image Modal */}
      <AnimatePresence>
        {ssrCardOpen && (
          <SSRWhaleCardModal
            imageSrc={aiReviewVisual}
            onClose={() => setSsrCardOpen(false)}
          />
        )}
        {lightbox && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setLightbox(null)}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/80 p-4 backdrop-blur-md sm:p-8"
          >
            <motion.button
              type="button"
              aria-label="关闭大图"
              whileHover={{ scale: 1.08, rotate: 90 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => setLightbox(null)}
              className="absolute top-4 right-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 sm:top-6 sm:right-6"
            >
              <X className="h-5 w-5" />
            </motion.button>

            <motion.img
              initial={{ scale: 0.94, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 12 }}
              transition={{ duration: 0.24, ease: EASE_OUT }}
              src={lightbox.src}
              alt={lightbox.alt}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[86vh] max-w-[94vw] rounded-2xl object-contain shadow-2xl"
            />

            <div className="mt-3 text-center text-xs text-zinc-300 sm:text-sm">
              {lightbox.alt} · 点击空白处或按 ESC 关闭
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </div>
  );
}
