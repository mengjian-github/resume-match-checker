// The words the site's own code writes, in every language the site serves.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // Chrome
  skipToContent: "Skip to content",
  menu: "Menu",
  primaryNav: "Primary",
  // Shared tool labels
  resumeLabel: "Your resume",
  resumePlaceholder: "Paste your resume text here…",
  resumeHint: "Plain text or text copied out of a PDF. Nothing leaves your browser.",
  postingLabel: "Job description",
  postingPlaceholder: "Paste the full job description here…",
  postingHint: "Paste the whole posting — the checker reads its requirements list apart.",
  check: "Check match",
  checkNotReady: "Paste a resume and a job description",
  checkAgain: "Check again",
  extract: "Extract keywords",
  extractNotReady: "Paste a job description",
  clear: "Clear",
  sample: "Try a sample",
  sampleApply: "Try this sample in the tool",
  sampleLabel: "Sample",
  sampleInput: "Sample input",
  sampleSummary: "See the sample input and result",
  sampleOutput: "Sample output",
  working: "Reading the posting…",
  extracting: "Pulling out the skills…",
  privacyLine: "Runs entirely in your browser — nothing is uploaded.",
  workingLine: "Reading your resume against the posting…",
  // Match results
  matchScoreLabel: "Coverage",
  requiredHeading: "Required skills",
  preferredHeading: "Preferred & nice-to-have",
  matchedLabel: "Matched",
  missingLabel: "Missing",
  missingRequiredLabel: "Missing required skills",
  missingPreferredLabel: "Missing preferred skills",
  noMissing: "No missing keywords. Your resume covers every term on this list.",
  highlightsLabel: "Matched keywords",
  unmatchedHint: "Add the missing terms to your resume where they are true — do not claim skills you do not have.",
  copyReport: "Copy report",
  copied: "Report copied",
  copyFailed: "Copy was blocked by the browser — select the report text instead.",
  printReport: "Print report",
  downloadTxt: "Download report (.txt)",
  reportTitle: "Resume match report",
  reportScore: "Coverage",
  reportRequired: "Missing required skills",
  reportPreferred: "Missing preferred skills",
  reportMatched: "Matched keywords",
  scannedPdf: "This looks like a scanned image rather than text. Paste the text instead: open the file, select the words, copy and paste them here.",
  // Keyword extractor
  termsInPosting: "Keywords found in this posting",
  listRequired: "Required",
  listPreferred: "Preferred",
  listNice: "Nice to have",
  extractEmpty: "No skills were recognised in this text. Paste the full posting, including its requirements list.",
  removeTerm: "Remove {term}",
  addTermLabel: "Add a keyword the extractor missed",
  addTermPlaceholder: "e.g. Tableau",
  addTerm: "Add",
  addTermEmpty: "Type a keyword first.",
  termExists: "That keyword is already on the list.",
  copyList: "Copy list",
  downloadList: "Download list (.txt)",
  listCopied: "List copied",
  keywordCount: "{count} terms",
  keywordCountOne: "1 term",
  fileLabel: "Choose a file (.txt, .md or .csv)",
  fileTooLarge: "That file is over {limit} — paste the text instead.",
  // Contact
  contactName: "Your name",
  contactEmail: "Email for the reply",
  contactMessage: "Message",
  contactMessagePlaceholder: "What is wrong, what you were checking, or what you would like added…",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactSent: "Thanks — your message was stored and we will reply by email.",
  contactFailed: "Your message could not be sent. Check your connection and try again.",
  contactMissing: "Add your email and a message first.",
  // Legal
  lastUpdated: "Last updated",
  backToTool: "Back to the checker",
  faqLabel: "Questions people ask",
  closingHomeTitle: "Check another posting",
  closingHomeBody: "Recruiters rewrite the same job for every company — the keywords change with it. Paste the next description in and see what your resume is missing before you send it.",
  closingJdTitle: "Extract keywords from another posting",
  closingJdBody: "Paste the next job description in — the extractor re-reads its requirements, preferred skills and nice-to-haves and rebuilds the list each time.",
};

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

const translations: Record<string, Partial<UiStrings>> = {};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it. */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
