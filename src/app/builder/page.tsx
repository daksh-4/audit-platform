import { AuditBuilder } from "@/components/audit-builder";

export default function BuilderPage() {
  return (
    <main className="min-h-screen bg-gray-50/50 p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <header>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">Audit Builder</h1>
          <p className="text-muted-foreground mt-2">Design your clinical audit, questionnaire, and analytical constraints.</p>
        </header>

        <AuditBuilder />
      </div>
    </main>
  );
}
