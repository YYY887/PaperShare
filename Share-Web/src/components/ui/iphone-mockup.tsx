import type { ReactNode } from "react";

interface IPhoneMockupProps {
  src?: string;
  alt?: string;
  className?: string;
  children?: ReactNode;
}

export function IPhoneMockup({
  src,
  alt = "iPhone Preview",
  className = "",
  children,
}: IPhoneMockupProps) {
  return (
    <div className={`relative mx-auto w-full select-none ${className}`}>
      {/* 侧边物理按键（左音量/静音，右电源） */}
      <span className="pointer-events-none absolute top-[18%] -left-[2.5px] h-5 w-[3px] rounded-l-sm bg-zinc-500/80 dark:bg-zinc-600" />
      <span className="pointer-events-none absolute top-[26%] -left-[2.5px] h-8 w-[3px] rounded-l-sm bg-zinc-500/80 dark:bg-zinc-600" />
      <span className="pointer-events-none absolute top-[37%] -left-[2.5px] h-8 w-[3px] rounded-l-sm bg-zinc-500/80 dark:bg-zinc-600" />
      <span className="pointer-events-none absolute top-[29%] -right-[2.5px] h-11 w-[3px] rounded-r-sm bg-zinc-500/80 dark:bg-zinc-600" />

      {/* 钛金属中框 + 黑色屏幕边框 */}
      <div className="relative rounded-[2.2rem] border-[2px] border-zinc-400/80 bg-zinc-950 p-[7px] shadow-[0_24px_60px_-16px_rgba(15,23,42,0.45)] ring-1 ring-white/20 sm:rounded-[2.5rem] sm:p-[9px] dark:border-zinc-600/80 dark:shadow-[0_28px_70px_-16px_rgba(0,0,0,0.85)]">
        {/* 屏幕内框 */}
        <div className="relative overflow-hidden rounded-[1.75rem] bg-zinc-950 sm:rounded-[2rem]">
          {/* 灵动岛 Dynamic Island */}
          <div className="pointer-events-none absolute top-2 left-1/2 z-30 flex h-[15px] w-[54px] -translate-x-1/2 items-center justify-end rounded-full bg-black px-1.5 shadow-sm ring-1 ring-white/10 sm:top-2.5 sm:h-[18px] sm:w-[66px]">
            <span className="h-1.5 w-1.5 rounded-full bg-zinc-800 ring-1 ring-sky-400/30" />
          </div>

          {children ? (
            children
          ) : src ? (
            <img
              src={src}
              alt={alt}
              draggable={false}
              className="block aspect-[9/19.5] w-full object-cover object-top"
            />
          ) : null}

          {/* 底部 Home Indicator */}
          <div className="pointer-events-none absolute bottom-1.5 left-1/2 z-30 h-[3.5px] w-[34%] -translate-x-1/2 rounded-full bg-white/75 mix-blend-difference" />
        </div>
      </div>
    </div>
  );
}

export default IPhoneMockup;
