import type { Metadata } from "next";
import { GoogleAnalytics } from "@/components/analytics/google-analytics";
import "./globals.css";

const rawMeasurementId = (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "").trim();
const gaMeasurementId = /^G-[A-Z0-9]+$/i.test(rawMeasurementId) ? rawMeasurementId : "";

export const metadata: Metadata = {
  title: "CREDENZA",
  description: "Professional credentials and compliance management.",
  referrer: "no-referrer",
  verification: {
    google: "ZCuYL_vrV5ub-974iWIwFgKnWKzIH710yWcSWgQhaqY",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {gaMeasurementId ? <GoogleAnalytics measurementId={gaMeasurementId} /> : null}
        {children}
      </body>
    </html>
  );
}
