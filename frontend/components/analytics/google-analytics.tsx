"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function ensureGtag() {
  if (typeof window === "undefined") return null;
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== "function") {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
  }
  return window.gtag;
}

let signUpEventTracked = false;
let loginEventTracked = false;

export function GoogleAnalytics({ measurementId }: { measurementId: string }) {
  const pathname = usePathname();
  const lastTrackedPath = useRef<string | null>(null);
  const hasTrackedSignUp = useRef(false);
  const hasTrackedLogin = useRef(false);

  useEffect(() => {
    if (!measurementId || !pathname) return;
    if (lastTrackedPath.current === pathname) return;

    const gtag = ensureGtag();
    if (!gtag) return;

    lastTrackedPath.current = pathname;
    gtag("event", "page_view", {
      page_path: pathname,
      page_location: `${window.location.origin}${pathname}`,
    });
  }, [measurementId, pathname]);

  useEffect(() => {
    if (!measurementId) return;

    function handleSignUp() {
      if (hasTrackedSignUp.current || signUpEventTracked) return;
      const gtag = ensureGtag();
      if (!gtag) return;

      hasTrackedSignUp.current = true;
      signUpEventTracked = true;
      gtag("event", "sign_up", {
        method: "google",
      });
    }

    function handleLogin() {
      if (hasTrackedLogin.current || loginEventTracked) return;
      const gtag = ensureGtag();
      if (!gtag) return;

      hasTrackedLogin.current = true;
      loginEventTracked = true;
      gtag("event", "login", {
        method: "google",
      });
    }

    function handleAnalyticsEvent(event: Event) {
      const detail = (event as CustomEvent<{ name?: string; params?: Record<string, string | boolean | number> }>).detail;
      if (!detail?.name) return;
      const gtag = ensureGtag();
      if (!gtag) return;

      gtag("event", detail.name, detail.params ?? {});
    }

    window.addEventListener("credenza:sign_up", handleSignUp);
    window.addEventListener("credenza:login", handleLogin);
    window.addEventListener("credenza:analytics", handleAnalyticsEvent);
    return () => {
      window.removeEventListener("credenza:sign_up", handleSignUp);
      window.removeEventListener("credenza:login", handleLogin);
      window.removeEventListener("credenza:analytics", handleAnalyticsEvent);
    };
  }, [measurementId]);

  if (!measurementId) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`}
        strategy="afterInteractive"
      />
      <Script id="google-analytics-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          window.gtag = window.gtag || function gtag(){window.dataLayer.push(arguments);};
          window.gtag('js', new Date());
          window.gtag('config', ${JSON.stringify(measurementId)}, { send_page_view: false });
        `}
      </Script>
    </>
  );
}
