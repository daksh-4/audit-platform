"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  ArrowLeft,
  Download,
  Link2,
  ChevronLeft,
  ChevronRight,
  Inbox,
} from "lucide-react";

type SnapshotBlock = {
  id: string;
  type: string;
  label: string;
  required?: boolean;
  options?: string[];
};
type SnapshotQuestion = {
  id: string;
  orderId: number;
  type: "QUESTION" | "PAGE_BREAK";
  text: string;
  required?: boolean;
  justification?: string | null;
  blocks: SnapshotBlock[];
};
type Snapshot = { version: number; questions: SnapshotQuestion[] };

type Row = {
  id: string;
  submittedAt: string;
  data: string;
  snapshot: string;
};

type Props = {
  auditId: string;
  auditTitle: string;
  auditStatus: "DRAFT" | "PUBLISHED";
  questionCount: number;
  totalResponses: number;
  lastIn: string | null;
  page: number;
  pageSize: number;
  rows: Row[];
};

function safeParse<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return String(value);
  return String(value);
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return mins <= 1 ? "just now" : `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString();
}

export function ResponsesDashboard({
  auditId,
  auditTitle,
  auditStatus,
  questionCount,
  totalResponses,
  lastIn,
  page,
  pageSize,
  rows,
}: Props) {
  const [activeRow, setActiveRow] = useState<Row | null>(null);

  const shareableLink =
    typeof window !== "undefined"
      ? `${window.location.origin}/audit/${auditId}/respond`
      : `/audit/${auditId}/respond`;

  const previewColumns = useMemo(() => {
    if (rows.length === 0) return [] as { qId: string; bId: string; label: string }[];
    const snap = safeParse<Snapshot>(rows[0].snapshot);
    if (!snap) return [];
    const columns: { qId: string; bId: string; label: string }[] = [];
    for (const q of snap.questions) {
      if (q.type === "PAGE_BREAK") continue;
      for (const b of q.blocks) {
        const label = b.label?.trim() ? b.label : q.text;
        columns.push({ qId: q.id, bId: b.id, label });
        if (columns.length >= 4) return columns;
      }
    }
    return columns;
  }, [rows]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareableLink).then(
      () => toast.success("Link copied"),
      () => toast.error("Couldn't copy link")
    );
  };

  const handleExport = () => {
    window.location.href = `/api/audits/${auditId}/responses/export`;
  };

  const totalPages = Math.max(1, Math.ceil(totalResponses / pageSize));
  const rangeFrom = totalResponses === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeTo = Math.min(page * pageSize, totalResponses);

  return (
    <main className="min-h-screen bg-[var(--bg)]">
      <div className="max-w-6xl mx-auto p-6 md:p-10 space-y-8">
        <div className="flex items-start justify-between gap-6 flex-wrap">
          <div className="space-y-1">
            <Link
              href={`/builder?id=${auditId}`}
              className="text-sm text-[var(--text-muted)] hover:text-[var(--text)] flex items-center gap-1"
            >
              <ArrowLeft className="w-4 h-4" /> Back to audit
            </Link>
            <h1 className="text-[22px] font-semibold text-[var(--text)]">{auditTitle}</h1>
            <p className="text-sm text-[var(--text-muted)]">
              {questionCount} question{questionCount === 1 ? "" : "s"} ·{" "}
              <Badge
                variant="secondary"
                className={
                  auditStatus === "PUBLISHED"
                    ? "bg-primary/10 text-primary"
                    : "bg-slate-100 text-slate-700"
                }
              >
                {auditStatus}
              </Badge>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {auditStatus === "PUBLISHED" && (
              <Button variant="outline" onClick={handleCopyLink}>
                <Link2 className="w-4 h-4 mr-2" /> Copy link
              </Button>
            )}
            <Button
              onClick={handleExport}
              disabled={totalResponses === 0}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              <Download className="w-4 h-4 mr-2" /> Export CSV
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <SummaryCard label="Responses" value={String(totalResponses)} />
          <SummaryCard
            label="Completion"
            value={totalResponses > 0 ? "100%" : "—"}
            hint={totalResponses > 0 ? "Required fields answered" : undefined}
          />
          <SummaryCard
            label="Last in"
            value={lastIn ? formatTimestamp(lastIn) : "—"}
          />
        </div>

        {totalResponses === 0 ? (
          <EmptyState
            status={auditStatus}
            shareableLink={shareableLink}
            onCopy={handleCopyLink}
          />
        ) : (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elev)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-[var(--border)]">
                  <tr className="text-left text-xs uppercase tracking-wider text-[var(--text-subtle)]">
                    <th className="px-4 py-3 w-20">#</th>
                    <th className="px-4 py-3">Submitted</th>
                    {previewColumns.map((c) => (
                      <th key={`${c.qId}.${c.bId}`} className="px-4 py-3 font-medium">
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, idx) => {
                    const rowNumber = totalResponses - ((page - 1) * pageSize + idx);
                    const data = safeParse<Record<string, Record<string, unknown>>>(r.data) ?? {};
                    return (
                      <tr
                        key={r.id}
                        onClick={() => setActiveRow(r)}
                        className="border-b border-[var(--border)] last:border-b-0 hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="px-4 py-3 font-mono text-[var(--text-subtle)]">
                          {String(rowNumber).padStart(3, "0")}
                        </td>
                        <td className="px-4 py-3 text-[var(--text-muted)]">
                          {formatTimestamp(r.submittedAt)}
                        </td>
                        {previewColumns.map((c) => (
                          <td key={`${c.qId}.${c.bId}`} className="px-4 py-3 text-[var(--text)]">
                            {formatValue(data[c.qId]?.[c.bId])}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-t border-[var(--border)] text-sm">
              <span className="text-[var(--text-muted)]">
                Showing {rangeFrom}–{rangeTo} of {totalResponses}
              </span>
              <div className="flex items-center gap-2">
                <PaginationLink
                  href={`?page=${page - 1}`}
                  disabled={page <= 1}
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </PaginationLink>
                <span className="text-[var(--text-subtle)] text-xs px-2">
                  Page {page} of {totalPages}
                </span>
                <PaginationLink
                  href={`?page=${page + 1}`}
                  disabled={page >= totalPages}
                  aria-label="Next page"
                >
                  <ChevronRight className="w-4 h-4" />
                </PaginationLink>
              </div>
            </div>
          </div>
        )}
      </div>

      <Dialog
        open={activeRow !== null}
        onOpenChange={(open) => {
          if (!open) setActiveRow(null);
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Response detail</DialogTitle>
            <DialogDescription>
              {activeRow &&
                `Submitted ${new Date(activeRow.submittedAt).toLocaleString()} · Reference ${activeRow.id}`}
            </DialogDescription>
          </DialogHeader>
          {activeRow && <ResponseDetail row={activeRow} />}
        </DialogContent>
      </Dialog>
    </main>
  );
}

function SummaryCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elev)] p-5">
      <p className="text-xs uppercase tracking-wider text-[var(--text-subtle)] font-medium">
        {label}
      </p>
      <p className="text-3xl font-semibold text-[var(--text)] mt-2">{value}</p>
      {hint && <p className="text-xs text-[var(--text-muted)] mt-1">{hint}</p>}
    </div>
  );
}

function EmptyState({
  status,
  shareableLink,
  onCopy,
}: {
  status: "DRAFT" | "PUBLISHED";
  shareableLink: string;
  onCopy: () => void;
}) {
  return (
    <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg-elev)] p-10 text-center space-y-4">
      <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center">
        <Inbox className="w-6 h-6 text-[var(--text-subtle)]" />
      </div>
      <div>
        <h2 className="text-lg font-semibold text-[var(--text)]">No responses yet</h2>
        {status === "PUBLISHED" ? (
          <p className="text-sm text-[var(--text-muted)] mt-1">Share this link to start collecting:</p>
        ) : (
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Publish this audit to start collecting responses.
          </p>
        )}
      </div>
      {status === "PUBLISHED" && (
        <div className="flex items-center justify-center gap-2 max-w-lg mx-auto">
          <code className="flex-1 text-xs bg-slate-100 rounded px-3 py-2 truncate text-left">
            {shareableLink}
          </code>
          <Button variant="outline" size="sm" onClick={onCopy}>
            Copy
          </Button>
        </div>
      )}
    </div>
  );
}

function PaginationLink({
  href,
  disabled,
  children,
  ...rest
}: {
  href: string;
  disabled: boolean;
  children: React.ReactNode;
  "aria-label"?: string;
}) {
  if (disabled) {
    return (
      <span
        aria-disabled
        className="inline-flex items-center justify-center w-8 h-8 rounded border border-[var(--border)] text-[var(--text-subtle)] opacity-50"
        {...rest}
      >
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href}
      className="inline-flex items-center justify-center w-8 h-8 rounded border border-[var(--border)] text-[var(--text-muted)] hover:bg-slate-50 hover:text-[var(--text)]"
      {...rest}
    >
      {children}
    </Link>
  );
}

function ResponseDetail({ row }: { row: Row }) {
  const snapshot = useMemo(() => safeParse<Snapshot>(row.snapshot), [row.snapshot]);
  const data = useMemo(() => safeParse<Record<string, Record<string, unknown>>>(row.data) ?? {}, [row.data]);

  if (!snapshot) {
    return <p className="text-sm text-[var(--text-muted)]">Unable to read this response.</p>;
  }

  return (
    <div className="max-h-[60vh] overflow-y-auto -mx-4 px-4 space-y-5">
      {snapshot.questions
        .filter((q) => q.type !== "PAGE_BREAK")
        .map((q) => (
          <div key={q.id} className="space-y-3 pb-4 border-b border-[var(--border)] last:border-b-0">
            <p className="text-sm font-semibold text-[var(--text)]">{q.text}</p>
            <div className="space-y-2">
              {q.blocks.map((b) => (
                <div key={b.id} className="flex items-start gap-4 text-sm">
                  <span className="text-[var(--text-muted)] w-40 shrink-0">
                    {b.label || "Answer"}
                  </span>
                  <span className="text-[var(--text)] flex-1 whitespace-pre-wrap break-words">
                    {formatValue(data[q.id]?.[b.id])}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
    </div>
  );
}
