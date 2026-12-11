import { Inbox } from "lucide-react";
import { motion } from "motion/react";
import { MorphingSquare } from "@/components/ui/morphing-square";

export function PageLoader({ label = "加载中..." }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20">
      <MorphingSquare message={label} />
    </div>
  );
}

export function EmptyState({
  title = "暂无数据",
  description,
  action,
  icon,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <motion.div
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center"
      initial={{ opacity: 0, y: 8 }}
      transition={{ duration: 0.3 }}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-default-100 text-default-500 dark:bg-default-100/30">
        {icon || <Inbox className="h-5 w-5" strokeWidth={1.8} />}
      </div>
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description && (
        <p className="max-w-xs text-xs text-default-500">{description}</p>
      )}
      {action && <div className="mt-1">{action}</div>}
    </motion.div>
  );
}
