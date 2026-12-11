import { useEffect, useRef, useState } from "react";
import { useNavigate, Link as RouterLink } from "react-router-dom";
import { Card } from "@heroui/react/card";
import { Button } from "@heroui/react/button";
import { TextField } from "@heroui/react/textfield";
import { Input } from "@heroui/react/input";
import { Label } from "@heroui/react/label";
import { Form } from "@heroui/react/form";
import { Tabs } from "@heroui/react/tabs";
import { motion, AnimatePresence } from "motion/react";
import {
  User as UserIcon,
  Mail,
  Lock,
  ArrowRight,
  ArrowLeft,
  KeyRound,
} from "lucide-react";

import api from "@/utils/api";
import { useAuth } from "@/contexts/AuthContext";
import { extractError, toastError, toastSuccess } from "@/utils/toast";
import logoImg from "@/assets/icons/logo.png";
import bgImg from "@/assets/icons/back.png";
import bgNightImg from "@/assets/icons/back-night.png";
import OtpField7 from "@/components/ui/p-otp-field-7";

type AuthMode = "login" | "login-code" | "register" | "forgot";

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, loginByCode, register, resetPassword } = useAuth();
  const [mode, setMode] = useState<AuthMode>("login");
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    identifier: "",
    email: "",
    username: "",
    password: "",
    confirmPassword: "",
    code: "",
    newPassword: "",
  });

  // 验证码倒计时 & 分步验证码视图
  const [countdown, setCountdown] = useState(0);
  const [sendingCode, setSendingCode] = useState(false);
  const [agreePolicy, setAgreePolicy] = useState(false);
  const [otpStep, setOtpStep] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  const startCountdown = (seconds = 60) => {
    setCountdown(seconds);
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          if (timerRef.current) window.clearInterval(timerRef.current);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
  };

  const update = (field: keyof typeof form, value: string) => {
    setForm((p) => ({ ...p, [field]: value }));
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const switchMode = (m: AuthMode) => {
    setMode(m);
    setOtpStep(false);
    setFieldErrors({});
    setForm((p) => ({ ...p, code: "" }));
  };

  const validateRegisterInputs = (): boolean => {
    const errors: Record<string, string> = {};
    const username = form.username.trim();
    const email = form.email.trim();

    if (!username) {
      errors.username = "请输入用户名";
    } else if (username.length < 2 || username.length > 20) {
      errors.username = "用户名长度需在 2-20 个字符之间";
    } else if (/@|\s/.test(username)) {
      errors.username = "用户名不能包含 @ 或空格";
    }

    if (!email) {
      errors.email = "请输入邮箱地址";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = "请输入有效的邮箱地址";
    }

    if (!form.password) {
      errors.password = "请输入密码";
    } else if (form.password.length < 6) {
      errors.password = "密码至少需要 6 位";
    }

    if (!form.confirmPassword) {
      errors.confirmPassword = "请再次输入密码";
    } else if (form.password !== form.confirmPassword) {
      errors.confirmPassword = "两次输入的密码不一致";
    }

    setFieldErrors(errors);
    const firstMsg = Object.values(errors)[0];
    if (firstMsg) {
      toastError({ message: firstMsg });
      return false;
    }

    if (!agreePolicy) {
      toastError({ message: "请先勾选同意《用户协议》和《隐私政策》" });
      return false;
    }
    return true;
  };

  const handleSendCode = async (): Promise<boolean> => {
    if (!form.email) {
      toastError({ message: "请先输入邮箱" });
      return false;
    }
    setSendingCode(true);
    try {
      await api.post("/auth/send-code", { email: form.email });
      toastSuccess("验证码已发送", "请查收邮箱");
      startCountdown(60);
      return true;
    } catch (err) {
      toastError(err, "发送失败");
      return false;
    } finally {
      setSendingCode(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "login") {
        if (!form.identifier.trim() || !form.password) {
          toastError({ message: "请填写账号和密码" });
          setLoading(false);

          return;
        }
        await login(form.identifier.trim(), form.password);
        toastSuccess("登录成功");
        navigate("/");
      } else if (mode === "login-code") {
        if (!otpStep) {
          if (!form.email.trim()) {
            toastError({ message: "请输入邮箱" });
            setLoading(false);
            return;
          }
          if (countdown === 0) {
            const ok = await handleSendCode();
            if (!ok) {
              setLoading(false);
              return;
            }
          }
          setOtpStep(true);
          setLoading(false);
          return;
        }
        if (!form.code || form.code.trim().length < 4) {
          toastError({ message: "请输入完整的邮箱验证码" });
          setLoading(false);

          return;
        }
        await loginByCode(form.email.trim(), form.code.trim());
        toastSuccess("登录成功");
        navigate("/");
      } else if (mode === "register") {
        if (!otpStep) {
          if (!validateRegisterInputs()) {
            setLoading(false);
            return;
          }

          // 预检查用户名和邮箱是否已被占用，有问题直接拦截并反馈
          try {
            await api.post("/auth/check-register", {
              username: form.username.trim(),
              email: form.email.trim(),
            });
          } catch (checkErr: any) {
            const detail = extractError(checkErr, "信息校验未通过");
            if (detail.includes("用户名")) {
              setFieldErrors((prev) => ({ ...prev, username: detail }));
            } else if (detail.includes("邮箱")) {
              setFieldErrors((prev) => ({ ...prev, email: detail }));
            }
            toastError(checkErr, detail);
            setLoading(false);
            return;
          }

          if (countdown === 0) {
            const ok = await handleSendCode();
            if (!ok) {
              setLoading(false);
              return;
            }
          }
          setOtpStep(true);
          setLoading(false);
          return;
        }
        if (!form.code || form.code.trim().length < 4) {
          toastError({ message: "请输入完整的邮箱验证码" });
          setLoading(false);

          return;
        }
        await register(
          form.username,
          form.email,
          form.password,
          form.code.trim(),
        );
        toastSuccess("注册成功", "已自动登录");
        navigate("/");
      } else {
        if (!otpStep) {
          if (!form.email.trim()) {
            toastError({ message: "请输入注册邮箱" });
            setLoading(false);
            return;
          }
          if (!form.newPassword || form.newPassword.length < 6) {
            toastError({ message: "新密码至少需要 6 位" });
            setLoading(false);
            return;
          }
          if (form.newPassword !== form.confirmPassword) {
            toastError({ message: "两次输入的密码不一致" });
            setLoading(false);
            return;
          }
          if (countdown === 0) {
            const ok = await handleSendCode();
            if (!ok) {
              setLoading(false);
              return;
            }
          }
          setOtpStep(true);
          setLoading(false);
          return;
        }
        if (!form.code || form.code.trim().length < 4) {
          toastError({ message: "请输入完整的邮箱验证码" });
          setLoading(false);
          return;
        }
        await resetPassword(form.email, form.code.trim(), form.newPassword);
        toastSuccess("密码已重置", "已自动登录");
        navigate("/");
      }
    } catch (err) {
      toastError(err, extractError(err, "操作失败，请重试"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-cover bg-center bg-no-repeat dark:hidden"
        style={{ backgroundImage: `url(${bgImg})` }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 hidden bg-cover bg-center bg-no-repeat dark:block"
        style={{ backgroundImage: `url(${bgNightImg})` }}
      />

      <motion.div
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 w-full max-w-md"
        initial={{ opacity: 0, y: 24 }}
        transition={{ duration: 0.5, ease: [0.21, 0.47, 0.32, 0.98] }}
      >
        <Card className="spotlight overflow-hidden border border-[var(--border)] shadow-[var(--shadow-lg)]">
          <Card.Header className="flex flex-col items-center gap-3 pb-2 pt-8">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl shadow-md overflow-hidden">
              <img alt="Logo" className="h-full w-full object-contain" src={logoImg} />
            </div>
            <Card.Title className="text-2xl font-semibold tracking-tight">
              {mode === "forgot" ? "找回密码" : "欢迎来到 PaperShare"}
            </Card.Title>
            <Card.Description className="text-sm text-default-500">
              {mode === "login" && "登录账号继续探索"}
              {mode === "login-code" && "使用邮箱验证码快速登录"}
              {mode === "register" && "创建账号开始分享"}
              {mode === "forgot" && "通过邮箱验证码重置密码"}
            </Card.Description>
          </Card.Header>

          <Card.Content className="relative px-6 pb-6 pt-4">
            {/* HeroUI Tabs 切换登录/注册 */}
            {mode !== "forgot" && (
              <Tabs
                className="w-full"
                selectedKey={mode === "login-code" ? "login" : mode}
                onSelectionChange={(k) => switchMode(k as AuthMode)}
              >
                <Tabs.ListContainer>
                  <Tabs.List aria-label="登录或注册">
                    <Tabs.Tab id="login">
                      登录
                      <Tabs.Indicator />
                    </Tabs.Tab>
                    <Tabs.Tab id="register">
                      注册
                      <Tabs.Indicator />
                    </Tabs.Tab>
                  </Tabs.List>
                </Tabs.ListContainer>
              </Tabs>
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={mode}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                initial={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.2 }}
              >
                <Form className="mt-5 space-y-3.5" onSubmit={handleSubmit}>
                  {mode === "login" && (
                    <>
                      <FieldWithIcon
                        autoComplete="username"
                        icon={<UserIcon className="h-4 w-4" />}
                        label="账号"
                        placeholder="用户名或邮箱"
                        value={form.identifier}
                        onChange={(v) => update("identifier", v)}
                      />
                      <FieldWithIcon
                        autoComplete="current-password"
                        icon={<Lock className="h-4 w-4" />}
                        label="密码"
                        placeholder="请输入密码"
                        type="password"
                        value={form.password}
                        onChange={(v) => update("password", v)}
                      />
                      <div className="-mt-1 flex items-center justify-between">
                        <button
                          className="text-[12px] text-default-500 transition-colors hover:text-foreground"
                          type="button"
                          onClick={() => switchMode("login-code")}
                        >
                          验证码登录
                        </button>
                        <button
                          className="text-[12px] text-default-500 transition-colors hover:text-foreground"
                          type="button"
                          onClick={() => switchMode("forgot")}
                        >
                          忘记密码？
                        </button>
                      </div>
                    </>
                  )}

                  {mode === "login-code" && (
                    otpStep ? (
                      <OtpField7
                        countdown={countdown}
                        disabled={loading}
                        email={form.email}
                        sendingCode={sendingCode}
                        title="验证邮箱并登录"
                        value={form.code}
                        onBack={() => setOtpStep(false)}
                        onChange={(v) => update("code", v)}
                        onResend={handleSendCode}
                      />
                    ) : (
                      <>
                        <FieldWithIcon
                          autoComplete="email"
                          icon={<Mail className="h-4 w-4" />}
                          label="邮箱"
                          placeholder="you@example.com"
                          type="email"
                          value={form.email}
                          onChange={(v) => update("email", v)}
                        />
                        <div className="-mt-1 flex justify-end">
                          <button
                            className="text-[12px] text-default-500 transition-colors hover:text-foreground"
                            type="button"
                            onClick={() => switchMode("login")}
                          >
                            密码登录
                          </button>
                        </div>
                      </>
                    )
                  )}

                  {mode === "register" && (
                    otpStep ? (
                      <OtpField7
                        countdown={countdown}
                        disabled={loading}
                        email={form.email}
                        sendingCode={sendingCode}
                        title="输入注册验证码"
                        value={form.code}
                        onBack={() => setOtpStep(false)}
                        onChange={(v) => update("code", v)}
                        onResend={handleSendCode}
                      />
                    ) : (
                      <>
                        <FieldWithIcon
                          autoComplete="username"
                          error={fieldErrors.username}
                          icon={<UserIcon className="h-4 w-4" />}
                          label="用户名"
                          placeholder="2-20 个字符，不可含 @ 或空格"
                          value={form.username}
                          onChange={(v) => update("username", v)}
                        />
                        <FieldWithIcon
                          autoComplete="email"
                          error={fieldErrors.email}
                          icon={<Mail className="h-4 w-4" />}
                          label="邮箱"
                          placeholder="you@example.com"
                          type="email"
                          value={form.email}
                          onChange={(v) => update("email", v)}
                        />
                        <FieldWithIcon
                          autoComplete="new-password"
                          error={fieldErrors.password}
                          icon={<Lock className="h-4 w-4" />}
                          label="密码"
                          placeholder="至少 6 位"
                          type="password"
                          value={form.password}
                          onChange={(v) => update("password", v)}
                        />
                        <FieldWithIcon
                          autoComplete="new-password"
                          error={fieldErrors.confirmPassword}
                          icon={<Lock className="h-4 w-4" />}
                          label="确认密码"
                          placeholder="再次输入密码"
                          type="password"
                          value={form.confirmPassword}
                          onChange={(v) => update("confirmPassword", v)}
                        />
                      </>
                    )
                  )}

                  {mode === "forgot" && (
                    otpStep ? (
                      <OtpField7
                        countdown={countdown}
                        disabled={loading}
                        email={form.email}
                        sendingCode={sendingCode}
                        title="验证邮箱并重置密码"
                        value={form.code}
                        onBack={() => setOtpStep(false)}
                        onChange={(v) => update("code", v)}
                        onResend={handleSendCode}
                      />
                    ) : (
                      <>
                        <FieldWithIcon
                          autoComplete="email"
                          icon={<Mail className="h-4 w-4" />}
                          label="注册邮箱"
                          placeholder="you@example.com"
                          type="email"
                          value={form.email}
                          onChange={(v) => update("email", v)}
                        />
                        <FieldWithIcon
                          autoComplete="new-password"
                          icon={<KeyRound className="h-4 w-4" />}
                          label="新密码"
                          placeholder="至少 6 位"
                          type="password"
                          value={form.newPassword}
                          onChange={(v) => update("newPassword", v)}
                        />
                        <FieldWithIcon
                          autoComplete="new-password"
                          icon={<KeyRound className="h-4 w-4" />}
                          label="确认新密码"
                          placeholder="再次输入"
                          type="password"
                          value={form.confirmPassword}
                          onChange={(v) => update("confirmPassword", v)}
                        />
                      </>
                    )
                  )}

                  {mode === "register" && !otpStep && (
                    <label className="flex items-start gap-2 pt-1 text-[12px] text-default-600">
                      <input
                        checked={agreePolicy}
                        className="mt-0.5 h-3.5 w-3.5 cursor-pointer accent-foreground"
                        type="checkbox"
                        onChange={(e) => setAgreePolicy(e.target.checked)}
                      />
                      <span>
                        我已阅读并同意
                        <RouterLink
                          className="mx-0.5 text-foreground underline-offset-2 hover:underline"
                          target="_blank"
                          to="/agreement?type=user"
                        >
                          《用户协议》
                        </RouterLink>
                        和
                        <RouterLink
                          className="mx-0.5 text-foreground underline-offset-2 hover:underline"
                          target="_blank"
                          to="/agreement?type=privacy"
                        >
                          《隐私政策》
                        </RouterLink>
                      </span>
                    </label>
                  )}

                  <Button
                    className="group mt-1"
                    fullWidth
                    isDisabled={loading}
                    size="lg"
                    type="submit"
                    variant="primary"
                  >
                    <span className="flex items-center justify-center gap-1.5">
                      {loading || sendingCode
                        ? sendingCode
                          ? "正在发送验证码..."
                          : "处理中..."
                        : mode === "login"
                          ? "登录"
                          : !otpStep
                            ? "下一步 · 获取验证码"
                            : mode === "login-code"
                              ? "验证并登录"
                              : mode === "register"
                                ? "完成注册"
                                : "确认重置密码"}
                      {!loading && !sendingCode && (
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                      )}
                    </span>
                  </Button>

                  {mode === "forgot" && (
                    <button
                      className="mx-auto mt-1 flex items-center gap-1 text-[12px] text-default-500 transition-colors hover:text-foreground"
                      onClick={() => switchMode("login")}
                      type="button"
                    >
                      <ArrowLeft className="h-3 w-3" />
                      返回登录
                    </button>
                  )}
                </Form>
              </motion.div>
            </AnimatePresence>

            <p className="mt-5 text-center text-[11px] text-default-400">
              {mode === "login"
                ? "登录"
                : mode === "login-code"
                  ? "登录"
                  : mode === "register"
                    ? "注册"
                    : "重置密码"}
              即表示同意用户协议和隐私政策
            </p>
          </Card.Content>
        </Card>
      </motion.div>
    </div>
  );
}

/** 带边框 + 图标的输入框壳 */
function FieldShell({
  icon,
  children,
  error,
  className = "",
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  error?: string;
  className?: string;
}) {
  return (
    <div
      className={`group flex h-10 items-center gap-2 rounded-xl border bg-[var(--card)] px-3 transition-all ${
        error
          ? "border-rose-500/80 ring-2 ring-rose-500/15"
          : "border-[var(--border)] focus-within:border-foreground/30 focus-within:ring-2 focus-within:ring-foreground/10 hover:border-foreground/20"
      } ${className}`}
    >
      <span
        className={`transition-colors ${
          error ? "text-rose-500" : "text-default-400 group-focus-within:text-foreground"
        }`}
      >
        {icon}
      </span>
      {children}
    </div>
  );
}

/** 带 Label + 图标 + 边框的字段 */
function FieldWithIcon({
  label,
  icon,
  type = "text",
  placeholder,
  value,
  onChange,
  autoComplete,
  error,
}: {
  label: string;
  icon: React.ReactNode;
  type?: string;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  error?: string;
}) {
  return (
    <TextField fullWidth>
      <Label className="mb-1.5 block text-xs font-medium text-default-700">
        {label}
      </Label>
      <FieldShell error={error} icon={icon}>
        <Input
          autoComplete={autoComplete}
          className="h-full flex-1 border-0 bg-transparent p-0 text-sm shadow-none ring-0 focus:outline-none focus:ring-0"
          placeholder={placeholder}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </FieldShell>
      {error && (
        <p className="mt-1 text-[11px] font-medium text-rose-500">{error}</p>
      )}
    </TextField>
  );
}
