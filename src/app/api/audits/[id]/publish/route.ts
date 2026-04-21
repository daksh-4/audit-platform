import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/dal";
import { parseQuestionMetadata } from "@/lib/serialization";

type Ctx = { params: Promise<{ id: string }> };

type ValidationError = { field: string; message: string };

export async function POST(_request: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const audit = await prisma.audit.findUnique({
    where: { id },
    include: {
      questionnaires: {
        orderBy: { version: "desc" },
        take: 1,
        include: { questions: { orderBy: { orderId: "asc" } } },
      },
    },
  });

  if (!audit) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (audit.createdById !== session.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const questionnaire = audit.questionnaires[0];
  if (!questionnaire) {
    return NextResponse.json({ error: "No questionnaire to publish." }, { status: 400 });
  }
  if (questionnaire.status !== "DRAFT") {
    return NextResponse.json({ error: "Only draft audits can be published." }, { status: 409 });
  }

  const errors: ValidationError[] = [];
  const nonPageBreakQuestions = questionnaire.questions.filter((q) => q.type !== "PAGE_BREAK");

  if (nonPageBreakQuestions.length === 0) {
    errors.push({ field: "questionnaire", message: "Add at least one question before publishing." });
  }

  questionnaire.questions.forEach((q, idx) => {
    if (q.type === "PAGE_BREAK") return;
    if (!q.text.trim()) {
      errors.push({ field: `q${idx + 1}`, message: `Question ${idx + 1} has no title.` });
    }
    const { blocks } = parseQuestionMetadata(q.metadata);
    if (blocks.length === 0) {
      errors.push({
        field: `q${idx + 1}`,
        message: `Question ${idx + 1} needs at least one response block.`,
      });
    }
    blocks.forEach((b, bIdx) => {
      if (b.type === "OPTIONS_SINGLE" || b.type === "OPTIONS_MULTIPLE") {
        const opts = (b.options ?? []).filter((o) => o.trim());
        if (opts.length === 0) {
          errors.push({
            field: `q${idx + 1}.b${bIdx + 1}`,
            message: `Question ${idx + 1}, block ${bIdx + 1} has no options.`,
          });
        }
      }
    });
  });

  if (errors.length > 0) {
    return NextResponse.json(
      { error: "Validation failed. Fix these before publishing.", issues: errors },
      { status: 400 }
    );
  }

  await prisma.questionnaire.update({
    where: { id: questionnaire.id },
    data: { status: "PUBLISHED" },
  });

  return NextResponse.json({ ok: true, status: "PUBLISHED" });
}

export async function DELETE(_request: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const audit = await prisma.audit.findUnique({
    where: { id },
    include: {
      questionnaires: {
        orderBy: { version: "desc" },
        take: 1,
        select: { id: true, status: true },
      },
    },
  });

  if (!audit) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (audit.createdById !== session.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const questionnaire = audit.questionnaires[0];
  if (!questionnaire) {
    return NextResponse.json({ error: "Nothing to unpublish." }, { status: 400 });
  }

  await prisma.questionnaire.update({
    where: { id: questionnaire.id },
    data: { status: "DRAFT" },
  });

  return NextResponse.json({ ok: true, status: "DRAFT" });
}
