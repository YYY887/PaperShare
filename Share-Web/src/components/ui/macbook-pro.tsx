import type { ReactNode } from "react";

interface MacbookProProps {
  src?: string;
  alt?: string;
  className?: string;
  children?: ReactNode;
}

export function MacbookPro({
  src,
  alt = "MacBook Pro Preview",
  className = "",
  children,
}: MacbookProProps) {
  return (
    <div className={`relative mx-auto w-full select-none ${className}`}>
      {/* 屏幕盖板外壳 */}
      <div className="relative mx-auto w-[94%] rounded-t-[18px] border-[3px] border-zinc-700/90 bg-zinc-950 p-[6px] shadow-[0_22px_60px_-15px_rgba(15,23,42,0.4)] sm:rounded-t-[26px] sm:border-[4px] sm:p-[10px] dark:border-zinc-600/80">
        {/* 顶部刘海 + 摄像头 */}
        <div className="pointer-events-none absolute top-[6px] left-1/2 z-30 flex h-[12px] w-[68px] -translate-x-1/2 items-center justify-center rounded-b-[7px] bg-zinc-950 sm:top-[10px] sm:h-[16px] sm:w-[96px] sm:rounded-b-[10px]">
          <span className="h-1.5 w-1.5 rounded-full bg-zinc-700 ring-1 ring-zinc-600/70 sm:h-2 sm:w-2" />
        </div>

        {/* 屏幕显示区域 */}
        <div className="relative overflow-hidden rounded-[10px] bg-zinc-900 sm:rounded-[14px]">
          {children ? (
            children
          ) : src ? (
            <img src={src} alt={alt} className="block w-full object-cover" />
          ) : null}
        </div>
      </div>

      {/* 转轴黑条 */}
      <div className="relative mx-auto h-[6px] w-[96%] rounded-b-sm bg-gradient-to-b from-zinc-800 via-zinc-900 to-zinc-700 sm:h-[8px]" />

      {/* 铝合金机身底座 + 开盖凹槽 */}
      <div className="relative mx-auto h-[12px] w-full rounded-b-[12px] border-t border-white/25 bg-gradient-to-b from-zinc-300 via-zinc-400 to-zinc-500 shadow-[0_14px_30px_-10px_rgba(0,0,0,0.45)] sm:h-[16px] sm:rounded-b-[16px] dark:from-zinc-600 dark:via-zinc-700 dark:to-zinc-800">
        <div className="mx-auto h-[4px] w-[15%] rounded-b-md bg-zinc-500/80 shadow-inner sm:h-[5px] dark:bg-zinc-900/70" />
      </div>
    </div>
  );
}
