"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowRight, Loader2, RotateCcw } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { study } from "@/config/study";
import { questionnaire } from "@/lib/questionnaire";
import { loadDraft, loadIdentity, saveIdentity } from "@/lib/questionnaire/draft";
import { setAnalyticsConsent } from "@/lib/tracking/consent";
import { tracker } from "@/lib/tracking/tracker";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name.").max(100, "Please use 100 characters or fewer."),
  email: z.string().trim().min(1, "Please enter your email address.").max(254).pipe(z.email("Please enter a valid email address.")),
});
type Values = z.infer<typeof schema>;

/**
 * Landing form: name + email, then start. Starting is the participant's agreement to
 * take part. The email identifies their draft and enforces one submission per email.
 */
export function StartForm({ slug }: { slug: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: "", email: "" }, mode: "onTouched" });

  // Number of answers saved on this device for the typed email (browser-only; 0 during SSR).
  const typedEmail = useWatch({ control: form.control, name: "email" });
  const draftCount = useMemo(() => {
    if (!schema.shape.email.safeParse(typedEmail).success) return 0;
    return Object.keys(loadDraft(questionnaire, typedEmail)?.answers ?? {}).length;
  }, [typedEmail]);

  // Prefill from this device so a returning participant resumes in one click.
  useEffect(() => {
    const saved = loadIdentity();
    if (!saved) return;
    form.reset({ name: saved.name, email: saved.email });
  }, [form]);

  async function start(values: Values) {
    setBusy(true);
    try {
      const sessionId = await tracker.init();
      if (!sessionId) throw new Error("session");
      setAnalyticsConsent("granted");
      const res = await fetch("/api/response/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId, name: values.name, email: values.email, consent: { accepted: true, version: study.consentVersion, thirdPartyAnalytics: true } }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string } };
      if (!res.ok) {
        if (data.error?.code === "already_submitted") form.setError("email", { message: data.error.message });
        else toast.error(data.error?.message ?? "We could not start the questionnaire. Please try again.");
        return;
      }
      saveIdentity(values.name, values.email);
      tracker.track("consent_accepted", { props: { type: "study" } });
      router.push(`/questionnaire/${slug}`);
    } catch {
      toast.error("We could not start the questionnaire. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Form {...form}>
      <form noValidate onSubmit={form.handleSubmit(start)} className="grid gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Full name</FormLabel>
                <FormControl>
                  <Input {...field} autoComplete="name" placeholder="Your name" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email address</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                  />
                </FormControl>
                <FormDescription>Each email can submit once.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {draftCount > 0 ? (
          <Alert>
            <RotateCcw className="size-4" aria-hidden />
            <AlertDescription>
              We found a saved draft for this email on this device ({draftCount} {draftCount === 1 ? "answer" : "answers"}). You will continue where you left off.
            </AlertDescription>
          </Alert>
        ) : null}

        <Button type="submit" size="lg" disabled={busy} className="w-full sm:w-fit" data-track="start_questionnaire">
          {busy ? <Loader2 className="animate-spin" /> : null}
          {draftCount > 0 ? "Continue questionnaire" : "Start questionnaire"} <ArrowRight />
        </Button>
      </form>
    </Form>
  );
}
