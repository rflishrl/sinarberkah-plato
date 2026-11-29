import type { ReactNode } from "react";

import { Footer } from "@/components/public/footer";
import { Navbar } from "@/components/public/navbar";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="public-light flex min-h-dvh flex-col bg-white text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-xs focus:bg-ink focus:px-4 focus:py-2 focus:text-white"
      >
        Lewati ke konten utama
      </a>
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>
      <Footer />
    </div>
  );
}
