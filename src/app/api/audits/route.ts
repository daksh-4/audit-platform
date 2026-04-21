import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/dal";
import { upsertAuditSchema } from "@/lib/definitions";
import { uiQuestionToDb } from "@/lib/serialization";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const audits = await prisma.audit.findMany({
    where: { createdById: session.userId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      clinicalDomain: true,
      targetPopulation: true,
      updatedAt: true,
      createdAt: true,
      questionnaires: {
        orderBy: { version: "desc" },
        take: 1,
        select: { id: true, status: true, version: true, updatedAt: true },
      },
    },
  });

  const rows = audits.map((a) => ({
    id: a.id,
    title: a.title,
    clinicalDomain: a.clinicalDomain,
    targetPopulation: a.targetPopulation,
    updatedAt: a.updatedAt.toISOString(),
    createdAt: a.createdAt.toISOString(),
    status: a.questionnaires[0]?.status ?? "DRAFT",
  }));

  return NextResponse.json({ audits: rows });
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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

  const created = await prisma.audit.create({
    data: {
      title,
      clinicalDomain,
      targetPopulation: targetPopulation ?? null,
      createdById: session.userId,
      questionnaires: {
        create: {
          version: 1,
          status: "DRAFT",
          questions: {
            create: questions.map((q, i) => uiQuestionToDb(q, i)),
          },
        },
      },
    },
    select: { id: true },
  });

  return NextResponse.json({ id: created.id }, { status: 201 });
}
