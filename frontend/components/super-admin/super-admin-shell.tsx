"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";

const navItems = [
  { href: "/super-admin/dashboard", label: "Overview" },
  { href: "/super-admin/analytics", label: "Reports" },
  { href: "/super-admin/organizations", label: "Organizations" },
  { href: "/super-admin/users", label: "Users" },
  { href: "/super-admin/feedback", label: "Feedback" },
  { href: "/super-admin/activity", label: "Activity" },
];

type Props = {
  children: ReactNode;
};

export function SuperAdminShell({ children }: Props) {
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (auth.status === "unauthenticated") {
      router.replace("/login");
    }
  }, [auth.status, router]);

  if (auth.status === "loading") {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f4f7fb] text-sm text-slate-600" role="status">
        Verifying platform administrator access…
      </main>
    );
  }

  if (auth.status === "error") {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f4f7fb] p-6">
        <section className="w-full max-w-md rounded-2xl bg-white p-7 shadow-sm">
          <h1 className="text-lg font-semibold text-slate-900">Sign-in check failed</h1>
          <p role="alert" className="mt-2 text-sm text-slate-600">{auth.error}</p>
          <button type="button" onClick={() => void auth.refresh()} className="mt-5 rounded-xl bg-[#173b70] px-4 py-2.5 text-sm font-semibold text-white">
            Try again
          </button>
        </section>
      </main>
    );
  }

  if (auth.status === "authenticated" && !auth.user?.isSuperAdmin) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f4f7fb] p-6">
        <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-red-700">Access denied</p>
          <h1 className="mt-2 text-2xl font-semibold text-slate-950">Super Admin access required</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            This account is not provisioned for the CREDENZA Platform Control Center.
          </p>
          <Link href="/dashboard" className="mt-6 inline-flex rounded-xl bg-[#173b70] px-4 py-2.5 text-sm font-semibold text-white">
            Return to workspace
          </Link>
        </section>
      </main>
    );
  }

  const links = navItems.map((item) => {
    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        onClick={() => setMenuOpen(false)}
        className={`flex items-center rounded-xl px-3 py-2.5 text-sm font-medium transition ${
          active ? "bg-white/15 text-white" : "text-slate-300 hover:bg-white/8 hover:text-white"
        }`}
      >
        {item.label}
      </Link>
    );
  });

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-slate-900 lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col bg-[#10264a] text-white lg:fixed lg:inset-y-0 lg:flex">
        <div className="border-b border-white/10 px-6 py-6">
          <Link href="/super-admin/dashboard" className="text-sm font-bold tracking-[0.24em]">CREDENZA</Link>
          <p className="mt-2 text-xs text-blue-200">Platform Control Center</p>
          <span className="mt-2 inline-flex rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-100">
            Read-Only · SUPER_ADMIN
          </span>
        </div>
        <nav aria-label="Super admin navigation" className="space-y-1 px-4 py-5">{links}</nav>
        <div className="mt-auto border-t border-white/10 p-4">
          <div className="truncate px-2 pb-1 text-sm font-medium">{auth.user?.name}</div>
          <div className="truncate px-2 pb-3 text-xs text-blue-200">{auth.user?.email}</div>
          <Link href="/dashboard" className="mb-2 block w-full rounded-xl bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/15">
            Back to Workspace
          </Link>
          <button
            type="button"
            onClick={() => void auth.signOut().then(() => router.replace("/login"))}
            className="w-full rounded-xl px-3 py-2 text-left text-xs text-slate-300 hover:bg-white/8 hover:text-white"
          >
            Sign out
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1 lg:ml-64">
        <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:hidden">
          <Link href="/super-admin/dashboard" className="text-xs font-bold tracking-[0.22em] text-[#173b70]">CREDENZA ADMIN</Link>
          <button type="button" onClick={() => setMenuOpen((o) => !o)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">
            {menuOpen ? "Close" : "Menu"}
          </button>
        </header>
        {menuOpen && (
          <div className="border-b border-white/10 bg-[#10264a] px-4 py-4 text-white lg:hidden">
            <nav aria-label="Mobile super admin navigation" className="space-y-1">{links}</nav>
            <div className="mt-3 border-t border-white/10 pt-3">
              <Link href="/dashboard" className="block rounded-xl px-3 py-2 text-xs text-blue-200">Back to Workspace</Link>
            </div>
          </div>
        )}
        <div className="min-h-screen px-4 py-6 sm:px-6 sm:py-8 lg:px-9">{children}</div>
      </div>
    </div>
  );
}
