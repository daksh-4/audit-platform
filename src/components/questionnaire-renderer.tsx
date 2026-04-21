"use client";

import { Controller, type Control, type FieldError, type FieldErrors } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { ChevronDown } from "lucide-react";
import { useState } from "react";

export type UiBlock = {
  id: string;
  type:
    | "SHORT_TEXT"
    | "LONG_TEXT"
    | "NUMBER"
    | "DATE"
    | "YES_NO"
    | "OPTIONS_SINGLE"
    | "OPTIONS_MULTIPLE"
    | "ADDRESS";
  label: string;
  required: boolean;
  options?: string[];
};

export type UiQuestion = {
  id: string;
  type?: "QUESTION" | "PAGE_BREAK";
  title: string;
  blocks: UiBlock[];
  required?: boolean;
  justification?: string;
};

type RendererBase = { question: UiQuestion };

type PreviewProps = RendererBase & { mode: "preview" };

type FillProps = RendererBase & {
  mode: "fill";
  // RHF control — `any` here because the form shape is dynamic per-questionnaire.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  control: Control<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  errors?: FieldErrors<any>;
};

type Props = PreviewProps | FillProps;

function Justification({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 text-sm text-[var(--text-muted)] hover:text-[var(--text)]"
        aria-expanded={open}
      >
        Why we ask
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <p className="text-sm text-[var(--text-muted)] mt-2 leading-relaxed">{text}</p>}
    </div>
  );
}

function fieldError(errors: FieldErrors | undefined, questionId: string, blockId: string): string | undefined {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const node = (errors as any)?.responses?.[questionId]?.[blockId] as FieldError | undefined;
  return node?.message as string | undefined;
}

export function QuestionCard(props: Props) {
  const { question } = props;
  if (question.type === "PAGE_BREAK") return null;

  return (
    <div className="space-y-5">
      <div>
        <Label className="text-[18px] font-semibold text-[var(--text)] leading-snug">
          {question.title || "Untitled question"}
          {question.required !== false && (
            <span className="text-[var(--danger)] ml-1" aria-hidden>
              *
            </span>
          )}
        </Label>
        {question.justification && <Justification text={question.justification} />}
      </div>

      <div className="space-y-6">
        {question.blocks.map((block) =>
          props.mode === "preview" ? (
            <PreviewBlock key={block.id} block={block} />
          ) : (
            <FillBlock
              key={block.id}
              questionId={question.id}
              block={block}
              control={props.control}
              errorMessage={fieldError(props.errors, question.id, block.id)}
            />
          )
        )}
      </div>
    </div>
  );
}

function BlockLabel({ block }: { block: UiBlock }) {
  if (!block.label) return null;
  return (
    <Label className="text-sm font-medium text-[var(--text)]">
      {block.label}
      {block.required && (
        <span className="text-[var(--danger)] ml-1" aria-hidden>
          *
        </span>
      )}
    </Label>
  );
}

function PreviewBlock({ block }: { block: UiBlock }) {
  return (
    <div className="space-y-2">
      <BlockLabel block={block} />
      {block.type === "SHORT_TEXT" && (
        <Input placeholder="Type answer here…" disabled className="bg-slate-50/50" />
      )}
      {block.type === "LONG_TEXT" && (
        <Textarea placeholder="Type a detailed answer here…" disabled className="bg-slate-50/50 min-h-[100px]" />
      )}
      {block.type === "NUMBER" && (
        <Input type="number" placeholder="Enter a number…" disabled className="bg-slate-50/50 max-w-[200px]" />
      )}
      {block.type === "DATE" && (
        <Input type="date" disabled className="bg-slate-50/50 max-w-[200px] text-slate-500" />
      )}
      {block.type === "ADDRESS" && (
        <Textarea placeholder="Street&#10;City, Country&#10;Postcode" disabled className="bg-slate-50/50 min-h-[100px]" />
      )}
      {block.type === "YES_NO" && (
        <div className="flex gap-6 mt-1">
          <label className="flex items-center gap-2 opacity-70 cursor-not-allowed">
            <input type="radio" disabled className="w-4 h-4" /> <span className="text-sm">Yes</span>
          </label>
          <label className="flex items-center gap-2 opacity-70 cursor-not-allowed">
            <input type="radio" disabled className="w-4 h-4" /> <span className="text-sm">No</span>
          </label>
        </div>
      )}
      {block.type === "OPTIONS_SINGLE" && (
        <div className="space-y-2 mt-1">
          {block.options?.map((opt) => (
            <label key={opt} className="flex items-start gap-3 opacity-70 cursor-not-allowed">
              <input type="radio" disabled className="w-4 h-4 mt-0.5 text-primary" />
              <span className="text-sm">{opt}</span>
            </label>
          ))}
        </div>
      )}
      {block.type === "OPTIONS_MULTIPLE" && (
        <div className="space-y-2 mt-1">
          {block.options?.map((opt) => (
            <label key={opt} className="flex items-start gap-3 opacity-70 cursor-not-allowed">
              <input type="checkbox" disabled className="w-4 h-4 mt-0.5 rounded text-primary" />
              <span className="text-sm">{opt}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function FillBlock({
  questionId,
  block,
  control,
  errorMessage,
}: {
  questionId: string;
  block: UiBlock;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  control: Control<any>;
  errorMessage?: string;
}) {
  const name = `responses.${questionId}.${block.id}`;
  const describedBy = errorMessage ? `${block.id}-error` : undefined;
  const invalid = Boolean(errorMessage);

  return (
    <div className="space-y-2">
      <BlockLabel block={block} />

      {block.type === "SHORT_TEXT" && (
        <Controller
          control={control}
          name={name}
          defaultValue=""
          render={({ field }) => (
            <Input
              {...field}
              value={field.value ?? ""}
              aria-invalid={invalid}
              aria-describedby={describedBy}
              autoComplete="off"
            />
          )}
        />
      )}

      {block.type === "LONG_TEXT" && (
        <Controller
          control={control}
          name={name}
          defaultValue=""
          render={({ field }) => (
            <Textarea
              {...field}
              value={field.value ?? ""}
              aria-invalid={invalid}
              aria-describedby={describedBy}
              className="min-h-[120px]"
            />
          )}
        />
      )}

      {block.type === "NUMBER" && (
        <Controller
          control={control}
          name={name}
          defaultValue=""
          render={({ field }) => (
            <Input
              {...field}
              value={field.value ?? ""}
              type="number"
              inputMode="decimal"
              aria-invalid={invalid}
              aria-describedby={describedBy}
              className="max-w-[240px]"
            />
          )}
        />
      )}

      {block.type === "DATE" && (
        <Controller
          control={control}
          name={name}
          defaultValue=""
          render={({ field }) => (
            <Input
              {...field}
              value={field.value ?? ""}
              type="date"
              aria-invalid={invalid}
              aria-describedby={describedBy}
              className="max-w-[240px]"
            />
          )}
        />
      )}

      {block.type === "ADDRESS" && (
        <Controller
          control={control}
          name={name}
          defaultValue=""
          render={({ field }) => (
            <Textarea
              {...field}
              value={field.value ?? ""}
              aria-invalid={invalid}
              aria-describedby={describedBy}
              placeholder="Street&#10;City, Country&#10;Postcode"
              className="min-h-[120px]"
            />
          )}
        />
      )}

      {block.type === "YES_NO" && (
        <Controller
          control={control}
          name={name}
          defaultValue=""
          render={({ field }) => (
            <RadioGroup
              value={field.value ?? ""}
              onValueChange={field.onChange}
              aria-invalid={invalid}
              aria-describedby={describedBy}
              className="gap-2"
            >
              {[
                { value: "yes", label: "Yes" },
                { value: "no", label: "No" },
              ].map((o) => (
                <label key={o.value} className="flex items-center gap-3 py-2 min-h-[44px] cursor-pointer">
                  <RadioGroupItem value={o.value} />
                  <span className="text-base text-[var(--text)]">{o.label}</span>
                </label>
              ))}
            </RadioGroup>
          )}
        />
      )}

      {block.type === "OPTIONS_SINGLE" && (
        <Controller
          control={control}
          name={name}
          defaultValue=""
          render={({ field }) => (
            <RadioGroup
              value={field.value ?? ""}
              onValueChange={field.onChange}
              aria-invalid={invalid}
              aria-describedby={describedBy}
              className="gap-2"
            >
              {(block.options ?? []).map((opt) => (
                <label key={opt} className="flex items-start gap-3 py-2 min-h-[44px] cursor-pointer">
                  <RadioGroupItem value={opt} className="mt-1" />
                  <span className="text-base text-[var(--text)] leading-snug">{opt}</span>
                </label>
              ))}
            </RadioGroup>
          )}
        />
      )}

      {block.type === "OPTIONS_MULTIPLE" && (
        <Controller
          control={control}
          name={name}
          defaultValue={[]}
          render={({ field }) => {
            const value: string[] = Array.isArray(field.value) ? field.value : [];
            return (
              <div className="space-y-2" aria-invalid={invalid} aria-describedby={describedBy}>
                {(block.options ?? []).map((opt) => {
                  const checked = value.includes(opt);
                  return (
                    <label
                      key={opt}
                      className="flex items-start gap-3 py-2 min-h-[44px] cursor-pointer"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(next) => {
                          if (next) {
                            if (!value.includes(opt)) field.onChange([...value, opt]);
                          } else {
                            field.onChange(value.filter((v) => v !== opt));
                          }
                        }}
                        className="mt-1"
                      />
                      <span className="text-base text-[var(--text)] leading-snug">{opt}</span>
                    </label>
                  );
                })}
              </div>
            );
          }}
        />
      )}

      {errorMessage && (
        <p id={describedBy} role="alert" className="text-sm text-[var(--danger)] flex items-center gap-1.5">
          <span aria-hidden>⚠</span> {errorMessage}
        </p>
      )}
    </div>
  );
}
