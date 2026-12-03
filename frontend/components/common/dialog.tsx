"use client";

import { useEffect, type ReactNode } from "react";

type Props = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  size?: "medium" | "large";
};

export function Dialog({ title, onClose, children, size = "medium" }: Props) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-end overflow-y-auto bg-slate-950/50 p-0 sm:place-items-center sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="app-dialog-title" className={`max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-7 ${size === "large" ? "sm:max-w-2xl" : "sm:max-w-lg"}`}>
        <header className="mb-5 flex items-start justify-between gap-4">
          <h2 id="app-dialog-title" className="text-xl font-semibold tracking-tight">{title}</h2>
          <button type="button" aria-label="Close dialog" onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-xl text-slate-500 hover:bg-slate-100">×</button>
        </header>
        {children}
      </section>
    </div>
  );
}
