import { motion } from "motion/react";

export interface MorphingSquareProps {
  message?: string;
  messagePlacement?: "top" | "bottom" | "left" | "right";
  className?: string;
}

export function MorphingSquare({
  className = "",
  message,
  messagePlacement = "bottom",
}: MorphingSquareProps) {
  const flexDirection =
    messagePlacement === "top"
      ? "flex-col-reverse"
      : messagePlacement === "left"
        ? "flex-row-reverse"
        : messagePlacement === "right"
          ? "flex-row"
          : "flex-col";

  return (
    <div className={`flex items-center justify-center gap-4 ${flexDirection}`}>
      <motion.div
        className={`h-10 w-10 bg-zinc-900 dark:bg-zinc-100 ${className}`}
        animate={{
          borderRadius: ["6%", "50%", "6%"],
          rotate: [0, 180, 360],
          scale: [1, 0.88, 1],
        }}
        transition={{
          duration: 2,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />
      {message && (
        <span className="text-xs font-medium tracking-wide text-zinc-500 dark:text-zinc-400">
          {message}
        </span>
      )}
    </div>
  );
}
