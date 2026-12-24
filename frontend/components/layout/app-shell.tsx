"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { WorkspaceSwitcher } from "@/components/layout/workspace-switcher";
import type { WorkspaceContext, WorkspaceType } from "@/types/workspace";

const navigation = [
  { href: "/dashboard", label: "Overview", icon: "\u25eb", orgOnly: false },
  { href: "/professionals", label: "Professionals", icon: "\u2659", orgOnly: false },
  { href: "/licenses", label: "Licenses", icon: "\u25a4", orgOnly: false },
  { href: "/certificates", label: "Certificates", icon: "\u25a7", orgOnly: false },
  { href: "/courses", label: "Courses", icon: "\u25b6", orgOnly: false },
  { href: "/team", label: "Team", icon: "\u2667", orgOnly: true },
  { href: "/feedback", label: "Feedback", icon: "\u270e", orgOnly: false },
  { href: "/about", label: "About Us", icon: "\u25c8", orgOnly: false },
];

type Props = {
  children: ReactNode;
  organizationName: string;
  userName: string;
  role: string;
  workspaceType?: WorkspaceType | null;
  workspaceRefreshKey?: number;
  isSuperAdmin?: boolean;
  onWorkspaceChanged?: (context: WorkspaceContext) => void;
  onSignOut: () => Promise<void>;
};

export function AppShell({
  children,
  organizationName,
  userName,
  role,
  workspaceType = null,
  workspaceRefreshKey = 0,
  isSuperAdmin = false,
  onWorkspaceChanged,
  onSignOut,
}: Props) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError(null);
    try { await onSignOut(); }
    catch (cause) {
      setSignOutError(cause instanceof Error ? cause.message : "Unable to sign out.");
      setSigningOut(false);
    }
  }

  const visibleNavigation = workspaceType === "PERSONAL"
    ? navigation.filter((item) => !item.orgOnly)
    : navigation;

  const links = visibleNavigation.map((item) => {
    const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
    return (
      <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} onClick={() => setMenuOpen(false)} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${active ? "bg-white/12 text-white" : "text-slate-300 hover:bg-white/8 hover:text-white"}`}>
        <span aria-hidden="true" className="w-5 text-center text-base">{item.icon}</span>{item.label}
      </Link>
    );
  });

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-slate-900 lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col bg-[#10264a] text-white lg:fixed lg:inset-y-0 lg:flex">
        <div className="border-b border-white/10 px-6 py-6">
          <Link href="/dashboard" className="text-sm font-bold tracking-[0.24em]">CREDENZA</Link>
          <WorkspaceSwitcher fallbackName={organizationName} refreshKey={workspaceRefreshKey} onWorkspaceChanged={onWorkspaceChanged} />
        </div>
        <nav aria-label="Main navigation" className="space-y-1 px-4 py-5">{links}</nav>
        <div className="mt-auto border-t border-white/10 p-4">
          <div className="truncate px-2 pb-3 text-sm font-medium" title={userName}>{userName}</div>
          <div className="px-2 pb-3 text-xs text-blue-200">{role}</div>
          {isSuperAdmin && (
            <Link href="/super-admin/dashboard" className="mb-2 block w-full rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-blue-100 hover:bg-white/15">
              Platform Control Center
            </Link>
          )}
          {signOutError && <p role="alert" className="mb-2 text-xs text-red-200">{signOutError}</p>}
          <button type="button" disabled={signingOut} onClick={() => void handleSignOut()} className="w-full rounded-xl px-3 py-2 text-left text-sm text-slate-300 hover:bg-white/8 hover:text-white disabled:opacity-50">{signingOut ? "Signing out..." : "Sign out"}</button>
        </div>
      </aside>

      <div className="min-w-0 flex-1 lg:ml-64">
        <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:hidden">
          <Link href="/dashboard" className="text-xs font-bold tracking-[0.22em] text-[#173b70]">CREDENZA</Link>
          <button type="button" aria-expanded={menuOpen} aria-controls="mobile-app-navigation" onClick={() => setMenuOpen((open) => !open)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">{menuOpen ? "Close" : "Menu"}</button>
        </header>
        {menuOpen && <div id="mobile-app-navigation" className="fixed inset-x-0 top-16 z-30 border-b border-white/10 bg-[#10264a] px-4 py-4 text-white shadow-xl lg:hidden"><div className="mb-3 px-1"><WorkspaceSwitcher fallbackName={organizationName} refreshKey={workspaceRefreshKey} onWorkspaceChanged={onWorkspaceChanged} /></div><nav aria-label="Mobile navigation" className="space-y-1">{links}</nav><div className="mt-3 border-t border-white/10 pt-3"><p className="truncate px-3 text-sm">{userName} · {role}</p>{signOutError && <p role="alert" className="px-3 pt-2 text-xs text-red-200">{signOutError}</p>}<button type="button" disabled={signingOut} onClick={() => void handleSignOut()} className="mt-2 w-full rounded-xl px-3 py-2 text-left text-sm text-slate-300 hover:bg-white/8 disabled:opacity-50">{signingOut ? "Signing out..." : "Sign out"}</button></div></div>}
        <div className="min-h-screen px-4 py-6 sm:px-6 sm:py-8 lg:px-9">{children}</div>
      </div>
    </div>
  );
}
