import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { AnalyticsProvider } from "@/components/analytics/analytics-provider";
import { GoogleTagManager } from "@/components/analytics/gtm";
import { SiteFooter } from "@/components/site-footer";
import { study } from "@/config/study";

export default function ParticipantLayout({ children }: LayoutProps<"/">) {
  return (
    <AnalyticsProvider>
      <GoogleTagManager />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow">
        Skip to content
      </a>
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <FlaskConical className="size-5 text-primary" aria-hidden />
            <span className="text-sm sm:text-base">{study.shortTitle}</span>
          </Link>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:py-12">
        {children}
      </main>
      <SiteFooter />
    </AnalyticsProvider>
  );
}
