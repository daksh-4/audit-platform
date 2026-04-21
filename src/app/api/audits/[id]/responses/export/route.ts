import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/dal";
import { buildQuestionnaireSnapshot } from "@/lib/serialization";

type Ctx = { params: Promise<{ id: string }> };

type SnapshotBlock = {
  id: string;
  type: string;
  label: string;
  options?: string[];
};
type SnapshotQuestion = {
  id: string;
  orderId: number;
  type: "QUESTION" | "PAGE_BREAK";
  text: string;
  blocks: SnapshotBlock[];
};
type Snapshot = { version: number; questions: SnapshotQuestion[] };

function csvField(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  const str = Array.isArray(value)
    ? value.join("; ")
    : typeof value === "boolean"
      ? value
        ? "yes"
        : "no"
      : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "audit";
}

function parseSnapshot(raw: string): Snapshot | null {
  try {
    return JSON.parse(raw) as Snapshot;
  } catch {
    return null;
  }
}

export async function GET(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const audit = await prisma.audit.findUnique({
    where: { id },
    select: { id: true, title: true, createdById: true },
  });
  if (!audit) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (audit.createdById !== session.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const questionnaire = await prisma.questionnaire.findFirst({
    where: { auditId: id },
    orderBy: { version: "desc" },
    include: {
      questions: { orderBy: { orderId: "asc" } },
      responses: { orderBy: { submittedAt: "asc" } },
    },
  });

  // Build column set: prefer first response's snapshot; fall back to live questionnaire.
  let snapshot: Snapshot | null = null;
  if (questionnaire && questionnaire.responses.length > 0) {
    snapshot = parseSnapshot(questionnaire.responses[0].questionnaireSnapshot);
  }
  if (!snapshot && questionnaire) {
    const rebuilt = buildQuestionnaireSnapshot(questionnaire.questions);
    snapshot = parseSnapshot(rebuilt);
  }

  const columns: { qId: string; bId: string; header: string }[] = [];
  if (snapshot) {
    for (const q of snapshot.questions) {
      if (q.type === "PAGE_BREAK") continue;
      for (const b of q.blocks) {
        const qText = q.text?.trim() || "Untitled";
        const bLabel = b.label?.trim() || "Answer";
        columns.push({ qId: q.id, bId: b.id, header: `${qText} — ${bLabel}` });
      }
    }
  }

  const headerRow = ["response_id", "submitted_at", ...columns.map((c) => csvField(c.header))].join(",");
  const dataRows =
    questionnaire?.responses.map((r) => {
      let data: Record<string, Record<string, unknown>> = {};
      try {
        data = JSON.parse(r.data);
      } catch {
        data = {};
      }
      const cells = columns.map((c) => csvField(data[c.qId]?.[c.bId]));
      return [csvField(r.id), csvField(r.submittedAt.toISOString()), ...cells].join(",");
    }) ?? [];

  const csv = [headerRow, ...dataRows].join("\n");
  const filename = `${slugify(audit.title)}-responses.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
}
