"use client";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/admin/ui";

export default function AdminError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="grid gap-4">
      <ErrorState title="We could not load this page" description="The database could not be read. Check your connection and Supabase configuration, then try again." />
      <div className="text-center">
        <Button onClick={reset} variant="outline">
          Try again
        </Button>
      </div>
    </div>
  );
}
