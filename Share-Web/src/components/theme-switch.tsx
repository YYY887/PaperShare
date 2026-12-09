import { FC } from "react";
import { useTheme } from "@heroui/react";
import { Button } from "@heroui/react/button";
import { AnimatePresence, motion } from "motion/react";
import { Sun, Moon } from "lucide-react";

export interface ThemeSwitchProps {
  className?: string;
}

export const ThemeSwitch: FC<ThemeSwitchProps> = ({ className }) => {
  const { theme, setTheme } = useTheme("light");
  const isDark = theme === "dark";

  return (
    <Button
      isIconOnly
      aria-label={isDark ? "切换到浅色模式" : "切换到深色模式"}
      className={className}
      size="sm"
      variant="ghost"
      onPress={() => setTheme(isDark ? "light" : "dark")}
    >
      <span className="relative flex h-4 w-4 items-center justify-center">
        <AnimatePresence initial={false} mode="wait">
          {isDark ? (
            <motion.span
              key="sun"
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              className="absolute"
              exit={{ opacity: 0, rotate: 90, scale: 0.6 }}
              initial={{ opacity: 0, rotate: -90, scale: 0.6 }}
              transition={{ duration: 0.25, ease: [0.21, 0.47, 0.32, 0.98] }}
            >
              <Sun aria-hidden className="h-4 w-4" strokeWidth={2} />
            </motion.span>
          ) : (
            <motion.span
              key="moon"
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              className="absolute"
              exit={{ opacity: 0, rotate: -90, scale: 0.6 }}
              initial={{ opacity: 0, rotate: 90, scale: 0.6 }}
              transition={{ duration: 0.25, ease: [0.21, 0.47, 0.32, 0.98] }}
            >
              <Moon aria-hidden className="h-4 w-4" strokeWidth={2} />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </Button>
  );
};
