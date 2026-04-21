import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/dal";
import { ResponsesDashboard } from "@/components/responses-dashboard";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
};

const PAGE_SIZE = 20;

export const dynamic = "force-dynamic";

export default async function ResponsesPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const sp = await searchParams;
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);

  const session = await getSession();
  if (!session) {
    redirect(`/login?returnTo=${encodeURIComponent(`/builder/${id}/responses`)}`);
  }

  const audit = await prisma.audit.findUnique({
    where: { id },
    include: {
      questionnaires: {
        orderBy: { version: "desc" },
        take: 1,
        include: {
          questions: { orderBy: { orderId: "asc" } },
          _count: { select: { responses: true } },
        },
      },
    },
  });

  if (!audit || audit.createdById !== session.userId) {
    notFound();
  }

  const questionnaire = audit.questionnaires[0];
  const total = questionnaire?._count.responses ?? 0;

  const responses = questionnaire
    ? await prisma.response.findMany({
        where: { questionnaireId: questionnaire.id },
        orderBy: { submittedAt: "desc" },
        take: PAGE_SIZE,
        skip: (page - 1) * PAGE_SIZE,
        select: {
          id: true,
          submittedAt: true,
          data: true,
          questionnaireSnapshot: true,
        },
      })
    : [];

  const lastInDate =
    questionnaire && responses.length > 0 && page === 1 ? responses[0]?.submittedAt : null;

  const questionCount = questionnaire
    ? questionnaire.questions.filter((q) => q.type !== "PAGE_BREAK").length
    : 0;

  return (
    <ResponsesDashboard
      auditId={audit.id}
      auditTitle={audit.title}
      auditStatus={(questionnaire?.status ?? "DRAFT") as "DRAFT" | "PUBLISHED"}
      questionCount={questionCount}
      totalResponses={total}
      lastIn={lastInDate ? lastInDate.toISOString() : null}
      page={page}
      pageSize={PAGE_SIZE}
      rows={responses.map((r) => ({
        id: r.id,
        submittedAt: r.submittedAt.toISOString(),
        data: r.data,
        snapshot: r.questionnaireSnapshot,
      }))}
    />
  );
}
