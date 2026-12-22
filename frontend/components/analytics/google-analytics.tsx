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

export function GoogleAnalytics({ measurementId }: { measurementId: string }) {
  const pathname = usePathname();
  const lastTrackedPath = useRef<string | null>(null);
  const hasTrackedSignUp = useRef(false);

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

    window.addEventListener("credenza:sign_up", handleSignUp);
    return () => {
      window.removeEventListener("credenza:sign_up", handleSignUp);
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
