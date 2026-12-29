// The resume matching engine. Pure functions, no DOM, no imports: the home
// tool and the JD keyword extractor both run on this, and the acceptance
// samples in the plan are computed by exactly this code.

/** One term the posting uses, with the list it came from and where it hits. */
export type MatchTerm = {
  /** The term as the posting spells it. */
  term: string;
  /** required | preferred | nice — the list the posting put it in. */
  list: "required" | "preferred" | "nice";
  /** Weight this term carries in the score. */
  weight: number;
  /** True when the resume matched it (directly or through an alias). */
  matched: boolean;
  /** How the resume spells it when matched through an alias, else null. */
  matchedAs: string | null;
  /** Times the posting uses it. */
  count: number;
};

export type MatchReport = {
  /** Covered weight. */
  numerator: number;
  /** Total weight of the posting's terms. */
  denominator: number;
  /** numerator/denominator as 0..1, or null when the denominator is 0. */
  fraction: number | null;
  terms: MatchTerm[];
  requiredMissing: string[];
  preferredMissing: string[];
  /** Every distinct term the posting uses, in posting order, for extraction. */
  extracted: { term: string; list: "required" | "preferred" | "nice" }[];
  /** Warnings the visitor must see beside the score. */
  warnings: string[];
  /** Posting text with matches wrapped, for highlighting. */
  postingHtml: string;
  /** Resume text with matches wrapped, for highlighting. */
  resumeHtml: string;
};

export type MatchInput = { resume: string; posting: string };

// --- aliases ---------------------------------------------------------------
// A term matches itself or any of its aliases. Canonical -> variants.
const ALIASES: Record<string, string[]> = {
  "postgresql": ["postgres", "psql", "postgre"],
  "javascript": ["js", "ecmascript"],
  "typescript": ["ts"],
  "kubernetes": ["k8s"],
  "nosql": ["no-sql"],
  "machine learning": ["ml"],
  "search engine optimization": ["seo"],
  "user experience": ["ux"],
  "rest api": ["rest", "restful"],
  "graphql": ["gql"],
  "amazon web services": ["aws"],
  "google cloud platform": ["gcp"],
  "continuous integration": ["ci"],
  "customer relationship management": ["crm"],
};

// Variant -> canonical, longest variant first so "javascript" wins over "js".
const VARIANT_TO_CANONICAL: Array<[string, string]> = [];
for (const [canonical, variants] of Object.entries(ALIASES)) {
  VARIANT_TO_CANONICAL.push([canonical, canonical]);
  for (const v of variants) VARIANT_TO_CANONICAL.push([v, canonical]);
}
VARIANT_TO_CANONICAL.sort((a, b) => b[0].length - a[0].length);

// --- posting parsing --------------------------------------------------------

/** Headings that separate the posting's requirement lists. */
const REQUIRED_HEADING = /\b(requirements|required( qualifications| skills| experience| technologies| education)?|qualifications|what you.ll need|what you bring|must[- ]haves?|who you are|you have|minimum qualifications|basic qualifications|skills required|what we.re looking for|essential)\b/i;
// A leading list label ("Required:", "Nice to have:") that is not a term.
const LABEL_RE = /^\s*(?:minimum\s+|basic\s+|essential\s+|other\s+|core\s+)?(?:requirements?|required(?:\s+(?:qualifications|skills|experience|technologies|education))?|qualifications|skills(?:\s+and experience)?|preferred(?:\s+(?:qualifications|skills|experience))?|nice[- ]to[- ]haves?|nice to have|bonus(?: points?)?|plus(?:es)?|desirable|what you.?ll need|what you.?ll bring|who you are|you have)\s*[:\-–—]\s*/i;
const PREFERRED_HEADING = /\b(preferred qualifications|preferred skills|nice[- ]to[- ]haves?|nice to have|bonus points|plus(es)?|desirable|preferred)\b/i;

/** Anything that reads as one hiring keyword: letters, digits, and the joins
 * skills are written with (+ # / - .). Multi-word phrases are kept whole when
 * they read as one skill (checked against the phrase list below); otherwise
 * each word is a term on its own. */
const WORD = /[A-Za-z][A-Za-z0-9+#./-]*/g;

/** Phrases that count as one term when the posting uses them together. */
const PHRASES = [
  "machine learning", "data analysis", "data science", "project management",
  "product management", "customer service", "customer support", "knowledge base",
  "ticketing systems", "escalation handling", "knowledge base writing",
  "problem solving", "rest api", "unit testing", "code review",
  "search engine optimization", "user experience", "user interface",
  "continuous integration", "customer relationship management",
  "amazon web services", "google cloud platform", "sql", "incident management",
  "escalation management", "troubleshooting", "technical writing",
  "written communication", "verbal communication", "time management",
  "quality assurance", "version control",
];

/** Boilerplate the checker must never count as a skill: EEO statements,
 * benefits, salary, dates, company facts. A line matching any of these is
 * dropped before terms are pulled from it. */
const BOILERPLATE = [
  /\bequal opportunity\b/i, /\baffirmative action\b/i, /\bveteran\b.{0,20}\bstatus\b/i,
  /\bdisability\b.{0,30}\baccommodation/i, /\bdiversit(y|y and inclusion|e)\b/i,
  /\bsalary\b|\bcompensation\b|\bper hour\b|\bannually\b|\b(?:\d+\s*)?k?\/year\b/i,
  /\bbenefits?\b.{0,40}\b(insurance|401|dental|vision|medical|health)/i,
  /\b(paid time off|pto|parental leave)\b/i,
  /\bapply (now|online|today)\b/i, /\bclick (here|apply)\b/i,
  /\b(requisition|job|req)\s*(id|number|#)/i,
  /\bfull[- ]time\b|\bpart[- ]time\b|\bcontract\b.{0,12}\bposition\b/i,
  /\b\$\d/, /\b\d{1,3}(,\d{3})+/, /\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/i,
];

/** Words too generic to be a keyword anyone would optimise for. */
const STOP_WORDS = new Set([
  "a","an","and","are","as","at","be","been","but","by","can","could","do",
  "does","for","from","had","has","have","if","in","into","is","it","its",
  "may","might","must","of","on","or","our","per","plus","should","so",
  "some","such","than","that","the","their","them","then","there","these",
  "they","this","those","to","up","us","was","we","were","what","when",
  "where","which","who","will","with","would","you","your","yours","ability",
  "about","across","all","also","any","apply","benefits","company","day",
  "experience","experienced","get","great","help","here","how","include",
  "includes","join","knowledge","level","looking","need","new","not","offer",
  "one","other","people","position","preferably","proven","role","role.s",
  "similar","skill","skills","strong","team","teams","time","today","use",
  "using","want","well","work","working","years","year","you.ll","we.re",
  "candidate","candidates","must","requirements","preferred","responsible",
  "responsibilities","duties","opportunity","equal","including","within",
  "every","each","both","while","who.s","work","us","being","make","like",
  "more","most","no","over","own","part","still","take","through","under",
  "very","way","ways","why","yet","at","least","e.g","i.e","etc",
]);

function canonicalOf(word: string): string | null {
  const w = word.toLowerCase().replace(/[.,;:!?()"']+$/g, "");
  if (!w || STOP_WORDS.has(w)) return null;
  for (const [variant, canonical] of VARIANT_TO_CANONICAL) {
    if (w === variant) return canonical;
  }
  return w;
}

function canonicalMatch(canonical: string): RegExp {
  // Word boundaries so C never matches inside C++, Java never inside
  // JavaScript, SQL never inside NoSQL. # and + are part of the token.
  const esc = canonical.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![A-Za-z0-9+#])${esc}(?![A-Za-z0-9+#])`, "gi");
}

/** Split posting text into labelled segments, dropping blank/too-short lines
 * and boilerplate segments (segment level, so a "Requirements: Python, Docker."
 * segment on an EEO/salary line still survives). */
function meaningfulLines(text: string): { label: string; line: string; text: string }[] {
  const out: { label: string; line: string; text: string }[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length < 2) continue;
    for (const seg of segmentsOf(line)) {
      if (!seg.text.trim()) continue;
      if (BOILERPLATE.some((b) => b.test(seg.text))) continue;
      out.push({ label: seg.label, line, text: seg.text });
    }
  }
  return out;
}

/** Split one physical line into labelled segments ("Requirements: A, B.
 * Nice to have: C." -> [{label:"Requirements:",text:"A, B."},
 * {label:"Nice to have:",text:"C."}]), so inline headings work. */
function segmentsOf(line: string): { label: string; text: string }[] {
  const core = LABEL_RE.source.replace(/^\^\s*/, "");
  const re = new RegExp(`(?:^|(?<=[.;!?]))\\s*(${core})`, "gi");
  const marks: { start: number; labelEnd: number; label: string }[] = [];
  for (const m of line.matchAll(re)) {
    marks.push({ start: m.index, labelEnd: m.index + m[0].length, label: m[1] });
  }
  const segs: { label: string; text: string }[] = [];
  if (marks.length === 0) return [{ label: "", text: line }];
  const pre = line.slice(0, marks[0].start);
  if (pre.trim()) segs.push({ label: "", text: pre });
  for (let i = 0; i < marks.length; i++) {
    const end = i + 1 < marks.length ? marks[i + 1].start : line.length;
    const text = line.slice(marks[i].labelEnd, end);
    if (text.trim()) segs.push({ label: marks[i].label, text });
  }
  return segs;
}

/** Which list a line belongs to: required by default, preferred/nice when a
 * heading or inline marker says so. */
function listFor(line: string, current: "required" | "preferred" | "nice"): "required" | "preferred" | "nice" {
  if (PREFERRED_HEADING.test(line) && !REQUIRED_HEADING.test(line)) return "preferred";
  if (REQUIRED_HEADING.test(line)) return "required";
  if (/\bnice[- ]to[- ]have\b|\bbonus\b|\bplus(es)?\b(?!:?\s*\d)/i.test(line) && line.length < 90) return "preferred";
  return current;
}

/** Pull the posting's terms, in order, with their list and weight. */
export function extractTerms(posting: string): {
  terms: MatchTerm[];
  noRequiredHeading: boolean;
} {
  // Boilerplate filtering happens per segment in meaningfulLines, so a labelled
  // "Requirements: ..." segment on a boilerplate line is still extracted.
  const segments = meaningfulLines(posting);
  const ordered: { canonical: string; term: string; list: "required" | "preferred" | "nice" }[] = [];
  const seen = new Set<string>();
  let current: "required" | "preferred" | "nice" = "required";
  let sawRequiredHeading = false;
  let sawPreferredHeading = false;

  for (const seg of segments) {
    if (PREFERRED_HEADING.test(seg.line)) sawPreferredHeading = true;
    if (REQUIRED_HEADING.test(seg.line)) sawRequiredHeading = true;
    if (seg.label) current = listFor(seg.label, current);
    const body = seg.text;
    // Phrases first (longest first), then single words not inside a phrase.
    const covered: Array<[number, number]> = [];
    for (const phrase of [...PHRASES].sort((a, b) => b.length - a.length)) {
      const re = new RegExp(`(?<![A-Za-z])${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z])`, "gi");
      let m: RegExpExecArray | null;
      while ((m = re.exec(body))) {
        // A longer phrase already claimed this span ("knowledge base writing"
        // covers "knowledge base"): don't extract the shorter one as its own term.
        if (covered.some(([s, e]) => m!.index >= s && m!.index < e)) continue;
        covered.push([m.index, m.index + m[0].length]);
        const canonical = phrase;
        if (!seen.has(canonical)) {
          seen.add(canonical);
          ordered.push({ canonical, term: m[0], list: current });
        }
      }
    }
    let last: RegExpExecArray | null;
    const re = new RegExp(WORD.source, "g");
    while ((last = re.exec(body))) {
      const inPhrase = covered.some(([s, e]) => last!.index >= s && last!.index < e);
      if (inPhrase) continue;
      const canonical = canonicalOf(last[0]);
      if (!canonical) continue;
      if (!seen.has(canonical)) {
        seen.add(canonical);
        // Display the posting's own casing without trailing punctuation:
        // canonicalOf strips it for matching, the label should too.
        ordered.push({ canonical, term: last[0].replace(/[.,;:!?"')]+$/, ""), list: current });
      }
    }
  }

  const weights: Record<string, number> = { required: 3, preferred: 2, nice: 1 };
  const terms: MatchTerm[] = ordered.map((o) => {
    const count = countIn(posting, o.canonical);
    return { term: o.term, list: o.list, weight: weights[o.list], matched: false, matchedAs: null, count };
  });
  // A term required by the visitor's posting with no required heading at all:
  // the plan says treat every term as required and warn.
  const noRequiredHeading = !sawRequiredHeading;
  if (noRequiredHeading) for (const t of terms) t.list = "required";
  return { terms, noRequiredHeading };
}

function countIn(text: string, canonical: string): number {
  const names = [canonical, ...(ALIASES[canonical] ?? [])];
  let n = 0;
  for (const name of names) {
    const re = canonicalMatch(name);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) n++;
  }
  return n;
}

/** Escape text and wrap every occurrence of the matched canonical terms. */
function highlight(text: string, matched: Set<string>): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  if (matched.size === 0) return esc(text);
  // Build one alternation of all matched names and their aliases.
  const names: string[] = [];
  for (const canonical of matched) names.push(canonical, ...(ALIASES[canonical] ?? []));
  names.sort((a, b) => b.length - a.length);
  const alt = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const re = new RegExp(`(?<![A-Za-z0-9+#])(${alt})(?![A-Za-z0-9+#])`, "gi");
  return esc(text).replace(re, "<mark>$1</mark>");
}

export function matchResume({ resume, posting }: MatchInput): MatchReport {
  const { terms, noRequiredHeading } = extractTerms(posting);
  const warnings: string[] = [];
  if (noRequiredHeading) {
    warnings.push(
      "This posting has no requirements heading, so every term it uses is counted as required."
    );
  }

  const resumeLower = resume.toLowerCase();
  for (const term of terms) {
    const names = [term.term, ...(ALIASES[term.term.toLowerCase()] ?? [])];
    // Canonical + variant forms both count; first spelling the resume uses wins.
    const candidates = new Set<string>([term.term.toLowerCase()]);
    for (const [variant, canonical] of VARIANT_TO_CANONICAL) {
      if (canonical === term.term.toLowerCase()) candidates.add(variant);
    }
    for (const name of candidates) {
      const re = canonicalMatch(name);
      const m = re.exec(resume);
      if (m) {
        term.matched = true;
        term.matchedAs = name === term.term.toLowerCase() ? null : m[0];
        break;
      }
    }
    void resumeLower;
    void names;
  }

  const denominator = terms.length;
  const numerator = terms.filter((t) => t.matched).length;
  const wDen = terms.reduce((s, t) => s + t.weight, 0);
  const wNum = terms.reduce((s, t) => s + (t.matched ? t.weight : 0), 0);
  const fraction = denominator > 0 ? numerator / denominator : null;
  if (denominator === 0) {
    warnings.push(
      "No countable keywords were found in this posting. Paste the section that lists skills or requirements and check again."
    );
  }

  const matchedSet = new Set(terms.filter((t) => t.matched).map((t) => t.term.toLowerCase()));
  const requiredMissing = terms.filter((t) => t.list === "required" && !t.matched).map((t) => t.term);
  const preferredMissing = terms
    .filter((t) => (t.list === "preferred" || t.list === "nice") && !t.matched)
    .map((t) => t.term);

  return {
    numerator,
    denominator,
    fraction,
    terms,
    requiredMissing,
    preferredMissing,
    extracted: terms.map((t) => ({ term: t.term, list: t.list })),
    warnings,
    postingHtml: highlight(posting, matchedSet),
    resumeHtml: highlight(resume, matchedSet),
  };
}
