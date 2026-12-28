import type { NativeRouteProps } from "./registry";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { ApprovedSections, type SectionShape } from "./content-sections";

export function PrivacyPage({ content, config }: NativeRouteProps) {
  const sections = (content.sections ?? []) as SectionShape[];
  const updated = (content as unknown as { lastUpdated?: string; lastCheckedAt?: string }).lastUpdated;
  return (
    <>
      <SiteHeader config={config} current="/privacy/" />
      <main id="main">
        <section className="page-hero">
          <div className="site-container page-column">
            <h1 className="page-title">{content.h1 ?? content.title}</h1>
            {typeof content.description === "string" && content.description ? (
              <p className="page-lead">{content.description}</p>
            ) : null}
            {updated ? (
              <p className="page-updated">
                <time dateTime={updated}>{updated}</time>
              </p>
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
