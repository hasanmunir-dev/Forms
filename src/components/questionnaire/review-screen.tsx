"use client";

import { useEffect } from "react";
import { ArrowLeft, Loader2, Pencil, Send } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { formatAnswer } from "@/lib/questionnaire/format";
import type { AnswerMap, QuestionConfig, SectionConfig } from "@/lib/questionnaire/types";
import { tracker } from "@/lib/tracking/tracker";

type Props = {
  sections: SectionConfig[];
  questions: QuestionConfig[];
  answers: AnswerMap;
  submitting: boolean;
  issues: Record<string, string>;
  onEdit: (questionId: string) => void;
  onBack: () => void;
  onSubmit: () => void;
};

export function ReviewScreen({ sections, questions, answers, submitting, issues, onEdit, onBack, onSubmit }: Props) {
  useEffect(() => {
    tracker.track("review_screen_viewed", { props: { total_questions: questions.length } });
  }, [questions.length]);

  const issueCount = Object.keys(issues).length;
  return (
    <Card className="gap-6 py-6">
      <CardHeader>
        <CardTitle className="text-2xl">Review your answers</CardTitle>
        <CardDescription className="text-base">
          Check your answers below. Select <strong>Edit</strong> to change any of them. Nothing is final until you submit.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        {issueCount > 0 ? (
          <Alert variant="destructive">
            <AlertTitle>Some answers need attention</AlertTitle>
            <AlertDescription>Please fix the highlighted questions and submit again.</AlertDescription>
          </Alert>
        ) : null}
        {sections.map((section) => {
          const qs = questions.filter((q) => q.sectionId === section.id);
          if (!qs.length) return null;
          return (
            <section key={section.id} aria-labelledby={`review-${section.id}`} className="grid gap-3">
              <h3 id={`review-${section.id}`} className="font-semibold text-primary">
                {section.title}
              </h3>
              <ol className="grid gap-3">
                {qs.map((q) => {
                  const n = questions.indexOf(q) + 1;
                  const answered = answers[q.id] !== undefined && answers[q.id] !== null;
                  return (
                    <li key={q.id} className="grid gap-1 rounded-lg border p-3 sm:grid-cols-[1fr_auto] sm:items-start sm:gap-4">
                      <div className="grid gap-1">
                        <p className="text-sm text-muted-foreground">
                          {n}. {q.text}
                        </p>
                        <p className={answered ? "whitespace-pre-wrap break-words font-medium" : "italic text-muted-foreground"}>
                          {formatAnswer(q, answers[q.id])}
                        </p>
                        {issues[q.id] ? <p className="text-sm font-medium text-destructive">{issues[q.id]}</p> : null}
                      </div>
                      <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(q.id)} aria-label={`Edit answer to question ${n}`}>
                        <Pencil /> Edit
                      </Button>
                    </li>
                  );
                })}
              </ol>
              <Separator />
            </section>
          );
        })}
      </CardContent>
      <CardFooter className="justify-between gap-3">
        <Button type="button" variant="outline" size="lg" onClick={onBack} disabled={submitting} data-track="review_back">
          <ArrowLeft /> Back
        </Button>
        <Button type="button" size="lg" onClick={onSubmit} disabled={submitting} data-track="submit">
          {submitting ? <Loader2 className="animate-spin" /> : <Send />}
          Submit answers
        </Button>
      </CardFooter>
    </Card>
  );
}
