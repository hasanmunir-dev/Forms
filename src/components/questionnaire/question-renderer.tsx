"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { AnswerValue, QuestionConfig } from "@/lib/questionnaire/types";

export type RendererProps = {
  question: QuestionConfig;
  value: AnswerValue | undefined;
  /** Called with the new value on every change. `null` clears the answer. */
  onChange: (value: AnswerValue) => void;
  /** Called on the first touch of a control, even if the value does not change. */
  onInteract?: () => void;
  invalid?: boolean;
  /** id of the element that labels the control (the question text). */
  labelledBy: string;
  describedBy?: string;
  /** DOM id for the primary control so `<FormLabel htmlFor>` can target it. */
  id: string;
};

/**
 * Renders one question from its configuration. To add a question or change its
 * options, edit `src/config/questionnaire.ts` — nothing here is question-specific.
 */
export function QuestionRenderer(props: RendererProps) {
  const { question } = props;
  switch (question.type) {
    case "short_text":
      return <ShortText {...props} />;
    case "long_text":
      return <LongText {...props} />;
    case "single_choice":
    case "yes_no":
      return <SingleChoice {...props} />;
    case "multiple_choice":
      return <MultipleChoice {...props} />;
    case "dropdown":
      return <DropdownChoice {...props} />;
    case "likert":
      return <LikertScale {...props} />;
    case "rating":
      return <RatingScale {...props} />;
    case "number":
      return <NumberField {...props} />;
    case "date":
      return <DateField {...props} />;
  }
}

/* ───────────── text ───────────── */

function ShortText({ question, value, onChange, onInteract, invalid, id, describedBy }: RendererProps) {
  return (
    <Input
      id={id}
      value={typeof value === "string" ? value : ""}
      placeholder={question.placeholder}
      maxLength={question.validation?.maxLength}
      aria-invalid={invalid}
      aria-describedby={describedBy}
      autoComplete="off"
      onFocus={onInteract}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function LongText({ question, value, onChange, onInteract, invalid, id, describedBy }: RendererProps) {
  const text = typeof value === "string" ? value : "";
  const max = question.validation?.maxLength;
  return (
    <div className="grid gap-1.5">
      <Textarea
        id={id}
        value={text}
        placeholder={question.placeholder ?? "Type your answer here…"}
        maxLength={max}
        rows={6}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onFocus={onInteract}
        onChange={(e) => onChange(e.target.value)}
      />
      {max ? (
        <p className="text-right text-xs text-muted-foreground" aria-live="polite">
          {text.length} / {max}
        </p>
      ) : null}
    </div>
  );
}

/* ───────────── choice ───────────── */

function OptionCard({ selected, children, htmlFor }: { selected: boolean; children: React.ReactNode; htmlFor: string }) {
  return (
    <Label
      htmlFor={htmlFor}
      className={cn(
        "flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-base font-normal transition-colors hover:bg-accent",
        selected && "border-primary bg-primary/5",
      )}
    >
      {children}
    </Label>
  );
}

function SingleChoice({ question, value, onChange, onInteract, invalid, id, labelledBy, describedBy }: RendererProps) {
  const options = question.options?.length
    ? question.options
    : [
        { value: "yes", label: "Yes" },
        { value: "no", label: "No" },
      ];
  return (
    <RadioGroup
      id={id}
      value={typeof value === "string" ? value : ""}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-invalid={invalid}
      onValueChange={(v) => {
        onInteract?.();
        onChange(v);
      }}
      className="gap-2"
    >
      {options.map((o) => {
        const optionId = `${id}-${o.value}`;
        return (
          <OptionCard key={o.value} htmlFor={optionId} selected={value === o.value}>
            <RadioGroupItem id={optionId} value={o.value} />
            <span>{o.label}</span>
          </OptionCard>
        );
      })}
    </RadioGroup>
  );
}

function MultipleChoice({ question, value, onChange, onInteract, id, labelledBy, describedBy }: RendererProps) {
  const selected = Array.isArray(value) ? value : [];
  const options = question.options ?? [];

  function toggle(optionValue: string, checked: boolean) {
    onInteract?.();
    const option = options.find((o) => o.value === optionValue);
    let next: string[];
    if (!checked) next = selected.filter((v) => v !== optionValue);
    else if (option?.exclusive) next = [optionValue]; // "None" clears everything else
    else next = [...selected.filter((v) => !options.find((o) => o.value === v)?.exclusive), optionValue];
    // Keep config order so stored arrays are stable.
    next = options.map((o) => o.value).filter((v) => next.includes(v));
    onChange(next.length ? next : null);
  }

  return (
    <div role="group" aria-labelledby={labelledBy} aria-describedby={describedBy} id={id} className="grid gap-2">
      {options.map((o) => {
        const optionId = `${id}-${o.value}`;
        const checked = selected.includes(o.value);
        return (
          <OptionCard key={o.value} htmlFor={optionId} selected={checked}>
            <Checkbox id={optionId} checked={checked} onCheckedChange={(c) => toggle(o.value, c === true)} />
            <span>{o.label}</span>
          </OptionCard>
        );
      })}
    </div>
  );
}

function DropdownChoice({ question, value, onChange, onInteract, invalid, id, labelledBy, describedBy }: RendererProps) {
  return (
    <Select
      value={typeof value === "string" ? value : ""}
      onValueChange={(v) => {
        onInteract?.();
        onChange(v);
      }}
      onOpenChange={(open) => open && onInteract?.()}
    >
      <SelectTrigger id={id} aria-labelledby={labelledBy} aria-describedby={describedBy} aria-invalid={invalid} className="h-12 text-base sm:text-sm">
        <SelectValue placeholder={question.placeholder ?? "Select an option"} />
      </SelectTrigger>
      <SelectContent>
        {(question.options ?? []).map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/* ───────────── scales ───────────── */

function LikertScale({ question, value, onChange, onInteract, invalid, id, labelledBy, describedBy }: RendererProps) {
  const scale = question.scale!;
  const points = Array.from({ length: scale.max - scale.min + 1 }, (_, i) => scale.min + i);
  return (
    <RadioGroup
      id={id}
      value={typeof value === "number" ? String(value) : ""}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-invalid={invalid}
      onValueChange={(v) => {
        onInteract?.();
        onChange(Number(v));
      }}
      className="grid gap-2 sm:grid-cols-5"
    >
      {points.map((p, i) => {
        const optionId = `${id}-${p}`;
        const label = scale.labels?.[i] ?? String(p);
        const selected = value === p;
        return (
          <Label
            key={p}
            htmlFor={optionId}
            className={cn(
              "flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-base font-normal transition-colors hover:bg-accent sm:flex-col sm:justify-center sm:gap-1.5 sm:px-2 sm:text-center sm:text-sm",
              selected && "border-primary bg-primary/5",
            )}
          >
            <RadioGroupItem id={optionId} value={String(p)} />
            <span className="sm:order-first sm:text-lg sm:font-semibold" aria-hidden>
              {p}
            </span>
            <span>{label}</span>
          </Label>
        );
      })}
    </RadioGroup>
  );
}

function RatingScale({ question, value, onChange, onInteract, invalid, id, labelledBy, describedBy }: RendererProps) {
  const scale = question.scale!;
  const points = Array.from({ length: scale.max - scale.min + 1 }, (_, i) => scale.min + i);
  return (
    <div className="grid gap-2">
      <RadioGroup
        id={id}
        value={typeof value === "number" ? String(value) : ""}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        onValueChange={(v) => {
          onInteract?.();
          onChange(Number(v));
        }}
        className="flex flex-wrap gap-2"
      >
        {points.map((p) => {
          const optionId = `${id}-${p}`;
          const selected = value === p;
          return (
            <Label
              key={p}
              htmlFor={optionId}
              className={cn(
                "flex size-12 cursor-pointer items-center justify-center rounded-full border text-base font-medium transition-colors hover:bg-accent",
                selected && "border-primary bg-primary text-primary-foreground hover:bg-primary",
              )}
            >
              <RadioGroupItem id={optionId} value={String(p)} className="sr-only" />
              {p}
            </Label>
          );
        })}
      </RadioGroup>
      <div className="flex justify-between text-sm text-muted-foreground">
        <span>
          {scale.min} = {scale.minLabel}
        </span>
        <span>
          {scale.max} = {scale.maxLabel}
        </span>
      </div>
    </div>
  );
}

/* ───────────── number ───────────── */

function NumberField({ question, value, onChange, onInteract, invalid, id, labelledBy, describedBy }: RendererProps) {
  const { min = 0, max = 100, step = 1 } = question.validation ?? {};
  const num = typeof value === "number" ? value : null;

  if (question.ui === "slider") {
    return (
      <div className="grid gap-5">
        <div className="flex items-center gap-4">
          <Slider
            id={id}
            min={min}
            max={max}
            step={step}
            value={[num ?? min]}
            aria-labelledby={labelledBy}
            onValueChange={([v]) => {
              onInteract?.();
              onChange(v);
            }}
            className={cn(num === null && "opacity-60")}
          />
          <Input
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            step={step}
            className="w-24 shrink-0"
            value={num ?? ""}
            aria-label={`${question.text} (type a number)`}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            onFocus={onInteract}
            onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
          />
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {num === null ? "Move the slider or type a number to answer." : `Your answer: ${num}`}
        </p>
      </div>
    );
  }

  return (
    <Input
      id={id}
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step={step}
      value={num ?? ""}
      aria-invalid={invalid}
      aria-describedby={describedBy}
      onFocus={onInteract}
      onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
    />
  );
}

/* ───────────── date ───────────── */

function DateField({ question, value, onChange, onInteract, invalid, id, describedBy }: RendererProps) {
  const [open, setOpen] = useState(false);
  const selected = typeof value === "string" && value ? parseISO(value) : undefined;
  const { minDate, maxDate } = question.validation ?? {};
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) onInteract?.();
      }}
    >
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          aria-invalid={invalid}
          aria-describedby={describedBy}
          className={cn("h-12 w-full justify-start font-normal sm:w-72", !selected && "text-muted-foreground")}
        >
          <CalendarIcon />
          {selected ? format(selected, "PPP") : "Pick a date"}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected}
          startMonth={minDate ? parseISO(minDate) : undefined}
          endMonth={maxDate ? parseISO(maxDate) : undefined}
          disabled={[...(minDate ? [{ before: parseISO(minDate) }] : []), ...(maxDate ? [{ after: parseISO(maxDate) }] : [])]}
          onSelect={(d) => {
            onChange(d ? format(d, "yyyy-MM-dd") : null);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
