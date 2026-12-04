"use client";

import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { purgeExpiredData, updateSettings } from "@/app/admin/(console)/settings/actions";

const schema = z.object({
  retention_days: z.number({ error: "Enter a number." }).int().min(30, "At least 30 days.").max(3650, "At most 3650 days."),
  abandon_after_minutes: z.number({ error: "Enter a number." }).int().min(5, "At least 5 minutes.").max(1440, "At most 1440 minutes."),
  collection_open: z.boolean(),
});
type Values = z.infer<typeof schema>;

export function SettingsForm({ initial }: { initial: Values }) {
  const [pending, start] = useTransition();
  const [purging, startPurge] = useTransition();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial });

  return (
    <Form {...form}>
      <form
        noValidate
        className="grid max-w-xl gap-6"
        onSubmit={form.handleSubmit((v) =>
          start(async () => {
            const r = await updateSettings(v);
            if (r.ok) toast.success(r.message);
            else toast.error(r.message);
          }),
        )}
      >
        <FormField control={form.control} name="collection_open" render={({ field }) => (
          <FormItem className="flex items-center justify-between gap-4 rounded-lg border p-4">
            <div className="grid gap-1">
              <FormLabel>Accepting responses</FormLabel>
              <FormDescription>Turn off to close the survey. New participants are refused; people mid-way can still finish.</FormDescription>
            </div>
            <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
          </FormItem>
        )} />
        <FormField control={form.control} name="retention_days" render={({ field }) => (
          <FormItem>
            <FormLabel>Data retention (days)</FormLabel>
            <FormControl><Input type="number" inputMode="numeric" {...field} onChange={(e) => field.onChange(e.target.value === "" ? undefined : Number(e.target.value))} /></FormControl>
            <FormDescription>Responses older than this are removed when the purge runs.</FormDescription>
            <FormMessage />
          </FormItem>
        )} />
        <FormField control={form.control} name="abandon_after_minutes" render={({ field }) => (
          <FormItem>
            <FormLabel>Abandonment threshold (minutes)</FormLabel>
            <FormControl><Input type="number" inputMode="numeric" {...field} onChange={(e) => field.onChange(e.target.value === "" ? undefined : Number(e.target.value))} /></FormControl>
            <FormDescription>An unfinished response with no activity for this long counts as abandoned.</FormDescription>
            <FormMessage />
          </FormItem>
        )} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : null} Save settings</Button>
          <Dialog>
            <DialogTrigger asChild><Button type="button" variant="outline"><Trash2 /> Run retention purge</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Delete expired data?</DialogTitle>
                <DialogDescription>This permanently deletes responses (with their answers, sessions and events) older than the retention period. It cannot be undone. Export a backup first.</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
                <DialogClose asChild>
                  <Button variant="destructive" disabled={purging} onClick={() => startPurge(async () => { const r = await purgeExpiredData(); if (r.ok) toast.success(r.message); else toast.error(r.message); })}>Delete expired data</Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </form>
    </Form>
  );
}
