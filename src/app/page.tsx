import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24 bg-slate-50">
      <div className="z-10 w-full max-w-5xl items-center justify-between text-base flex flex-col gap-6 text-center">
        <h1 className="text-5xl font-extrabold tracking-tight text-gray-900">Open Clinical Audit</h1>
        <p className="text-xl text-slate-500 max-w-2xl">
          Design methodologically robust, analysis-ready audits without technical friction.
        </p>
        <div className="flex gap-4 mt-8">
          <Button asChild size="lg">
            <Link href="/builder">Launch Audit Builder</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/library">Explore Public Audits</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
