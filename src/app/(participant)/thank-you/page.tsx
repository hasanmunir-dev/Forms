import type { Metadata } from "next";
import { CheckCircle2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = { title: "Thank you", robots: { index: false } };

export default function ThankYouPage() {
  return (
    <Card>
      <CardContent className="grid justify-items-center gap-4 py-12 text-center">
        <CheckCircle2 className="size-14 text-primary" aria-hidden />
        <h1 className="text-3xl font-semibold">Thank you for taking part</h1>
        <p className="max-w-prose text-lg text-muted-foreground">
          Your answers have been recorded. They will be used only for this academic study and reported in aggregate, never with your name or email.
        </p>
        <p className="max-w-prose text-muted-foreground">
          If you know a developer, engineer, analyst, product manager or student who might like to take part, you are welcome to share this survey with them.
        </p>
      </CardContent>
    </Card>
  );
}
