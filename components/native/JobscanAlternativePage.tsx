import type { NativeRouteProps } from "./registry";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { inline } from "../Layout";
import { ApprovedSections, type SectionShape } from "./content-sections";

type CtaShape = { label?: string; href?: string; primary?: boolean };

type ParsedTable = { columns: string[]; rows: string[][] };

function cellsOf(line: string): string[] {
  return line
    .slice(1, -1)
    .split("|")
    .map((cell) => cell.trim());
}

/** Detect a markdown pipe table block inside approved prose and parsed it into rows. */
function parsePipeTable(block: string): ParsedTable | null {
  const lines = block
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 3) return null;
  if (!lines.every((line) => line.startsWith("|") && line.endsWith("|"))) return null;
  const columns = cellsOf(lines[0]);
  const divider = cellsOf(lines[1]);
  if (!divider.every((cell) => /^:?-{2,}:?$/.test(cell))) return null;
  const rows = lines.slice(2).map(cellsOf);
  if (!columns.length || !rows.length) return null;
  return { columns, rows };
}

/** Move any pipe table written inside an approved section body into the section's table slot. */
function withBodyTables(sections: SectionShape[]): SectionShape[] {
  return sections.map((section) => {
    if (typeof section.body !== "string" || !section.body.includes("|")) return section;
    const blocks = section.body.split(/\n{2,}/);
    const kept: string[] = [];
    let table: ParsedTable | undefined;
    for (const block of blocks) {
      const parsed = parsePipeTable(block);
      if (parsed) {
        if (!table) table = parsed;
        continue;
      }
      kept.push(block);
    }
    if (!table) return section;
    const next: SectionShape = { ...section, body: kept.join("\n\n") };
    if (next.table === undefined) next.table = table;
    return next;
  });
}

export function JobscanAlternativePage({ content, config }: NativeRouteProps) {
  const sections = withBodyTables((content.sections ?? []) as SectionShape[]);
  const heroText = typeof content.heroText === "string" ? content.heroText : "";
  const ctas = (Array.isArray(content.ctas) ? content.ctas : []) as CtaShape[];

  return (
    <>
      <SiteHeader config={config} current="/jobscan-alternative/" />
      <main id="main">
        <section className="page-hero" aria-labelledby="jobscan-alternative-h1">
          <div className="site-container page-column">
            <h1 id="jobscan-alternative-h1" className="page-title">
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
