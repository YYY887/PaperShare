import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import { ArrowLeft, MailCheck, RefreshCw } from "lucide-react";

export interface OtpField7Props {
  value?: string;
  onChange?: (value: string) => void;
  onComplete?: (value: string) => void;
  length?: number;
  email?: string;
  title?: string;
  description?: string;
  countdown?: number;
  sendingCode?: boolean;
  onResend?: () => void;
  onBack?: () => void;
  backLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function OtpField7({
  value = "",
  onChange,
  onComplete,
  length = 6,
  email,
  title = "输入邮箱验证码",
  description,
  countdown = 0,
  sendingCode = false,
  onResend,
  onBack,
  backLabel = "返回修改信息",
  disabled = false,
  className = "",
}: OtpField7Props) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputsRef.current[0]?.focus();
    }, 120);
    return () => window.clearTimeout(timer);
  }, []);

  const updateValue = (nextDigits: string[]) => {
    const joined = nextDigits.join("").slice(0, length);
    onChange?.(joined);
    if (joined.length === length) {
      onComplete?.(joined);
    }
  };

  const handleInputChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[idx] = "";
      updateValue(next);
      return;
    }

    // 支持一次性粘贴/自动填充多位
    if (cleaned.length > 1) {
      const next = [...digits];
      for (let i = 0; i < cleaned.length && idx + i < length; i++) {
        next[idx + i] = cleaned[i];
      }
      updateValue(next);
      const focusIdx = Math.min(length - 1, idx + cleaned.length);
      inputsRef.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[idx] = cleaned[0];
    updateValue(next);
    if (idx < length - 1) {
      inputsRef.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (digits[idx]) {
        const next = [...digits];
        next[idx] = "";
        updateValue(next);
      } else if (idx > 0) {
        const next = [...digits];
        next[idx - 1] = "";
        updateValue(next);
        inputsRef.current[idx - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === "ArrowLeft" && idx > 0) {
      inputsRef.current[idx - 1]?.focus();
    } else if (e.key === "ArrowRight" && idx < length - 1) {
      inputsRef.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    e.preventDefault();
    const next = Array.from({ length }, (_, i) => pasted[i] ?? "");
    updateValue(next);
    const focusIdx = Math.min(length - 1, pasted.length);
    inputsRef.current[focusIdx]?.focus();
  };

  const half = Math.floor(length / 2);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={`space-y-5 ${className}`}
    >
      {/* 头部图标与邮箱提示 */}
      <div className="flex flex-col items-center text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200/80 bg-zinc-100/80 text-zinc-800 shadow-xs dark:border-zinc-700/80 dark:bg-zinc-800/80 dark:text-zinc-100">
          <MailCheck className="h-5 w-5" />
        </div>
        <h2 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          {title}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          {description ||
            (email
              ? `已向 ${email} 发送 ${length} 位数字验证码`
              : `请输入收到的 ${length} 位数字验证码`)}
        </p>
      </div>

      {/* 6 位分段 OTP 输入框（3 - 3） */}
      <div className="flex items-center justify-center gap-1.5 sm:gap-2">
        {digits.map((digit, idx) => (
          <div key={idx} className="flex items-center gap-1.5 sm:gap-2">
            {idx === half && (
              <span className="mx-0.5 text-sm font-semibold text-zinc-300 dark:text-zinc-600">
                -
              </span>
            )}
            <input
              ref={(el) => {
                inputsRef.current[idx] = el;
              }}
              aria-label={`验证码第 ${idx + 1} 位`}
              autoComplete={idx === 0 ? "one-time-code" : "off"}
              className="h-12 w-10 rounded-xl border border-zinc-200/90 bg-white text-center font-mono text-lg font-bold text-zinc-900 shadow-xs transition-all outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/15 disabled:opacity-50 sm:h-13 sm:w-11 dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-100 dark:focus:border-zinc-200 dark:focus:ring-white/15"
              disabled={disabled}
              inputMode="numeric"
              maxLength={length}
              pattern="[0-9]*"
              type="text"
              value={digit}
              onChange={(e) => handleInputChange(idx, e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              onPaste={handlePaste}
            />
          </div>
        ))}
      </div>

      {/* 重发与返回修改 */}
      <div className="flex items-center justify-between text-xs">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </button>
        ) : (
          <span />
        )}

        {onResend && (
          <button
            type="button"
            disabled={sendingCode || countdown > 0}
            onClick={onResend}
            className="inline-flex items-center gap-1 font-medium text-zinc-700 transition-colors hover:text-zinc-950 disabled:cursor-not-allowed disabled:text-zinc-400 dark:text-zinc-300 dark:hover:text-white dark:disabled:text-zinc-600"
          >
            <RefreshCw className={`h-3 w-3 ${sendingCode ? "animate-spin" : ""}`} />
            <span>
              {countdown > 0
                ? `${countdown}s 后可重发`
                : sendingCode
                  ? "发送中..."
                  : "重新发送验证码"}
            </span>
          </button>
        )}
      </div>
    </motion.div>
  );
}

export default OtpField7;
