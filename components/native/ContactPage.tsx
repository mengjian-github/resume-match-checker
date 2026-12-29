import type { NativeRouteProps } from "./registry";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { ContactForm } from "./ContactForm";
import { ApprovedSections, FaqList, type SectionShape } from "./content-sections";
import { uiStringsFor } from "../../lib/ui-strings";

type FaqEntry = { question?: string; answer?: string };

export function ContactPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor((config as unknown as { language?: string }).language ?? "en");
  const sections = (content.sections ?? []) as SectionShape[];
  const faq = (content.faq ?? []) as FaqEntry[];
  const intro = content.description ?? "";

  return (
    <>
      <SiteHeader config={config} current="/contact/" />
      <main id="main">
        <section className="page-hero">
          <div className="site-container page-column">
            <h1 className="page-title">{content.h1 ?? content.title}</h1>
            {intro ? <p className="page-lead">{intro}</p> : null}
          </div>
        </section>
        <div className="site-container page-column">
          <section className="contact-panel" aria-labelledby="contact-form-title">
            <h2 id="contact-form-title" className="ss-section-title">
              {content.h1 ?? content.title}
            </h2>
            <ContactForm t={t} />
          </section>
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
