"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm, FormProvider, type Control } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CheckCircle2, ChevronLeft, ChevronRight, HelpCircle, Loader2 } from "lucide-react";
import { QuestionCard, type UiQuestion } from "@/components/questionnaire-renderer";
import { submitResponseAction } from "@/app/actions/responses";

type Props = {
  auditId: string;
  auditTitle: string;
  clinicalDomain: string;
  questions: UiQuestion[];
};

type FormShape = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  responses: Record<string, Record<string, any>>;
};

function sessionKey(auditId: string) {
  return `rt-session-${auditId}`;
}

function mintToken() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function RespondClient({ auditId, auditTitle, clinicalDomain, questions }: Props) {
  const total = questions.length;
  const form = useForm<FormShape>({
    defaultValues: { responses: {} },
    shouldUnregister: false,
    mode: "onSubmit",
  });
  const [currentIndex, setCurrentIndex] = useState(0);
  const [phase, setPhase] = useState<"form" | "done">("form");
  const [submitting, setSubmitting] = useState(false);
  const [responseId, setResponseId] = useState<string | null>(null);
  const [sessionToken, setSessionToken] = useState("");
  const [isKiosk, setIsKiosk] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const questionContainerRef = useRef<HTMLDivElement>(null);

  const current = questions[currentIndex];
  const isLast = currentIndex === total - 1;
  const progressPct = Math.round(((currentIndex + 1) / total) * 100);

  // Boot: pull or mint sessionToken; detect kiosk mode
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setIsKiosk(params.get("kiosk") === "1");
    const key = sessionKey(auditId);
    let token = sessionStorage.getItem(key);
    if (!token) {
      token = mintToken();
      sessionStorage.setItem(key, token);
    }
    setSessionToken(token);
  }, [auditId]);

  // Page title reflects current question
  useEffect(() => {
    if (phase === "done") {
      document.title = `Thank you — ${auditTitle}`;
      return;
    }
    document.title = `Q${currentIndex + 1} of ${total} — ${auditTitle}`;
  }, [currentIndex, total, auditTitle, phase]);

  // Focus management: scroll the question into view on change
  useEffect(() => {
    if (phase !== "form") return;
    if (questionContainerRef.current) {
      questionContainerRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [currentIndex, phase]);

  const submit = useCallback(async () => {
    const ok = await form.trigger();
    if (!ok) {
      toast.error("Please answer the required questions.");
      return;
    }
    if (!sessionToken) {
      toast.error("Browser session not ready. Refresh and try again.");
      return;
    }
    setSubmitting(true);
    try {
      const values = form.getValues();
      const result = await submitResponseAction({
        auditId,
        sessionToken,
        responses: values.responses ?? {},
      });
      if (!result.ok) {
        if (result.fieldErrors) {
          for (const [path, message] of Object.entries(result.fieldErrors)) {
            // path is like "responses.qId.bId"
            form.setError(path as `responses.${string}.${string}`, { type: "server", message });
          }
          // Jump to first question with an error
          const firstPath = Object.keys(result.fieldErrors)[0];
          if (firstPath) {
            const parts = firstPath.split(".");
            const qId = parts[1];
            const idx = questions.findIndex((q) => q.id === qId);
            if (idx >= 0) setCurrentIndex(idx);
          }
        }
        toast.error(result.error ?? "Failed to submit. Your answers are preserved, please try again.");
        return;
      }
      setResponseId(result.responseId);
      setPhase("done");
    } catch {
      toast.error("Failed to submit. Your answers are preserved, please try again.");
    } finally {
      setSubmitting(false);
    }
  }, [auditId, form, questions, sessionToken]);

  const advance = useCallback(async () => {
    if (!current) return;
    const ok = await form.trigger(`responses.${current.id}` as `responses.${string}`);
    if (!ok) {
      return;
    }
    if (isLast) {
      await submit();
    } else {
      setCurrentIndex((i) => i + 1);
    }
  }, [current, form, isLast, submit]);

  const goBack = useCallback(() => {
    setCurrentIndex((i) => Math.max(0, i - 1));
  }, []);

  // Keyboard: Enter advances (except when focus is in textarea)
  useEffect(() => {
    if (phase !== "form") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "TEXTAREA") return;
      if (e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      advance();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, advance]);

  const startNew = useCallback(() => {
    const key = sessionKey(auditId);
    sessionStorage.removeItem(key);
    const token = mintToken();
    sessionStorage.setItem(key, token);
    setSessionToken(token);
    form.reset({ responses: {} });
    setCurrentIndex(0);
    setResponseId(null);
    setPhase("form");
  }, [auditId, form]);

  const headerMeta = useMemo(() => {
    const pretty = clinicalDomain.replace(/\b\w/g, (c) => c.toUpperCase());
    return `${pretty} • ~${Math.max(1, Math.round(total * 0.25))} min`;
  }, [clinicalDomain, total]);

  if (phase === "done") {
    return (
      <main className="min-h-screen bg-[var(--bg)] flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-5">
          <div className="mx-auto w-16 h-16 rounded-full bg-[var(--success)]/10 flex items-center justify-center">
            <CheckCircle2 className="w-10 h-10 text-[var(--success)]" />
          </div>
          <h1 className="text-3xl font-semibold text-[var(--text)]">Thank you</h1>
          <p className="text-[var(--text-muted)]">
            Your answers have been recorded. You can close this window.
          </p>
          {responseId && (
            <p className="text-sm font-mono text-[var(--text-subtle)]">Reference: {responseId}</p>
          )}
          {isKiosk && (
            <div className="pt-6 border-t border-[var(--border)] mt-8">
              <Button variant="outline" onClick={startNew} className="min-h-[44px]">
                Start a new response
              </Button>
            </div>
          )}
        </div>
      </main>
    );
  }

  if (!current) {
    return null;
  }

  return (
    <FormProvider {...form}>
      <main className="min-h-screen bg-[var(--bg)] flex flex-col">
        <header className="w-full border-b border-[var(--border)] bg-[var(--bg-elev)]">
          <div className="max-w-[560px] mx-auto px-4 py-4 md:py-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-[var(--text-subtle)]">Open Clinical Audit</span>
              <button
                type="button"
                aria-label="About this audit"
                onClick={() => setShowHelp((s) => !s)}
                className="text-[var(--text-subtle)] hover:text-[var(--text)] p-2 -m-2"
              >
                <HelpCircle className="w-5 h-5" />
              </button>
            </div>
            <div>
              <h1 className="text-[22px] font-semibold text-[var(--text)] leading-tight">{auditTitle}</h1>
              <p className="text-sm text-[var(--text-muted)] mt-1">{headerMeta}</p>
            </div>
            {showHelp && (
              <p className="text-sm text-[var(--text-muted)] bg-slate-50 rounded-md p-3 leading-relaxed">
                Your answers are collected anonymously for clinical quality improvement.
                They aren&apos;t linked to your medical record.
              </p>
            )}
            <div className="space-y-2 pt-1">
              <div
                className="h-2 w-full bg-slate-100 rounded-full overflow-hidden"
                role="progressbar"
                aria-valuenow={currentIndex + 1}
                aria-valuemin={1}
                aria-valuemax={total}
                aria-label={`Question ${currentIndex + 1} of ${total}`}
              >
                <div
                  className="h-full bg-primary transition-[width] duration-200 ease-out"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="text-xs text-[var(--text-subtle)]">
                Question {currentIndex + 1} of {total}
              </p>
            </div>
          </div>
        </header>

        <section className="flex-1 w-full">
          <div className="max-w-[560px] mx-auto px-4 py-8 md:py-10" ref={questionContainerRef}>
            <div
              key={current.id}
              className="animate-in fade-in slide-in-from-right-4 duration-200 motion-reduce:animate-none"
            >
              <QuestionCard
                question={current}
                mode="fill"
                // The renderer uses a structural `Control<any>` because the form shape is
                // dynamic per questionnaire. Cast here to bridge the strongly typed parent.
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                control={form.control as unknown as Control<any>}
                errors={form.formState.errors}
              />
            </div>
          </div>
        </section>

        <footer className="w-full border-t border-[var(--border)] bg-[var(--bg-elev)] sticky bottom-0">
          <div className="max-w-[560px] mx-auto px-4 py-4 flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={goBack}
              disabled={currentIndex === 0 || submitting}
              className="min-h-[44px]"
            >
              <ChevronLeft className="w-4 h-4 mr-1" /> Previous
            </Button>
            <Button
              type="button"
              onClick={advance}
              disabled={submitting}
              className="min-h-[44px] bg-primary text-primary-foreground hover:bg-primary/90 px-6"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Submitting…
                </>
              ) : isLast ? (
                "Submit"
              ) : (
                <>
                  Next <ChevronRight className="w-4 h-4 ml-1" />
                </>
              )}
            </Button>
          </div>
        </footer>
      </main>
    </FormProvider>
  );
}
