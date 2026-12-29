import type { NativeRouteProps } from "./registry";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { inline } from "../Layout";
import { JdKeywordTool } from "./JdKeywordTool";
import { ApprovedSections, FaqList, type SectionShape } from "./content-sections";
import { uiStringsFor } from "../../lib/ui-strings";
import { samplePostingJd } from "../../lib/sample-texts";

type FaqEntry = { question?: string; answer?: string };

export function JobDescriptionKeywordExtractorPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor((config as unknown as { language?: string }).language ?? "en");
  const sections = (content.sections ?? []) as SectionShape[];
  const faq = (content.faq ?? []) as FaqEntry[];
  const heroText = typeof content.heroText === "string" ? content.heroText : "";

  return (
    <>
      <SiteHeader config={config} current="/job-description-keyword-extractor/" />
      <main id="main">
        <section className="rmc-hero" id="tool" aria-labelledby="jd-h1">
          <div className="site-container">
            <h1 id="jd-h1" className="rmc-hero-title">
              {content.h1 ?? content.title}
            </h1>
            <JdKeywordTool t={t} samplePosting={samplePostingJd} />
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
          <section className="rmc-related" aria-label="Related page">
            <p>
              The keyword list is only half the picture. To see how the match score itself is calculated — the exact
              formula, why words get missed and how to verify every result by hand — read{" "}
              <a href="/methodology/">How Resume Matching Works — and Why Words Get Missed</a>.
            </p>
          </section>
          {faq.length ? (
            <section className="rmc-faq" aria-label={t.faqLabel}>
              <h2 className="ss-section-title">{t.faqLabel}</h2>
              <FaqList items={faq} />
            </section>
          ) : null}
          <section className="rmc-closing">
            <h2 className="ss-section-title">{t.closingJdTitle}</h2>
            <p>{t.closingJdBody}</p>
            <a className="rmc-primary rmc-closing-cta" href="#tool">
              {t.extract}
            </a>
          </section>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
