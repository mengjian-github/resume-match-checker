import { Section, inline } from "../Layout";

type AnyRecord = Record<string, unknown>;

function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

function listItems(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object") {
        const r = item as AnyRecord;
        const title = textOf(r.title ?? r.label ?? r.name ?? r.term);
        const text = textOf(r.text ?? r.body ?? r.description ?? r.detail);
        if (title && text) return `${title}: ${text}`;
        return title || text;
      }
      return "";
    })
    .filter(Boolean);
}

function sectionItems(items: unknown) {
  const rows = listItems(items);
  if (!rows.length) return null;
  return (
    <ul className="content-list">
      {rows.map((row, i) => (
        <li key={i}>{inline(row)}</li>
      ))}
    </ul>
  );
}

function sectionTable(table: unknown) {
  if (!table || typeof table !== "object") return null;
  const t = table as AnyRecord;
  const columns = Array.isArray(t.columns) ? (t.columns as unknown[]).map(textOf) : [];
  const rows = Array.isArray(t.rows) ? (t.rows as unknown[]) : [];
  if (!columns.length && !rows.length) return null;
  const cellRows = rows.map((row) => {
    if (Array.isArray(row)) return row.map(textOf);
    if (row && typeof row === "object") {
      const r = row as AnyRecord;
      if (Array.isArray(r.cells)) return (r.cells as unknown[]).map(textOf);
      return columns.map((col) => textOf(r[col]));
    }
    return [textOf(row)];
  });
  return (
    <div className="ss-scroll">
      <table className="content-table">
        {typeof t.caption === "string" && t.caption ? <caption>{t.caption}</caption> : null}
        {columns.length ? (
          <thead>
            <tr>
              {columns.map((c, i) => (
                <th key={i} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {cellRows.map((cells, i) => (
            <tr key={i}>
              {cells.map((cell, j) =>
                j === 0 ? (
                  <th key={j} scope="row">
                    {inline(cell)}
                  </th>
                ) : (
                  <td key={j}>{inline(cell)}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function sectionSteps(steps: unknown) {
  if (!Array.isArray(steps) || !steps.length) return null;
  return (
    <ol className="content-steps">
      {steps.map((step, i) => {
        if (typeof step === "string") return <li key={i}>{inline(step)}</li>;
        const r = (step ?? {}) as AnyRecord;
        const title = textOf(r.title ?? r.label ?? r.name);
        const text = textOf(r.text ?? r.body ?? r.description);
        return (
          <li key={i}>
            {title ? <strong>{inline(title)}</strong> : null}
            {title && text ? " " : null}
            {text ? inline(text) : null}
          </li>
        );
      })}
    </ol>
  );
}

export type SectionShape = {
  id?: string;
  title?: string;
  body?: string;
  items?: unknown;
  steps?: unknown;
  table?: unknown;
};

/** Render one approved section: heading, prose, list, steps or table. */
export function ApprovedSection({ section, band }: { section: SectionShape; band?: boolean }) {
  const body = typeof section.body === "string" ? section.body : "";
  const paragraphs = body.split(/\n{2,}/).filter((p) => p.trim());
  return (
    <Section id={section.id} title={section.title} band={band}>
      {paragraphs.map((p, i) => (
        <p key={i} className={p.includes("\n") ? "content-preline" : undefined}>{inline(p)}</p>
      ))}
      {sectionSteps(section.steps)}
      {sectionItems(section.items)}
      {sectionTable(section.table)}
    </Section>
  );
}

export function ApprovedSections({ sections }: { sections: readonly SectionShape[] }) {
  return (
    <>
      {sections.map((section, i) => (
        <ApprovedSection key={section.id ?? i} section={section} band={i % 2 === 1} />
      ))}
    </>
  );
}

export function FaqList({
  items,
}: {
  items: readonly { question?: string; answer?: string }[];
}) {
  if (!items.length) return null;
  return (
    <div className="faq-list">
      {items.map((entry, i) => (
        <details key={i} className="faq-item">
          <summary>{inline(entry.question ?? "")}</summary>
          <div className="faq-answer">
            {String(entry.answer ?? "")
              .split(/\n{2,}/)
              .filter((p) => p.trim())
              .map((p, j) => (
                <p key={j}>{inline(p)}</p>
              ))}
          </div>
        </details>
      ))}
    </div>
  );
}
