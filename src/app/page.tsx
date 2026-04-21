import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/dal";
import { logoutAction } from "@/app/actions/auth";

export default async function Home() {
  const session = await getSession();

  return (
    <main className="min-h-screen bg-[var(--bg)] flex flex-col">
      <header className="w-full">
        <div className="max-w-5xl mx-auto flex items-center justify-between px-6 py-5">
          <span className="font-semibold text-[var(--text)]">Open Clinical Audit</span>
          <nav className="flex items-center gap-6 text-sm">
            {session ? (
              <>
                <Link href="/builder" className="text-[var(--text-muted)] hover:text-[var(--text)]">
                  Builder
                </Link>
                <form action={logoutAction}>
                  <button type="submit" className="text-[var(--text-muted)] hover:text-[var(--text)]">
                    Log out
                  </button>
                </form>
              </>
            ) : (
              <Link href="/login" className="text-[var(--text-muted)] hover:text-[var(--text)]">
                Log in
              </Link>
            )}
          </nav>
        </div>
      </header>

      <section className="flex-1 flex items-center">
        <div className="max-w-5xl mx-auto w-full px-6 py-16 md:py-24">
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight text-[var(--text)] max-w-3xl leading-[1.1]">
            The audit tool clinicians actually use.
          </h1>
          <p className="mt-6 text-lg text-[var(--text-muted)] max-w-xl leading-relaxed">
            Build a validated questionnaire in 20 minutes, send it to patients, export
            SPSS-ready data. No IT department required.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Button
              render={<Link href={session ? "/builder" : "/signup"} />}
              size="lg"
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {session ? "Open the builder" : "Start an audit"}
            </Button>
            {!session && (
              <Button render={<Link href="/login" />} size="lg" variant="ghost">
                Log in
              </Button>
            )}
          </div>
        </div>
      </section>

      <footer className="w-full border-t border-[var(--border)]">
        <div className="max-w-5xl mx-auto px-6 py-5 text-xs text-[var(--text-subtle)]">
          Built for clinicians running quality improvement audits.
        </div>
      </footer>
    </main>
  );
}
