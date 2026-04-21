import { prisma } from "@/lib/db";
import { dbQuestionToUi } from "@/lib/serialization";
import { RespondClient } from "@/components/respond-client";
import { FileText } from "lucide-react";

type PageProps = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps) {
  const { id } = await params;
  const audit = await prisma.audit.findUnique({
    where: { id },
    select: { title: true },
  });
  return {
    title: audit?.title ? `${audit.title} — Respond` : "Clinical audit",
    description: "Please answer the following questions.",
  };
}

function ClosedState({ title }: { title: string }) {
  return (
    <main className="min-h-screen bg-[var(--bg)] flex items-center justify-center p-6">
      <div className="max-w-md text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center">
          <FileText className="w-6 h-6 text-slate-400" />
        </div>
        <h1 className="text-2xl font-semibold text-[var(--text)]">{title}</h1>
        <p className="text-[var(--text-muted)]">
          This audit isn&apos;t currently accepting responses.
        </p>
      </div>
    </main>
  );
}

export default async function RespondPage({ params }: PageProps) {
  const { id } = await params;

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

  if (!audit) {
    return <ClosedState title="Audit not found" />;
  }

  const questionnaire = audit.questionnaires[0];
  if (!questionnaire || questionnaire.status !== "PUBLISHED") {
    return <ClosedState title={audit.title} />;
  }

  const uiQuestions = questionnaire.questions
    .map(dbQuestionToUi)
    .filter((q) => q.type !== "PAGE_BREAK");

  if (uiQuestions.length === 0) {
    return <ClosedState title={audit.title} />;
  }

  return (
    <RespondClient
      auditId={audit.id}
      auditTitle={audit.title}
      clinicalDomain={audit.clinicalDomain}
      questions={uiQuestions}
    />
  );
}
