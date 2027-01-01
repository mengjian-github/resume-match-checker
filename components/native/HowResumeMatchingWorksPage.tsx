import type { NativeRouteProps } from "./registry";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { inline } from "../Layout";
import { ApprovedSections, FaqList, type SectionShape } from "./content-sections";
import { matchResume } from "../../lib/resume-match";
import { samplePosting, sampleResume } from "../../lib/sample-texts";

type CtaShape = { label?: string; href?: string; primary?: boolean };

function SampleReport() {
  const report = matchResume({ resume: sampleResume, posting: samplePosting });
  const matched = report.terms.filter((term) => term.matched);
  const missing = report.terms.filter((term) => !term.matched);
  const percent = Math.round((report.fraction ?? 0) * 100);

  return (
    <section className="content-section" id="sample-report" aria-labelledby="sample-report-h2">
      <h2 id="sample-report-h2">The checker's report on its own sample pair</h2>
      <p>
        This is the real output of the matching engine on the sample resume and sample posting
        built into the tool: {report.numerator} of {report.denominator} terms matched
        ({report.numerator} / {report.denominator} ≈ {percent}%).
      </p>
      <div className="ss-scroll">
        <table className="content-table">
          <caption>Every term the engine read from the sample posting</caption>
          <thead>
            <tr>
              <th scope="col">Term</th>
              <th scope="col">List</th>
              <th scope="col">In the sample resume</th>
            </tr>
          </thead>
          <tbody>
            {report.terms.map((term) => (
              <tr key={term.term}>
                <td>{term.term}</td>
                <td>{term.list}</td>
                <td>{term.matched ? (term.matchedAs ? `Matched as ${term.matchedAs}` : "Matched") : "Missing"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        {matched.length} terms matched, {missing.length} missing. Missing terms are named in the
        posting's own words, so you can decide whether your experience honestly covers them.
      </p>
    </section>
  );
}

export function HowResumeMatchingWorksPage({ content, config }: NativeRouteProps) {
  const sections = (content.sections ?? []) as SectionShape[];
  const heroText = typeof content.heroText === "string" ? content.heroText : "";
  const ctas = (Array.isArray(content.ctas) ? content.ctas : []) as CtaShape[];
  const faq = Array.isArray(content.faq)
    ? (content.faq as { question?: string; answer?: string }[])
    : [];

  return (
    <>
      <SiteHeader config={config} current="/how-resume-matching-works/" />
      <main id="main">
        <section className="page-hero" aria-labelledby="how-resume-matching-works-h1">
          <div className="site-container page-column">
            <h1 id="how-resume-matching-works-h1" className="page-title">
              {content.h1 ?? content.title}
            </h1>
            {heroText
              ? heroText.split(/\n{2,}/).map((p, i) => (
                  <p key={i} className="page-lead">
                    {inline(p)}
                  </p>
                ))
              : null}
            {ctas.length ? (
              <div className="rmc-actions">
                {ctas.map((cta, i) =>
                  cta.href && cta.label ? (
                    <a
                      key={i}
                      className={cta.primary ? "rmc-primary" : "rmc-secondary"}
                      href={cta.href}
                    >
                      {cta.label}
                    </a>
                  ) : null,
                )}
              </div>
            ) : null}
          </div>
        </section>
        <div className="site-container page-column">
          <ApprovedSections sections={sections} />
          <SampleReport />
          {faq.length ? (
            <section className="content-section" id="faq" aria-labelledby="faq-h2">
              <h2 id="faq-h2">Questions about the matching method</h2>
              <FaqList items={faq} />
            </section>
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
