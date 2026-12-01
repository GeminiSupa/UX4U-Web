import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { LeadCapture } from "@/components/LeadCapture";
import { MarqueeBanner } from "@/components/MarqueeBanner";
import type { ReactNode } from "react";

/** Public site frame. `.site-dark` switches every page inside to the dark digital theme. */
export function SiteChrome({ children, footer = true }: { children: ReactNode; footer?: boolean }) {
  return (
    <div className="site-dark min-h-screen text-ink">
      <div className="sticky top-0 z-30">
        <MarqueeBanner />
        <Header />
      </div>
      {children}
      {footer ? <Footer /> : null}
      <LeadCapture />
    </div>
  );
}
