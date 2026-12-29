import type { NativeRouteProps } from "./registry";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { inline } from "../Layout";
import { MatchTool } from "./MatchTool";
import { ApprovedSections, FaqList, type SectionShape } from "./content-sections";
import { uiStringsFor } from "../../lib/ui-strings";
import { samplePosting, sampleResume } from "../../lib/sample-texts";

type FaqEntry = { question?: string; answer?: string };

export function HomePage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor((config as unknown as { language?: string }).language ?? "en");
  const sections = (content.sections ?? []) as SectionShape[];
  const faq = (content.faq ?? []) as FaqEntry[];
  const heroText = typeof content.heroText === "string" ? content.heroText : "";
  const ctas = Array.isArray(content.ctas) ? (content.ctas as Array<{ label?: string; href?: string }>) : [];
  const ctaLabel = ctas[0]?.label || t.check;

  return (
    <>
      <SiteHeader config={config} current="/" />
      <main id="main">
        <section className="rmc-hero" id="tool" aria-labelledby="rmc-h1">
          <div className="site-container">
            <h1 id="rmc-h1" className="rmc-hero-title">
              {content.h1 ?? content.title}
            </h1>
            <MatchTool t={t} sampleResume={sampleResume} samplePosting={samplePosting} />
          </div>
        </section>

        <div className="site-container rmc-body">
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
              <div className="site-container">
                <h2 className="ss-section-title">{t.faqLabel}</h2>
                <FaqList items={faq} />
              </div>
            </section>
          ) : null}
          <section className="rmc-closing">
            <h2 className="ss-section-title">{t.closingHomeTitle}</h2>
            <p>{t.closingHomeBody}</p>
            <a className="rmc-primary rmc-closing-cta" href="#tool">
              {ctaLabel}
            </a>
          </section>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
