import { useRef, useState } from "react";
import { motion } from "motion/react";
import { Home, Upload, User as UserIcon } from "lucide-react";

export interface LiquidGlassTabItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const DEFAULT_TABS: LiquidGlassTabItem[] = [
  { id: "home", label: "首页", icon: Home },
  { id: "upload", label: "上传", icon: Upload },
  { id: "profile", label: "我的", icon: UserIcon },
];

interface LiquidGlassTabBarProps {
  items?: LiquidGlassTabItem[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
}

export function LiquidGlassTabBar({
  items = DEFAULT_TABS,
  value,
  onChange,
  className = "",
}: LiquidGlassTabBarProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [pressing, setPressing] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const count = items.length;
  const currentIdx = Math.max(
    0,
    items.findIndex((item) => item.id === value),
  );
  const displayIdx = pressing && hoverIdx !== null ? hoverIdx : currentIdx;

  const indexFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el || count === 0) return currentIdx;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(0.9999, Math.max(0, (clientX - rect.left) / rect.width));
    return Math.floor(ratio * count);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setPressing(true);
    setHoverIdx(indexFromClientX(e.clientX));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pressing) return;
    setHoverIdx(indexFromClientX(e.clientX));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pressing) return;
    const targetIdx = indexFromClientX(e.clientX);
    setPressing(false);
    setHoverIdx(null);
    const target = items[targetIdx];
    if (target) {
      onChange(target.id);
    }
  };

  const handlePointerCancel = () => {
    setPressing(false);
    setHoverIdx(null);
  };

  return (
    <div
      ref={trackRef}
      role="tablist"
      aria-label="底部液态玻璃导航"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      style={{ touchAction: "none" }}
      className={`relative grid w-full max-w-[340px] select-none rounded-full border border-white/75 bg-white/65 p-1.5 shadow-[0_14px_38px_-10px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-xl backdrop-saturate-150 dark:border-white/15 dark:bg-zinc-900/65 dark:shadow-[0_18px_42px_-12px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.18)] ${className}`}
    >
      {/* 顶部液态高光折射线 */}
      <span className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/90 to-transparent dark:via-white/30" />

      <div
        className="relative grid w-full"
        style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      >
        {/* 液态玻璃浮动透镜（长按抬起，拖动跟随） */}
        <motion.div
          aria-hidden="true"
          animate={{
            x: `${displayIdx * 100}%`,
            scale: pressing ? 1.07 : 1,
            y: pressing ? -2 : 0,
          }}
          transition={{
            type: "spring",
            stiffness: pressing ? 440 : 360,
            damping: pressing ? 28 : 30,
          }}
          style={{ width: `${100 / count}%` }}
          className={`pointer-events-none absolute inset-y-0 left-0 transform-gpu rounded-full border will-change-transform transition-shadow duration-200 ${
            pressing
              ? "border-white/90 bg-white/85 shadow-[0_10px_28px_-6px_rgba(15,23,42,0.28),inset_0_1px_1px_rgba(255,255,255,1)] dark:border-white/35 dark:bg-white/22 dark:shadow-[0_12px_28px_-6px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.35)]"
              : "border-white/80 bg-white/75 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,0.95)] dark:border-white/20 dark:bg-white/14 dark:shadow-[0_6px_16px_-4px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.22)]"
          }`}
        />

        {items.map((item, idx) => {
          const Icon = item.icon;
          const active = idx === displayIdx;

          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={item.label}
              className={`no-tap-highlight relative z-10 flex h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[10px] transition-colors duration-200 ${
                active
                  ? "font-semibold text-zinc-950 dark:text-white"
                  : "font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              <Icon
                className={`h-[18px] w-[18px] transition-transform duration-200 ${
                  active ? "scale-110" : ""
                }`}
                strokeWidth={active ? 2.3 : 1.9}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default LiquidGlassTabBar;
