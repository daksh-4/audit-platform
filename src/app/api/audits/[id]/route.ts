import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/dal";
import { upsertAuditSchema } from "@/lib/definitions";
import { dbQuestionToUi, uiQuestionToDb } from "@/lib/serialization";

type Ctx = { params: Promise<{ id: string }> };

async function authorizeAudit(id: string, userId: string) {
  const audit = await prisma.audit.findUnique({
    where: { id },
    select: { id: true, createdById: true },
  });
  if (!audit) return { status: 404 as const };
  if (audit.createdById !== userId) return { status: 403 as const };
  return { status: 200 as const, audit };
}

export async function GET(_request: NextRequest, ctx: Ctx) {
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
  return NextResponse.json({
    id: audit.id,
    title: audit.title,
    clinicalDomain: audit.clinicalDomain,
    targetPopulation: audit.targetPopulation,
    status: questionnaire?.status ?? "DRAFT",
    questionnaireId: questionnaire?.id ?? null,
    questions: questionnaire?.questions.map(dbQuestionToUi) ?? [],
    updatedAt: audit.updatedAt.toISOString(),
  });
}

export async function PUT(request: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const auth = await authorizeAudit(id, session.userId);
  if (auth.status === 404) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (auth.status === 403) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = upsertAuditSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid audit payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }
  const { title, clinicalDomain, targetPopulation, questions } = parsed.data;

  const questionnaire = await prisma.questionnaire.findFirst({
    where: { auditId: id },
    orderBy: { version: "desc" },
    include: { _count: { select: { responses: true } } },
  });

  if (questionnaire && questionnaire.status === "PUBLISHED") {
    return NextResponse.json(
      { error: "Audit is published. Unpublish before editing." },
      { status: 409 }
    );
  }

  if (questionnaire && questionnaire._count.responses > 0) {
    return NextResponse.json(
      { error: "Responses exist. Discard responses before editing structure." },
      { status: 409 }
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.audit.update({
      where: { id },
      data: {
        title,
        clinicalDomain,
        targetPopulation: targetPopulation ?? null,
      },
    });

    const questionnaireId = questionnaire
      ? questionnaire.id
      : (
          await tx.questionnaire.create({
            data: { auditId: id, version: 1, status: "DRAFT" },
            select: { id: true },
          })
        ).id;

    await tx.question.deleteMany({ where: { questionnaireId } });
    if (questions.length > 0) {
      await tx.question.createMany({
        data: questions.map((q, i) => ({
          questionnaireId,
          ...uiQuestionToDb(q, i),
        })),
      });
    }
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const auth = await authorizeAudit(id, session.userId);
  if (auth.status === 404) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (auth.status === 403) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  await prisma.audit.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
