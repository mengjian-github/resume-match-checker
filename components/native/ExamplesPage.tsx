import type { NativeRouteProps } from "./registry";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { inline } from "../Layout";
import { ApprovedSections, type SectionShape } from "./content-sections";

type CtaShape = { label?: string; href?: string; primary?: boolean };

export function ExamplesPage({ content, config }: NativeRouteProps) {
  const sections = (content.sections ?? []) as SectionShape[];
  const heroText = typeof content.heroText === "string" ? content.heroText : "";
  const ctas = (Array.isArray(content.ctas) ? content.ctas : []) as CtaShape[];

  return (
    <>
      <SiteHeader config={config} current="/examples/" />
      <main id="main">
        <section className="page-hero" aria-labelledby="examples-h1">
          <div className="site-container page-column">
            <h1 id="examples-h1" className="page-title">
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
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
