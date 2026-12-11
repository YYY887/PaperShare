import { useLocation } from "react-router-dom";
import { motion } from "motion/react";

import { Navbar } from "@/components/navbar";

export default function DefaultLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const location = useLocation();

  return (
    <div className="relative flex min-h-screen flex-col">
      <Navbar />
      <main className="container relative z-10 mx-auto w-full max-w-6xl flex-grow px-4 pb-24 pt-6 sm:pb-8 md:px-6 md:py-10">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0.4, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="will-change-transform"
        >
          {children}
        </motion.div>
      </main>
      <footer className="relative z-10 hidden w-full border-t border-[var(--border)] py-6 sm:block">
        <div className="container mx-auto max-w-6xl px-6 text-center">
          <p className="text-xs text-default-500">
            © {new Date().getFullYear()} PaperShare · 分享知识，共同成长
          </p>
        </div>
      </footer>
    </div>
  );
}
