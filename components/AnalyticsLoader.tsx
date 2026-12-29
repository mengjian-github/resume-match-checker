"use client";

// The site's analytics loaders, from lib/site-config.json (analyticsTags).
// Rendered once inside the page body; the effect appends each vendor's tag
// to document.head on a production build only. Nothing renders.
import { useEffect } from "react";
import siteConfig from "../lib/site-config.json";

type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

function addScript(src: string, attrs: Record<string, string> = {}): void {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [key, value] of Object.entries(attrs)) script.setAttribute(key, value);
  document.head.appendChild(script);
}

export function AnalyticsLoader(): null {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = (siteConfig as { analyticsTags?: AnalyticsTags }).analyticsTags;
    if (!tags) return;
    const w = window as unknown as Record<string, unknown>;

    // Google Analytics 4
    if (tags.ga4) {
      const dataLayer = ((w.dataLayer as unknown[]) ||= []);
      w.gtag = function gtag(...args: unknown[]) { dataLayer.push(args); };
      (w.gtag as (...a: unknown[]) => void)("js", new Date());
      (w.gtag as (...a: unknown[]) => void)("config", tags.ga4);
      addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    // Microsoft Clarity
    if (tags.clarity) {
      const cl = ((w.clarity as
        | ((...args: unknown[]) => void)
        | undefined) ?? ((...args: unknown[]) => {
        (cl.q as unknown[]).push(args);
      })) as ((...args: unknown[]) => void) & { q?: unknown[] };
      cl.q ||= [];
      w.clarity = cl;
      addScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    // Google Tag Manager
    if (tags.gtm) {
      const dataLayer = ((w.dataLayer as unknown[]) ||= []);
      dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    // Cloudflare Web Analytics beacon
    if (tags.cloudflare) {
      addScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible
    if (tags.plausible?.src && tags.plausible.domain) {
      try {
        const src = new URL(tags.plausible.src);
        if (src.protocol === "https:") {
          addScript(src.toString(), { "data-domain": tags.plausible.domain });
        }
      } catch {
        // An invalid configured URL contributes no tag.
      }
    }
  }, []);
  return null;
}
