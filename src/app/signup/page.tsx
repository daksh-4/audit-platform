import { redirect } from "next/navigation";
import Link from "next/link";
import { SignupForm } from "@/components/signup-form";
import { getSession } from "@/lib/dal";

export default async function SignupPage() {
  const session = await getSession();
  if (session) redirect("/builder");

  return (
    <div className="min-h-screen flex flex-col">
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between px-6 py-4">
        <Link href="/" className="font-semibold text-foreground">
          Open Clinical Audit
        </Link>
      </header>
      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <SignupForm />
      </main>
    </div>
  );
}
