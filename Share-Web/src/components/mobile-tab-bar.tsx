import { useNavigate, useLocation } from "react-router-dom";
import clsx from "clsx";
import { Home, Upload, MessageCircle, User as UserIcon } from "lucide-react";

import { useAuth } from "@/contexts/AuthContext";

interface TabItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  protected?: boolean;
}

const TABS: TabItem[] = [
  { href: "/", label: "首页", icon: Home },
  { href: "/upload", label: "上传", icon: Upload, protected: true },
  { href: "/chat", label: "聊天", icon: MessageCircle, protected: true },
  { href: "/profile", label: "我的", icon: UserIcon, protected: true },
];

export function MobileTabBar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const isActive = (href: string) =>
    href === "/" ? location.pathname === "/" : location.pathname.startsWith(href);

  const handleClick = (item: TabItem) => {
    if (item.protected && !user) {
      navigate("/login");
      return;
    }
    navigate(item.href);
  };

  return (
    <nav
      aria-label="底部导航"
      className="glass fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)] sm:hidden"
    >
      <ul className="grid h-16 grid-cols-4">
        {TABS.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;

          return (
            <li key={item.href} className="flex">
              <button
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                className={clsx(
                  "no-tap-highlight relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[10px] transition-colors",
                  active
                    ? "text-foreground"
                    : "text-default-500 hover:text-foreground",
                )}
                type="button"
                onClick={() => handleClick(item)}
              >
                <Icon
                  className={clsx(
                    "h-5 w-5 transition-transform",
                    active && "scale-110",
                  )}
                  strokeWidth={active ? 2.4 : 2}
                />
                <span className={clsx(active && "font-medium")}>
                  {item.label}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
