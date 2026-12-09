import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { motion } from "motion/react";

import DefaultLayout from "@/layouts/default";

interface SubPageLayoutProps {
  title: string;
  description?: string;
  children: React.ReactNode;
}

export function ProfileSubPageLayout({
  title,
  description,
  children,
}: SubPageLayoutProps) {
  const navigate = useNavigate();

  return (
    <DefaultLayout>
      <div className="mx-auto max-w-2xl">
        <button
          className="mb-4 inline-flex items-center gap-1.5 text-xs text-default-500 transition-colors hover:text-foreground"
          type="button"
          onClick={() => navigate("/profile")}
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
          返回
        </button>
        <motion.div
          animate={{ opacity: 1, y: 0 }}
          className="space-y-5"
          initial={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.25 }}
        >
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {title}
            </h1>
            {description && (
              <p className="mt-1 text-sm text-default-500">{description}</p>
            )}
          </div>
          {children}
        </motion.div>
      </div>
    </DefaultLayout>
  );
}
