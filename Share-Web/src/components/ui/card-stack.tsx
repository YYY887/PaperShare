import { useCallback, useEffect, useState } from "react";
import { motion } from "motion/react";
import { ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";

export interface CardStackItem {
  id: string | number;
  title: string;
  description?: string;
  imageSrc: string;
  href?: string;
}

interface CardStackProps {
  items: CardStackItem[];
  initialIndex?: number;
  autoAdvance?: boolean;
  intervalMs?: number;
  pauseOnHover?: boolean;
  showDots?: boolean;
  onCardClick?: (item: CardStackItem) => void;
  className?: string;
}

export function CardStack({
  items,
  initialIndex = 0,
  autoAdvance = true,
  intervalMs = 2400,
  pauseOnHover = true,
  showDots = true,
  onCardClick,
  className = "",
}: CardStackProps) {
  const count = items.length;
  const [activeIndex, setActiveIndex] = useState(() =>
    count > 0 ? ((initialIndex % count) + count) % count : 0,
  );
  const [paused, setPaused] = useState(false);

  const goNext = useCallback(() => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev + 1) % count);
  }, [count]);

  const goPrev = useCallback(() => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  useEffect(() => {
    if (!autoAdvance || count <= 1) return;
    if (pauseOnHover && paused) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [autoAdvance, count, intervalMs, pauseOnHover, paused]);

  if (count === 0) return null;

  // 计算循环环形偏移量 (-floor(count/2) .. +floor(count/2))
  const getOffset = (idx: number) => {
    let diff = idx - activeIndex;
    const half = Math.floor(count / 2);
    if (diff > half) diff -= count;
    if (diff < -half) diff += count;
    return diff;
  };

  return (
    <div
      className={`relative select-none ${className}`}
      onMouseEnter={() => pauseOnHover && setPaused(true)}
      onMouseLeave={() => pauseOnHover && setPaused(false)}
    >
      {/* 3D 扇形堆叠舞台 */}
      <div className="relative mx-auto flex h-[430px] w-full max-w-4xl items-center justify-center overflow-visible sm:h-[510px]">
        {items.map((item, idx) => {
          const offset = getOffset(idx);
          const abs = Math.abs(offset);
          const isActive = offset === 0;
          const isVisible = abs <= 2;

          // 扇形错位、旋转角度与景深缩放
          const translateX = offset * 105;
          const translateY = abs * 14;
          const rotate = offset * 6.5;
          const scale = isActive ? 1 : Math.max(0.76, 1 - abs * 0.11);
          const zIndex = count - abs;
          const opacity = !isVisible ? 0 : isActive ? 1 : Math.max(0.55, 1 - abs * 0.22);

          return (
            <motion.div
              key={item.id}
              initial={false}
              animate={{
                x: translateX,
                y: translateY,
                rotate,
                scale,
                opacity,
                zIndex,
              }}
              transition={{
                type: "spring",
                stiffness: 280,
                damping: 26,
              }}
              drag={isActive ? "x" : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.35}
              onDragEnd={(_, info) => {
                if (info.offset.x < -55 || info.velocity.x < -300) {
                  goNext();
                } else if (info.offset.x > 55 || info.velocity.x > 300) {
                  goPrev();
                }
              }}
              whileHover={
                isActive
                  ? { y: -6, transition: { duration: 0.2 } }
                  : { y: translateY - 6, transition: { duration: 0.2 } }
              }
              onClick={() => {
                if (isActive) {
                  onCardClick?.(item);
                } else {
                  setActiveIndex(idx);
                }
              }}
              style={{ zIndex }}
              className={`group absolute w-[215px] sm:w-[255px] ${
                isActive ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
              }`}
            >
              <div
                className={`relative overflow-hidden rounded-[2rem] border p-1.5 backdrop-blur-md transition-shadow duration-300 ${
                  isActive
                    ? "border-zinc-300/90 bg-white/90 shadow-[0_28px_70px_-16px_rgba(15,23,42,0.32)] dark:border-white/20 dark:bg-zinc-900/90 dark:shadow-[0_28px_70px_-16px_rgba(0,0,0,0.75)]"
                    : "border-zinc-200/70 bg-white/75 shadow-[0_18px_40px_-14px_rgba(15,23,42,0.18)] dark:border-white/10 dark:bg-zinc-900/70 dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.55)]"
                }`}
              >
                <div className="relative overflow-hidden rounded-[1.6rem] bg-zinc-100 dark:bg-zinc-950">
                  <img
                    src={item.imageSrc}
                    alt={item.title}
                    draggable={false}
                    className="aspect-[9/19] w-full object-cover object-top"
                  />

                  {/* 底部柔和信息渐变 */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent px-3.5 pt-10 pb-3 text-left text-white">
                    <p className="truncate text-xs font-semibold">{item.title}</p>
                    {item.description && (
                      <p className="mt-0.5 truncate text-[10px] text-white/75">
                        {item.description}
                      </p>
                    )}
                  </div>

                  {isActive && onCardClick && (
                    <div className="pointer-events-none absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/50 px-2.5 py-1 text-[10px] font-medium text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
                      <Maximize2 className="h-3 w-3" />
                      <span>大图</span>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}

        {/* 桌面端左右切换按钮 */}
        {count > 1 && (
          <>
            <button
              type="button"
              aria-label="上一张"
              onClick={goPrev}
              className="absolute left-0 z-30 hidden h-10 w-10 items-center justify-center rounded-full border border-zinc-200/90 bg-white/85 text-zinc-700 shadow-md backdrop-blur-md transition hover:scale-105 hover:bg-white sm:inline-flex dark:border-white/15 dark:bg-zinc-900/80 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="下一张"
              onClick={goNext}
              className="absolute right-0 z-30 hidden h-10 w-10 items-center justify-center rounded-full border border-zinc-200/90 bg-white/85 text-zinc-700 shadow-md backdrop-blur-md transition hover:scale-105 hover:bg-white sm:inline-flex dark:border-white/15 dark:bg-zinc-900/80 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      {/* 底部指示点 */}
      {showDots && count > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2">
          {items.map((item, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={`切换到第 ${idx + 1} 张`}
                onClick={() => setActiveIndex(idx)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  active
                    ? "w-6 bg-zinc-900 dark:bg-white"
                    : "w-2 bg-zinc-300 hover:bg-zinc-400 dark:bg-zinc-700 dark:hover:bg-zinc-500"
                }`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
