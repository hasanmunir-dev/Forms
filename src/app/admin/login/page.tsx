import { Suspense } from "react";
import { FlaskConical } from "lucide-react";
import { SetupNotice } from "@/components/admin/ui";
import { LoginForm } from "@/components/admin/login-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/server/env";

export const metadata = { title: "Admin sign in", robots: { index: false, follow: false } };

export default function AdminLoginPage() {
  if (!isSupabaseConfigured()) return <SetupNotice />;
  return (
    <main className="grid min-h-screen place-items-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="gap-2">
          <FlaskConical className="size-6 text-primary" aria-hidden />
          <CardTitle className="text-xl">Research Console</CardTitle>
          <CardDescription>Sign in with your administrator account.</CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense>
            <LoginForm />
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}
