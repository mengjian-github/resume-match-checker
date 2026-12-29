import type { NativeRouteProps } from "./registry";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { inline } from "../Layout";
import { ApprovedSections, FaqList, type SectionShape } from "./content-sections";
import { uiStringsFor } from "../../lib/ui-strings";

type FaqEntry = { question?: string; answer?: string };

export function MethodologyPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor((config as unknown as { language?: string }).language ?? "en");
  const sections = (content.sections ?? []) as SectionShape[];
  const faq = (content.faq ?? []) as FaqEntry[];
  const heroText = typeof content.heroText === "string" ? content.heroText : "";

  return (
    <>
      <SiteHeader config={config} current="/methodology/" />
      <main id="main">
        <section className="page-hero" aria-labelledby="methodology-h1">
          <div className="site-container page-column">
            <h1 id="methodology-h1" className="page-title">
              {content.h1 ?? content.title}
            </h1>
          </div>
        </section>
        <div className="site-container page-column">
          {heroText ? (
            <div className="rmc-lead">
              {heroText.split(/\n{2,}/).map((p, i) => (
                <p key={i}>{inline(p)}</p>
              ))}
            </div>
          ) : null}
          <ApprovedSections sections={sections} />
          {faq.length ? (
            <section className="rmc-faq" aria-label={t.faqLabel}>
              <h2 className="ss-section-title">{t.faqLabel}</h2>
              <FaqList items={faq} />
            </section>
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
