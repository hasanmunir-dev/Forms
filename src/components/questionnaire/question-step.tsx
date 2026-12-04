"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, ClipboardCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Form, FormControl, FormDescription, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { Progress } from "@/components/ui/progress";
import { isAnswered, normaliseAnswer, stepSchemaFor } from "@/lib/questionnaire/logic";
import type { AnswerValue, QuestionConfig, SectionConfig } from "@/lib/questionnaire/types";
import { QuestionRenderer } from "./question-renderer";
import { useQuestionTracking, type ExitReason } from "./use-question-tracking";

type FormValues = { value: AnswerValue | undefined };

type Props = {
  question: QuestionConfig;
  section: SectionConfig;
  /** 0-based position among the questions this participant will see. */
  index: number;
  total: number;
  initialValue: AnswerValue | undefined;
  isLast: boolean;
  isFirst: boolean;
  /** Called on every value change so the runner can keep state and autosave. */
  onValueChange: (value: AnswerValue) => void;
  /** Resolves true when navigation may proceed (answer saved). */
  onNext: (value: AnswerValue) => Promise<boolean>;
  onPrevious: () => void;
};

/**
 * One question on screen. React Hook Form owns the field; `zodResolver` applies the
 * same Zod rules the server uses, so the message the participant sees is the rule
 * the server would enforce.
 */
export function QuestionStep({ question, section, index, total, initialValue, isLast, isFirst, onValueChange, onNext, onPrevious }: Props) {
  const [busy, setBusy] = useState(false);
  const tracking = useQuestionTracking({ question, index, total, hadAnswer: isAnswered(initialValue) });

  const form = useForm<FormValues>({
    resolver: zodResolver(stepSchemaFor(question)) as never,
    defaultValues: { value: initialValue },
    mode: "onSubmit",
    reValidateMode: "onChange",
  });

  const titleId = `${question.id}-title`;
  const descId = `${question.id}-desc`;
  const value = useWatch({ control: form.control, name: "value" });
  const progress = Math.round(((index + (isAnswered(value) ? 1 : 0)) / total) * 100);

  async function submit(values: FormValues, reason: ExitReason) {
    setBusy(true);
    tracking.setExitReason(reason);
    try {
      const ok = await onNext(normaliseAnswer(values.value));
      if (!ok) tracking.setExitReason("unmount");
    } finally {
      setBusy(false);
    }
  }

  const optionalEmpty = !question.required && !isAnswered(value);

  return (
    <Card className="gap-6 py-6">
      <CardHeader className="gap-3">
        <div className="flex items-center justify-between gap-4 text-sm">
          <span className="font-medium text-primary">{section.title}</span>
          <span className="text-muted-foreground" aria-live="polite">
            Question {index + 1} of {total}
          </span>
        </div>
        <Progress value={progress} aria-label={`Progress: question ${index + 1} of ${total}`} />
      </CardHeader>

      <Form {...form}>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit(
              (v) => submit(v, isLast ? "review" : "next"),
              (errors) => tracking.validationFailed(Object.keys(errors).length),
            )(e);
          }}
        >
          <CardContent className="grid gap-5">
            <FormField
              control={form.control}
              name="value"
              render={({ field }) => (
                <FormItem className="gap-4">
                  <div className="grid gap-1.5">
                    <h2 id={titleId} className="text-xl font-semibold leading-snug sm:text-2xl">
                      {question.text}
                      {!question.required ? <span className="ml-2 text-sm font-normal text-muted-foreground">(optional)</span> : null}
                    </h2>
                    {question.description ? (
                      <FormDescription id={descId} className="text-base">
                        {question.description}
                      </FormDescription>
                    ) : null}
                  </div>
                  <FormControl>
                    <QuestionRenderer
                      question={question}
                      id={`${question.id}-control`}
                      value={field.value}
                      labelledBy={titleId}
                      describedBy={question.description ? descId : undefined}
                      invalid={!!form.formState.errors.value}
                      onInteract={tracking.interact}
                      onChange={(v) => {
                        field.onChange(v);
                        tracking.valueChanged(isAnswered(v), question.type === "short_text" || question.type === "long_text" || question.type === "number");
                        onValueChange(v);
                      }}
                    />
                  </FormControl>
                  <FormMessage className="text-base" />
                </FormItem>
              )}
            />
          </CardContent>

          <CardFooter className="mt-8 justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={isFirst || busy}
              data-track="previous"
              onClick={() => {
                tracking.setExitReason("previous");
                onPrevious();
              }}
            >
              <ArrowLeft /> Previous
            </Button>
            <Button type="submit" size="lg" disabled={busy} data-track={isLast ? "go_to_review" : "next"}>
              {busy ? <Loader2 className="animate-spin" /> : null}
              {isLast ? (
                <>
                  Review answers <ClipboardCheck />
                </>
              ) : (
                <>
                  {optionalEmpty ? "Skip" : "Next"} <ArrowRight />
                </>
              )}
            </Button>
          </CardFooter>
        </form>
      </Form>
    </Card>
  );
}
