import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, Check, Copy, ExternalLink, X } from "lucide-react";

const STORAGE_KEY = "papershare_wechat_tip_dismissed";

export function WechatBrowserTip() {
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent || "";
    const isWechat = /MicroMessenger/i.test(ua);
    const dismissed = sessionStorage.getItem(STORAGE_KEY) === "1";
    if (isWechat && !dismissed) {
      setVisible(true);
    }
  }, []);

  const handleClose = () => {
    sessionStorage.setItem(STORAGE_KEY, "1");
    setVisible(false);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-5 backdrop-blur-sm"
        >
          {/* Animated arrow pointing to WeChat top-right "..." menu */}
          <motion.div
            animate={{ y: [0, -6, 0], x: [0, 4, 0] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none fixed top-4 right-5 flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-white backdrop-blur"
          >
            <span>点击右上角「···」</span>
            <ArrowUpRight className="h-4 w-4 text-emerald-400" />
          </motion.div>

          <motion.div
            initial={{ scale: 0.92, opacity: 0, y: 16 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 12 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            className="relative w-full max-w-sm overflow-hidden rounded-3xl bg-white p-6 text-zinc-900 shadow-2xl dark:bg-zinc-900 dark:text-zinc-100"
          >
            <button
              type="button"
              aria-label="关闭提示"
              onClick={handleClose}
              className="absolute top-4 right-4 inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <ExternalLink className="h-6 w-6" />
            </div>

            <h3 className="mt-4 text-lg font-bold tracking-tight">
              当前环境在微信中
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              微信内置浏览器可能无法正常完成文件下载操作。请点击右上角
              <span className="mx-1 font-semibold text-zinc-900 dark:text-white">
                「···」
              </span>
              选择
              <span className="mx-1 font-semibold text-emerald-600 dark:text-emerald-400">
                「在默认浏览器中打开」
              </span>
              后，再进行登录账号和下载操作。
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    <span>链接已复制，请到浏览器粘贴</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>复制当前页面链接</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleClose}
                className="inline-flex w-full items-center justify-center rounded-2xl bg-zinc-100 px-4 py-2.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              >
                我知道了，先继续浏览
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
