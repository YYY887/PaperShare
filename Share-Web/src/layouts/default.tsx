import { Navbar } from "@/components/navbar";
import { MobileTabBar } from "@/components/mobile-tab-bar";

export default function DefaultLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen flex-col">
      <Navbar />
      <main className="container relative z-10 mx-auto w-full max-w-6xl flex-grow px-4 pb-24 pt-6 sm:pb-8 md:px-6 md:py-10">
        {children}
      </main>
      <footer className="relative z-10 hidden w-full border-t border-[var(--border)] py-6 sm:block">
        <div className="container mx-auto max-w-6xl px-6 text-center">
          <p className="text-xs text-default-500">
            © {new Date().getFullYear()} PaperShare · 分享知识，共同成长
          </p>
        </div>
      </footer>
      <MobileTabBar />
    </div>
  );
}
