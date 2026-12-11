import { useNavigate, useLocation } from "react-router-dom";
import { Home, Upload, User as UserIcon } from "lucide-react";

import { useAuth } from "@/contexts/AuthContext";
import {
  LiquidGlassTabBar,
  type LiquidGlassTabItem,
} from "@/components/ui/liquid-glass-tab-bar";

interface TabRoute extends LiquidGlassTabItem {
  href: string;
  protected?: boolean;
}

const TABS: TabRoute[] = [
  { id: "home", href: "/", label: "首页", icon: Home },
  { id: "upload", href: "/upload", label: "上传", icon: Upload, protected: true },
  { id: "profile", href: "/profile", label: "我的", icon: UserIcon, protected: true },
];

export function MobileTabBar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const activeTab =
    TABS.find((item) =>
      item.href === "/"
        ? location.pathname === "/"
        : location.pathname.startsWith(item.href),
    )?.id ?? "home";

  const handleChange = (id: string) => {
    const target = TABS.find((t) => t.id === id);
    if (!target) return;
    if (target.protected && !user) {
      navigate("/login");
      return;
    }
    navigate(target.href);
  };

  return (
    <nav
      aria-label="底部导航"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+10px)] sm:hidden"
    >
      <div className="pointer-events-auto flex w-full justify-center">
        <LiquidGlassTabBar items={TABS} value={activeTab} onChange={handleChange} />
      </div>
    </nav>
  );
}
