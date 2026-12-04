import { Suspense } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { PageSkeleton, SetupNotice } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/auth";
import { isSupabaseConfigured } from "@/lib/server/env";

export const metadata = { title: "Admin", robots: { index: false, follow: false } };

async function Guard({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) return <SetupNotice />;
  const admin = await requireAdmin(); // redirects to /admin/login when not an admin
  return <AdminShell email={admin.email}>{children}</AdminShell>;
}

export default function ConsoleLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<div className="p-6"><PageSkeleton /></div>}>
      <Guard>{children}</Guard>
    </Suspense>
  );
}
