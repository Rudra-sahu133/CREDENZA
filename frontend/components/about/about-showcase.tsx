import Link from "next/link";
import type { ReactNode } from "react";

type AboutShowcaseProps = {
  isAuthenticated: boolean;
};

function CredenzaLogoMark({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const boxClass =
    size === "lg"
      ? "h-14 w-14 rounded-2xl text-2xl"
      : size === "sm"
        ? "h-8 w-8 rounded-lg text-sm"
        : "h-10 w-10 rounded-xl text-lg";

  return (
    <span
      aria-hidden="true"
      className={`grid place-items-center bg-gradient-to-br from-sky-400 via-blue-500 to-blue-700 font-bold text-white shadow-[0_0_28px_-4px_rgba(56,189,248,0.65)] ring-1 ring-white/25 ${boxClass}`}
    >
      C
    </span>
  );
}

function SectionEyebrow({ children }: { children: string }) {
  return (
    <p className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-sky-300">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sky-400" />
      {children}
    </p>
  );
}

function IconBox({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-400/25 bg-gradient-to-br from-sky-500/20 to-blue-600/10 text-sky-300 transition duration-300 group-hover:border-sky-300/50 group-hover:text-sky-200 group-hover:shadow-[0_0_24px_-6px_rgba(56,189,248,0.55)]">
      {children}
    </div>
  );
}

const problemCards = [
  {
    title: "Fragmented Professional Records",
    description:
      "Critical credential histories, role details, and supporting documents often live across isolated spreadsheets and folders.",
    icon: (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-5 w-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h6v6h-6v-6Zm10.5 0h6v6h-6v-6Zm-10.5 7.5h6v3h-6v-3Zm10.5-1.5h6v4.5h-6v-4.5Z" />
      </svg>
    ),
  },
  {
    title: "Complex Compliance Tracking",
    description:
      "Monitoring license expiration dates, renewal cycles, and certificate validity across individuals demands constant manual oversight.",
    icon: (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-5 w-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4 2.25m5.25-2.25a9.25 9.25 0 1 1-18.5 0 9.25 9.25 0 0 1 18.5 0Z" />
      </svg>
    ),
  },
  {
    title: "Disconnected Team Workflows",
    description:
      "Coordinating compliance responsibilities across administrators, operations leads, and staff breaks down without shared structure.",
    icon: (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-5 w-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 14.25a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm9 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.75 19.5a4.5 4.5 0 0 1 7.5-3.35m1.5 0a4.5 4.5 0 0 1 7.5 3.35" />
      </svg>
    ),
  },
];

const solutionCapabilities = [
  {
    title: "Professional Management",
    description: "Maintain structured profiles, status tracking, and organized credential ownership in one directory.",
    icon: (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-5 w-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 7.5a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.5 19.5a7.5 7.5 0 0 1 15 0" />
      </svg>
    ),
  },
  {
    title: "License Tracking",
    description: "Record issuing authorities, jurisdictions, expiration timelines, and renewal updates clearly.",
    icon: (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-5 w-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m5.25 2.25c0 5.05-3.45 8.6-8.25 9.75-4.8-1.15-8.25-4.7-8.25-9.75V6.3L12 3.75l8.25 2.55v5.7Z" />
      </svg>
    ),
  },
  {
    title: "Certificate Management",
    description: "Organize issued certificates, credential numbers, and validity dates alongside professional records.",
    icon: (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-5 w-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 4.5h13.5v11.25H5.25V4.5Zm4.5 11.25v4.5L12 18.75l2.25 1.5v-4.5" />
      </svg>
    ),
  },
  {
    title: "Course Management",
    description: "Structure training courses, assign completion requirements, and track earned credits.",
    icon: (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-5 w-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.75 3.75 10.5 12 14.25l8.25-3.75L12 6.75Zm-5.25 5.4v4.35c0 1.24 2.35 2.25 5.25 2.25s5.25-1.01 5.25-2.25v-4.35" />
      </svg>
    ),
  },
  {
    title: "Team Collaboration",
    description: "Coordinate organization members with role-based access, invitations, and membership controls.",
    icon: (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-5 w-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M18 18.75a3.75 3.75 0 0 0-6-3m-6 3a3.75 3.75 0 0 1 6-3m0 0a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5Zm6-1.75a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm-12 0a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" />
      </svg>
    ),
  },
  {
    title: "Notifications",
    description: "Keep workspace members informed of upcoming renewals, invitations, and compliance activity.",
    icon: (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-5 w-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M14.85 17.25a2.85 2.85 0 0 1-5.7 0m8.6-2.25H6.25l1.3-1.95V9.75a4.45 4.45 0 1 1 8.9 0v3.3l1.3 1.95Z" />
      </svg>
    ),
  },
];

export function AboutShowcase({ isAuthenticated }: AboutShowcaseProps) {
  const ctaHref = isAuthenticated ? "/dashboard" : "/login";
  const ctaLabel = isAuthenticated ? "Open Workspace" : "Sign in to CREDENZA";

  return (
    <div className="relative overflow-hidden rounded-3xl bg-[#060e1f] text-slate-100 shadow-[0_32px_90px_-36px_rgba(6,14,31,0.85)] ring-1 ring-white/10">
      {/* Subtle architectural background grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(96, 165, 250, 0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(96, 165, 250, 0.18) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
        }}
      />

      {/* Section 1: Hero */}
      <section className="relative px-6 pb-20 pt-14 sm:px-10 lg:px-16 lg:pb-24 lg:pt-20">
        <div
          aria-hidden="true"
          className="animate-credenza-glow pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-blue-600/25 blur-[110px]"
        />
        <div
          aria-hidden="true"
          className="animate-credenza-glow pointer-events-none absolute right-0 top-12 h-96 w-96 rounded-full bg-sky-500/20 blur-[120px]"
        />

        <div className="relative mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
          <div>
            <div className="mb-6 flex items-center gap-3.5">
              <CredenzaLogoMark size="md" />
              <div>
                <span className="block text-sm font-bold tracking-[0.26em] text-white">CREDENZA</span>
                <span className="block text-xs text-sky-300/85">Professional Compliance Platform</span>
              </div>
            </div>

            <SectionEyebrow>About CREDENZA</SectionEyebrow>

            <h1 className="mt-5 text-3xl font-semibold leading-[1.12] tracking-tight text-white sm:text-5xl lg:text-[3.35rem]">
              Simplifying Compliance.{" "}
              <span className="bg-gradient-to-r from-sky-300 via-blue-400 to-cyan-300 bg-clip-text text-transparent">
                Empowering Professionals.
              </span>
            </h1>

            <p className="mt-6 max-w-2xl text-base leading-7 text-slate-300 sm:text-lg sm:leading-8">
              CREDENZA is building a centralized platform to simplify professional management and compliance operations. We bring essential records, credentials, and organizational workflows together in one structured workspace.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href={ctaHref}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-sky-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_32px_-8px_rgba(56,189,248,0.65)] transition hover:from-blue-400 hover:to-sky-400"
              >
                {ctaLabel}
                <span aria-hidden="true">&rarr;</span>
              </Link>
              <a
                href="#our-solution"
                className="inline-flex items-center rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3 text-sm font-medium text-slate-200 backdrop-blur transition hover:border-sky-400/40 hover:bg-white/[0.08]"
              >
                Explore Capabilities
              </a>
            </div>
          </div>

          {/* Premium Hero Visual Composition */}
          <div className="animate-credenza-float relative">
            <div className="rounded-2xl border border-white/15 bg-gradient-to-br from-white/[0.08] to-white/[0.02] p-5 shadow-[0_24px_70px_-24px_rgba(37,99,235,0.45)] backdrop-blur-xl sm:p-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-2.5">
                  <CredenzaLogoMark size="sm" />
                  <div>
                    <p className="text-xs font-semibold tracking-[0.18em] text-white">CREDENZA WORKSPACE</p>
                    <p className="text-[11px] text-slate-400">Structured Compliance Environment</p>
                  </div>
                </div>
                <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  Unified View
                </span>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-[#0b1730]/85 p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">Workspace Scope</p>
                  <p className="mt-1.5 text-sm font-medium text-white">Personal &amp; Organization</p>
                  <p className="mt-1 text-xs text-slate-400">Isolated records with seamless context switching.</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0b1730]/85 p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">Credential Lifecycle</p>
                  <p className="mt-1.5 text-sm font-medium text-white">Licenses &amp; Certificates</p>
                  <p className="mt-1 text-xs text-slate-400">Clear expiration &amp; renewal visibility.</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0b1730]/85 p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">Development</p>
                  <p className="mt-1.5 text-sm font-medium text-white">Courses &amp; Assignments</p>
                  <p className="mt-1 text-xs text-slate-400">Structured training &amp; credit tracking.</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0b1730]/85 p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">Governance</p>
                  <p className="mt-1.5 text-sm font-medium text-white">Role-Based Access</p>
                  <p className="mt-1 text-xs text-slate-400">Admin, Operations &amp; Staff permissions.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: The Problem */}
      <section className="relative border-t border-white/10 bg-[#081329]/80 px-6 py-16 sm:px-10 lg:px-16 lg:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-3xl">
            <SectionEyebrow>The Problem</SectionEyebrow>
            <h2 className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-4xl">
              The Challenge We&apos;re Solving
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-300">
              Managing professional information across disconnected spreadsheets, documents, and systems can become increasingly complex. Tracking licenses, maintaining certifications, monitoring renewals, and coordinating responsibilities often requires unnecessary manual effort.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {problemCards.map((card) => (
              <article
                key={card.title}
                className="group rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-md transition duration-300 hover:-translate-y-0.5 hover:border-sky-400/35 hover:bg-white/[0.05]"
              >
                <IconBox>{card.icon}</IconBox>
                <h3 className="mt-5 text-lg font-semibold text-white">{card.title}</h3>
                <p className="mt-2.5 text-sm leading-6 text-slate-300">{card.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: Our Solution */}
      <section id="our-solution" className="relative border-t border-white/10 px-6 py-16 sm:px-10 lg:px-16 lg:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-3xl">
            <SectionEyebrow>Our Solution</SectionEyebrow>
            <h2 className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-4xl">
              One Platform. Better Organization.
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-300">
              CREDENZA aims to bring professional records and compliance activities into one organized digital environment, helping individuals and organizations manage important information more efficiently.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {solutionCapabilities.map((item) => (
              <article
                key={item.title}
                className="group rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.02] p-6 backdrop-blur-md transition duration-300 hover:-translate-y-0.5 hover:border-sky-400/40 hover:shadow-[0_20px_45px_-28px_rgba(56,189,248,0.5)]"
              >
                <IconBox>{item.icon}</IconBox>
                <h3 className="mt-5 text-lg font-semibold text-white">{item.title}</h3>
                <p className="mt-2.5 text-sm leading-6 text-slate-300">{item.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Sections 4 & 5: Our Mission & Our Vision */}
      <section className="relative border-t border-white/10 bg-gradient-to-b from-[#081329] to-[#0a1936] px-6 py-16 sm:px-10 lg:px-16 lg:py-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-500/15 blur-[100px]"
        />
        <div className="relative mx-auto grid max-w-6xl gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-sky-400/20 bg-gradient-to-br from-blue-600/15 via-white/[0.04] to-transparent p-8 backdrop-blur-md sm:p-10">
            <SectionEyebrow>Purpose</SectionEyebrow>
            <h2 className="mt-5 text-2xl font-semibold tracking-tight text-white sm:text-3xl">Our Mission</h2>
            <p className="mt-4 text-lg leading-8 text-slate-200">
              To simplify professional compliance management by making essential information more organized, accessible, and easier to manage.
            </p>
          </div>

          <div className="rounded-3xl border border-white/15 bg-gradient-to-br from-white/[0.06] via-white/[0.02] to-transparent p-8 backdrop-blur-md sm:p-10">
            <SectionEyebrow>Direction</SectionEyebrow>
            <h2 className="mt-5 text-2xl font-semibold tracking-tight text-white sm:text-3xl">Our Vision</h2>
            <p className="mt-4 text-lg leading-8 text-slate-200">
              To build a connected ecosystem where professionals and organizations can manage credentials, compliance responsibilities, and professional development through a unified platform.
            </p>
          </div>
        </div>
      </section>

      {/* Section 6: Market Opportunity */}
      <section className="relative border-t border-white/10 px-6 py-16 sm:px-10 lg:px-16 lg:py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <SectionEyebrow>Market Opportunity</SectionEyebrow>
            <h2 className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-4xl">
              An Opportunity to Simplify Professional Management
            </h2>
            <p className="mt-5 text-base leading-7 text-slate-300">
              As organizations become increasingly dependent on skilled and qualified professionals, the need for structured credential management and compliance workflows continues to grow.
            </p>
            <p className="mt-4 text-base leading-7 text-slate-300">
              CREDENZA aims to address this opportunity through a flexible platform designed to support different organizational needs and evolving workflows.
            </p>
          </div>

          {/* Abstract Connected Infrastructure Visual */}
          <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-md sm:p-8">
            <div className="relative flex flex-col items-center justify-center">
              <svg
                aria-hidden="true"
                viewBox="0 0 360 220"
                className="h-auto w-full max-w-sm"
                fill="none"
              >
                <defs>
                  <radialGradient id="hubGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <circle cx="180" cy="110" r="95" fill="url(#hubGlow)" />
                <circle cx="180" cy="110" r="76" stroke="rgba(148,163,184,0.2)" strokeDasharray="4 6" />
                <circle cx="180" cy="110" r="46" stroke="rgba(56,189,248,0.35)" />

                {/* Connecting lines */}
                <line x1="180" y1="110" x2="66" y2="48" stroke="rgba(96,165,250,0.5)" strokeWidth="1.5" />
                <line x1="180" y1="110" x2="294" y2="48" stroke="rgba(96,165,250,0.5)" strokeWidth="1.5" />
                <line x1="180" y1="110" x2="66" y2="172" stroke="rgba(96,165,250,0.5)" strokeWidth="1.5" />
                <line x1="180" y1="110" x2="294" y2="172" stroke="rgba(96,165,250,0.5)" strokeWidth="1.5" />

                {/* Outer Nodes */}
                {[
                  { cx: 66, cy: 48, label: "Credentials" },
                  { cx: 294, cy: 48, label: "Teams" },
                  { cx: 66, cy: 172, label: "Training" },
                  { cx: 294, cy: 172, label: "Workflows" },
                ].map((node) => (
                  <g key={node.label}>
                    <circle cx={node.cx} cy={node.cy} r="22" fill="#0d1b38" stroke="rgba(56,189,248,0.45)" strokeWidth="1.5" />
                    <circle cx={node.cx} cy={node.cy} r="5" fill="#38bdf8" />
                    <text
                      x={node.cx}
                      y={node.cy + 36}
                      textAnchor="middle"
                      fill="#cbd5e1"
                      fontSize="11"
                      fontWeight="500"
                    >
                      {node.label}
                    </text>
                  </g>
                ))}

                {/* Central Hub */}
                <circle cx="180" cy="110" r="28" fill="#1d4ed8" stroke="#7dd3fc" strokeWidth="2" />
                <text x="180" y="115" textAnchor="middle" fill="#ffffff" fontSize="14" fontWeight="700">
                  C
                </text>
              </svg>
              <p className="mt-2 text-center text-xs tracking-wide text-slate-400">
                Connected organizations and structured digital infrastructure
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 7: Built for Growth */}
      <section className="relative border-t border-white/10 bg-[#081329]/80 px-6 py-16 sm:px-10 lg:px-16 lg:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-3xl">
            <SectionEyebrow>Built for Growth</SectionEyebrow>
            <h2 className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-4xl">
              Designed to Evolve With Organizations
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-300">
              CREDENZA is being developed with personal and organization workspaces, structured team access, and a modular architecture. Our goal is to make the platform adaptable as organizational requirements evolve.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">Workspace Model</p>
              <h3 className="mt-3 text-lg font-semibold text-white">Personal &amp; Organization</h3>
              <p className="mt-2 text-sm leading-6 text-slate-300">
                Separate personal credential management and multi-organization operations with clear tenant isolation.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">Structured Access</p>
              <h3 className="mt-3 text-lg font-semibold text-white">Role-Based Governance</h3>
              <p className="mt-2 text-sm leading-6 text-slate-300">
                Dedicated Org Admin, Operations, and Staff permissions align daily responsibilities with oversight.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">Modular Foundation</p>
              <h3 className="mt-3 text-lg font-semibold text-white">Adaptable Architecture</h3>
              <p className="mt-2 text-sm leading-6 text-slate-300">
                Professionals, licenses, certificates, and courses operate cleanly together as workflows expand.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 8: Closing CTA */}
      <section className="relative border-t border-white/10 bg-gradient-to-b from-[#091630] to-[#060d1d] px-6 py-16 text-center sm:px-10 lg:px-16 lg:py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-blue-600/15 to-transparent"
        />
        <div className="relative mx-auto max-w-3xl">
          <div className="mx-auto mb-6 flex w-fit items-center justify-center rounded-2xl border border-white/15 bg-white/[0.04] p-3 backdrop-blur">
            <CredenzaLogoMark size="lg" />
          </div>
          <h2 className="text-2xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">
            The Future of Professional Compliance Starts With Better Organization.
          </h2>
          <p className="mt-5 text-base font-medium tracking-wide text-sky-300 sm:text-lg">
            CREDENZA — Simplifying Compliance. Empowering Professionals.
          </p>
          <div className="mt-8 flex justify-center">
            <Link
              href={ctaHref}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-sky-500 px-7 py-3.5 text-sm font-semibold text-white shadow-[0_14px_34px_-8px_rgba(56,189,248,0.65)] transition hover:from-blue-400 hover:to-sky-400"
            >
              {ctaLabel}
              <span aria-hidden="true">&rarr;</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
