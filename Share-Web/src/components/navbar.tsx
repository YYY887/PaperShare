import { useEffect, useState } from "react";
import { useNavigate, useLocation, Link as RouterLink } from "react-router-dom";
import clsx from "clsx";
import { Button } from "@heroui/react/button";
import { Avatar } from "@heroui/react/avatar";
import { motion } from "motion/react";
import { LogOut, ShieldCheck, Smartphone } from "lucide-react";

import { siteConfig } from "@/config/site";
import { ThemeSwitch } from "@/components/theme-switch";
import { AppDownloadModal } from "@/components/app-download-modal";
import { useAuth } from "@/contexts/AuthContext";
import { avatarUrl } from "@/utils/format";
import api from "@/utils/api";
import { CoinSpin } from "@/components/coin-spin";
import { WeatherWidget } from "@/components/weather-widget";
import logoImg from "@/assets/icons/logo.png";

export const Navbar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const [pendingReviewCount, setPendingReviewCount] = useState(0);
  const [appModalOpen, setAppModalOpen] = useState(false);

  useEffect(() => {
    if (!user?.is_admin) {
      setPendingReviewCount(0);
      return;
    }

    let cancelled = false;

    const fetchPendingReviewCount = async () => {
      try {
        const { data } = await api.get("/admin/files", {
          params: { status: "pending", page_size: 1 },
        });

        if (!cancelled) {
          setPendingReviewCount(data.total || 0);
        }
      } catch {
        if (!cancelled) {
          setPendingReviewCount(0);
        }
      }
    };

    fetchPendingReviewCount();
    const timer = window.setInterval(fetchPendingReviewCount, 60000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [user?.is_admin, location.pathname]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const isActive = (href: string) =>
    href === "/" ? location.pathname === "/" : location.pathname.startsWith(href);

  return (
    <nav
      aria-label="主导航"
      className="sticky top-0 z-40 w-full border-b border-[var(--border)] bg-[color-mix(in_oklab,var(--bg)_80%,transparent)] backdrop-blur-xl"
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 md:px-6">
        <div className="flex items-center gap-8">
          <RouterLink className="group flex items-center gap-2.5" to="/">
            <img
              alt="Logo"
              className="h-9 w-9 rounded-xl object-contain"
              src={logoImg}
            />
            <span className="text-[15px] font-semibold tracking-tight text-foreground">
              {siteConfig.name}
            </span>
          </RouterLink>
          <ul className="hidden items-center gap-1 lg:flex">
            {siteConfig.navItems.map((item) => {
              const active = isActive(item.href);
              return (
                <li key={item.href} className="relative">
                  <RouterLink
                    className={clsx(
                      "relative inline-block px-3 py-1.5 text-[13px] font-medium transition-colors",
                      active
                        ? "text-foreground"
                        : "text-default-500 hover:text-foreground",
                    )}
                    to={item.href}
                  >
                    {active && (
                      <motion.span
                        className="absolute inset-0 -z-10 rounded-lg bg-default-200/60 dark:bg-default-100/60"
                        layoutId="nav-active"
                        transition={{
                          type: "spring",
                          duration: 0.4,
                          bounce: 0.2,
                        }}
                      />
                    )}
                    {item.label}
                  </RouterLink>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="hidden items-center gap-2 sm:flex">
          <button
            type="button"
            onClick={() => setAppModalOpen(true)}
            className="hidden items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-[12px] font-medium text-default-600 transition-colors hover:border-sky-500/40 hover:text-foreground md:inline-flex"
          >
            <Smartphone className="h-3.5 w-3.5 text-sky-500" strokeWidth={2} />
            <span>客户端</span>
          </button>
          <WeatherWidget />
          <ThemeSwitch />
          {user ? (
            <div className="flex items-center gap-2">
              {user.is_admin && (
                <RouterLink
                  className="relative inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-default-500 transition-colors hover:bg-default-100 hover:text-foreground"
                  to="/check"
                >
                  <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} />
                  审核管理
                  {pendingReviewCount > 0 && (
                    <span
                      aria-label={`有 ${pendingReviewCount} 个待审核资料`}
                      className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-[var(--bg)]"
                    >
                      {pendingReviewCount > 99 ? "99+" : pendingReviewCount}
                    </span>
                  )}
                </RouterLink>
              )}
              <RouterLink
                className="flex items-center gap-2 rounded-full px-1.5 py-1 transition-colors hover:bg-default-100"
                to="/profile"
              >
                <Avatar size="sm">
                  <Avatar.Image
                    alt={user.username}
                    src={avatarUrl(user.username, user.avatar)}
                  />
                  <Avatar.Fallback>
                    {user.username.slice(0, 1).toUpperCase()}
                  </Avatar.Fallback>
                </Avatar>
                <span className="pr-1 text-[13px] font-medium text-foreground">
                  {user.username}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-default-100 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-default-600 dark:bg-default-200/40">
                  <CoinSpin size={14} />
                  {user.points}
                </span>
              </RouterLink>
              <Button
                aria-label="退出登录"
                isIconOnly
                size="sm"
                variant="ghost"
                onPress={handleLogout}
              >
                <LogOut className="h-4 w-4" strokeWidth={2} />
              </Button>
            </div>
          ) : (
            <Button size="sm" variant="primary" onPress={() => navigate("/login")}>
              登录
            </Button>
          )}
        </div>

        <div className="flex items-center gap-1 sm:hidden">
          <ThemeSwitch />
          {user && user.is_admin && (
            <RouterLink
              aria-label="审核管理"
              className="relative flex h-8 w-8 items-center justify-center rounded-full text-default-500 transition-colors hover:bg-default-100"
              to="/check"
            >
              <ShieldCheck className="h-4 w-4" strokeWidth={2} />
              {pendingReviewCount > 0 && (
                <span
                  aria-label={`有 ${pendingReviewCount} 个待审核资料`}
                  className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-[var(--bg)]"
                />
              )}
            </RouterLink>
          )}
          {user ? (
            <RouterLink
              aria-label="个人中心"
              className="flex items-center gap-1.5 rounded-full px-1.5 py-1 transition-colors hover:bg-default-100"
              to="/profile"
            >
              <Avatar size="sm">
                <Avatar.Image
                  alt={user.username}
                  src={avatarUrl(user.username, user.avatar)}
                />
                <Avatar.Fallback>
                  {user.username.slice(0, 1).toUpperCase()}
                </Avatar.Fallback>
              </Avatar>
              <span className="inline-flex items-center gap-1 rounded-full bg-default-100 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-default-600 dark:bg-default-200/40">
                <CoinSpin size={12} />
                {user.points}
              </span>
            </RouterLink>
          ) : (
            <Button
              size="sm"
              variant="primary"
              onPress={() => navigate("/login")}
            >
              登录
            </Button>
          )}
        </div>
      </div>
      <AppDownloadModal
        open={appModalOpen}
        onClose={() => setAppModalOpen(false)}
      />
    </nav>
  );
};
