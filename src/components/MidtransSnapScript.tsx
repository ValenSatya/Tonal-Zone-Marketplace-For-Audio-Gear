"use client";

import Script from "next/script";
import type { MidtransSnapCallbacks } from "@/types/midtrans";

const IS_PRODUCTION = process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION === "true";
const CLIENT_KEY = process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || "";
const SNAP_JS_URL = IS_PRODUCTION
  ? "https://app.midtrans.com/snap/snap.js"
  : "https://app.sandbox.midtrans.com/snap/snap.js";

export default function MidtransSnapScript() {
  if (!CLIENT_KEY) return null;

  return (
    <Script
      id="midtrans-snap-script"
      src={SNAP_JS_URL}
      data-client-key={CLIENT_KEY}
      strategy="afterInteractive"
    />
  );
}

/**
 * Waits briefly for snap.js hydration, then invokes window.snap.pay or falls back to redirectUrl.
 */
export async function openMidtransSnap(options: {
  snapToken?: string | null;
  redirectUrl?: string | null;
  callbacks?: MidtransSnapCallbacks;
}): Promise<"opened_popup" | "redirected" | "demo_fallback" | "unavailable"> {
  const { snapToken, redirectUrl, callbacks } = options;

  if (!snapToken) {
    return "unavailable";
  }

  if (snapToken.startsWith("snap-demo-")) {
    return "demo_fallback";
  }

  if (typeof window !== "undefined") {
    for (let i = 0; i < 25; i++) {
      if (window.snap && typeof window.snap.pay === "function") {
        window.snap.pay(snapToken, {
          language: "id",
          ...callbacks,
        });
        return "opened_popup";
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    if (redirectUrl && redirectUrl.startsWith("http") && !redirectUrl.includes("snap-demo-")) {
      window.location.href = redirectUrl;
      return "redirected";
    }
  }

  return "unavailable";
}
