"use client";

// The owner's analytics tags (lib/site-config.json analyticsTags) load on the
// production build only, once per page, appended to <head> by this effect.
// The component renders nothing; the tags live in the browser, not the markup.
import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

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

export default function AnalyticsLoader() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = ((siteConfig as unknown as { analyticsTags?: AnalyticsTags }).analyticsTags ?? {}) as AnalyticsTags;
    const w = window as any;
    if (tags.ga4 && !w.__shipsiteGa4) {
      w.__shipsiteGa4 = true;
      w.dataLayer = w.dataLayer || [];
      w.gtag = function () {
        w.dataLayer.push(arguments);
      };
      w.gtag("js", new Date());
      w.gtag("config", tags.ga4);
      addScript(`https://www.googletagmanager.com/gtag/js?id=${tags.ga4}`);
    }
    if (tags.clarity && !w.__shipsiteClarity) {
      w.__shipsiteClarity = true;
      w.clarity =
        w.clarity ||
        function () {
          (w.clarity.q = w.clarity.q || []).push(arguments);
        };
      addScript(`https://www.clarity.ms/tag/${tags.clarity}`);
    }
    if (tags.gtm && !w.__shipsiteGtm) {
      w.__shipsiteGtm = true;
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      addScript(`https://www.googletagmanager.com/gtm.js?id=${tags.gtm}`);
    }
    if (tags.cloudflare && !w.__shipsiteCfBeacon) {
      w.__shipsiteCfBeacon = true;
      addScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }
    if (tags.plausible?.src && !w.__shipsitePlausible) {
      try {
        const url = new URL(tags.plausible.src);
        if (url.protocol === "https:") {
          w.__shipsitePlausible = true;
          addScript(tags.plausible.src, tags.plausible.domain ? { "data-domain": tags.plausible.domain } : {});
        }
      } catch {
        // An invalid configured URL is skipped, never guessed.
      }
    }
  }, []);
  return null;
}
