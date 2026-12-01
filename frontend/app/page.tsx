import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center p-8">
      <div className="text-center">
        <h1 className="text-3xl font-semibold tracking-tight">CREDENZA</h1>
        <p className="mt-3 text-slate-600">Project foundation is ready.</p>
        <Link href="/login" className="mt-6 inline-flex rounded-lg bg-slate-900 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-700">
          Sign in
        </Link>
      </div>
    </main>
  );
}
