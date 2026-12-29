"use client";

import { useRef, useState } from "react";
import { matchResume, type MatchReport } from "../../lib/resume-match";
import type { UiStrings } from "../../lib/ui-strings";
import { formatMessage } from "../../lib/ui-strings";

type Props = {
  t: UiStrings;
  sampleResume: string;
  samplePosting: string;
};

function reportText(report: MatchReport, t: UiStrings): string {
  const lines: string[] = [];
  lines.push(`${t.reportTitle}`);
  lines.push(`${t.reportScore}: ${report.numerator}/${report.denominator}`);
  if (report.requiredMissing.length) {
    lines.push("");
    lines.push(`${t.reportRequired}: ${report.requiredMissing.join(", ")}`);
  }
  if (report.preferredMissing.length) {
    lines.push("");
    lines.push(`${t.reportPreferred}: ${report.preferredMissing.join(", ")}`);
  }
  const matched = report.terms.filter((term) => term.matched).map((term) => term.term);
  if (matched.length) {
    lines.push("");
    lines.push(`${t.reportMatched}: ${matched.join(", ")}`);
  }
  for (const warning of report.warnings) {
    lines.push("");
    lines.push(warning);
  }
  return lines.join("\n") + "\n";
}

function downloadText(name: string, body: string, type: string) {
  const blob = new Blob([body], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function MatchTool({ t, sampleResume, samplePosting }: Props) {
  const [resume, setResume] = useState("");
  const [posting, setPosting] = useState("");
  const [report, setReport] = useState<MatchReport | null>(null);
  const [state, setState] = useState<"idle" | "working" | "success">("idle");
  const [copied, setCopied] = useState(false);
  const [fileError, setFileError] = useState("");
  const resumeRef = useRef<HTMLTextAreaElement>(null);
  const postingRef = useRef<HTMLTextAreaElement>(null);

  const ready = resume.trim().length > 0 && posting.trim().length > 0;
  const sampleReport = matchResume({ resume: sampleResume, posting: samplePosting });

  function edit(setter: (v: string) => void, value: string) {
    setter(value);
    if (report) {
      setReport(null);
      setState("idle");
    }
    setCopied(false);
  }

  function run() {
    if (!resume.trim()) {
      resumeRef.current?.focus();
      return;
    }
    if (!posting.trim()) {
      postingRef.current?.focus();
      return;
    }
    setCopied(false);
    setState("working");
    setReport(matchResume({ resume, posting }));
    setState("success");
  }

  function loadSample() {
    setResume(sampleResume);
    setPosting(samplePosting);
    setCopied(false);
    setState("working");
    setReport(matchResume({ resume: sampleResume, posting: samplePosting }));
    setState("success");
  }

  function clearAll() {
    setResume("");
    setPosting("");
    setReport(null);
    setState("idle");
    setCopied(false);
    resumeRef.current?.focus();
  }

  async function copyReport() {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(reportText(report, t));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function readFile(control: HTMLInputElement, setter: (v: string) => void) {
    const files = control.files;
    control.value = "";
    if (!files || !files.length) return;
    const file = files[0];
    if (file.size > 2 * 1024 * 1024) {
      setFileError(formatMessage(t.fileTooLarge, { limit: "2 MB" }));
      return;
    }
    try {
      setter(await file.text());
      setFileError("");
    } catch {
      setFileError(formatMessage(t.fileTooLarge, { limit: "2 MB" }));
    }
  }

  return (
    <div
      className="rmc"
      data-capability="resume-match-check"
      data-operation="tool-spec"
      data-state={state}
    >
      <div className="rmc-frame" data-state={state}>
        <div className="rmc-inputs">
          <div className="rmc-field">
            <label htmlFor="rmc-resume" className="rmc-field-label">
              {t.resumeLabel}
            </label>
            <textarea
              id="rmc-resume"
              ref={resumeRef}
              className="rmc-textarea"
              data-tool-input="resume"
              value={resume}
              onChange={(e) => edit(setResume, e.target.value)}
              placeholder={t.resumePlaceholder}
              rows={6}
              spellCheck={false}
            />
            <p className="rmc-hint">{t.resumeHint}</p>
            <label className="rmc-file-label" htmlFor="rmc-resume-file">
              <input
                id="rmc-resume-file"
                type="file"
                className="rmc-file"
                data-tool-input="resumefile"
                accept=".txt,.md,.markdown,.csv,text/plain"
                onChange={(e) => void readFile(e.target, setResume)}
              />
              <span className="rmc-file-text">{t.fileLabel}</span>
            </label>
            {fileError ? (
              <p className="rmc-file-error" role="status">{fileError}</p>
            ) : null}
          </div>
          <div className="rmc-field">
            <label htmlFor="rmc-posting" className="rmc-field-label">
              {t.postingLabel}
            </label>
            <textarea
              id="rmc-posting"
              ref={postingRef}
              className="rmc-textarea"
              data-tool-input="jobdescription"
              value={posting}
              onChange={(e) => edit(setPosting, e.target.value)}
              placeholder={t.postingPlaceholder}
              rows={6}
              spellCheck={false}
            />
            <p className="rmc-hint">{t.postingHint}</p>
            <label className="rmc-file-label" htmlFor="rmc-posting-file">
              <input
                id="rmc-posting-file"
                type="file"
                className="rmc-file"
                data-tool-input="jobfile"
                accept=".txt,.md,.markdown,.csv,text/plain"
                onChange={(e) => void readFile(e.target, setPosting)}
              />
              <span className="rmc-file-text">{t.fileLabel}</span>
            </label>
          </div>
          <div className="rmc-controls">
            <button
              type="button"
              className="rmc-primary"
              data-rmc-run=""
              data-jtbd-action=""
              aria-disabled={ready ? undefined : "true"}
              onClick={run}
            >
              {ready ? t.check : t.checkNotReady}
            </button>
            <button type="button" className="rmc-secondary rmc-quiet" onClick={loadSample}>
              {t.sample}
            </button>
            {resume || posting ? (
              <button type="button" className="rmc-secondary" onClick={clearAll}>
                {t.clear}
              </button>
            ) : null}
          </div>
          <p className="rmc-privacy">{t.privacyLine}</p>
        </div>

        <div className="rmc-output" data-tool-output="" data-state={state} aria-live="polite">
          {report ? (
            <div className="rmc-result">
              <div className="rmc-score-row">
                <span className="rmc-score-label">{t.matchScoreLabel}</span>
                <strong className="rmc-score" data-rmc-score="">
                  {report.numerator}/{report.denominator}
                </strong>
                {report.fraction !== null ? (
                  <span className="rmc-percent">{Math.round(report.fraction * 100)}%</span>
                ) : null}
              </div>
              {report.warnings.map((warning, i) => (
                <p key={i} className="rmc-warning">
                  {warning}
                </p>
              ))}
              {report.requiredMissing.length || report.preferredMissing.length ? (
                <div className="rmc-missing">
                  {report.requiredMissing.length ? (
                    <p>
                      <strong>{t.missingRequiredLabel}:</strong> {report.requiredMissing.join(", ")}
                    </p>
                  ) : null}
                  {report.preferredMissing.length ? (
                    <p>
                      <strong>{t.missingPreferredLabel}:</strong> {report.preferredMissing.join(", ")}
                    </p>
                  ) : null}
                </div>
              ) : (
                <p className="rmc-ok">{t.noMissing}</p>
              )}
              <h3 className="rmc-subhead">{t.matchedLabel}</h3>
              <ul className="rmc-terms">
                {report.terms.map((term, i) => (
                  <li
                    key={`${term.term}-${i}`}
                    className={`rmc-term${term.matched ? " is-matched" : " is-missing"}`}
                    data-list={term.list}
                  >
                    <span className="rmc-term-name">{term.term}</span>
                    <span className="rmc-term-meta">
                      {term.matched ? t.matchedLabel : t.missingLabel}
                      {term.list === "preferred" || term.list === "nice"
                        ? ` · ${t.listPreferred}`
                        : ` · ${t.listRequired}`}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="rmc-actions">
                <button type="button" className="rmc-secondary" onClick={copyReport}>
                  {copied ? t.copied : t.copyReport}
                </button>
                <button
                  type="button"
                  className="rmc-secondary"
                  onClick={() => downloadText("resume-match-report.txt", reportText(report, t), "text/plain;charset=utf-8")}
                >
                  {t.downloadTxt}
                </button>
                <button type="button" className="rmc-secondary" onClick={() => window.print()}>
                  {t.printReport}
                </button>
              </div>
              <p className="rmc-hint">{t.unmatchedHint}</p>
            </div>
          ) : state === "working" ? (
            <p className="rmc-empty">{t.workingLine}</p>
          ) : null}
        </div>
      </div>

      <div className="rmc-sample" data-shipsite-sample="">
        <div className="rmc-sample-head">
          <span className="rmc-sample-tag">{t.sampleLabel}</span>
          <button type="button" className="rmc-secondary rmc-quiet" data-shipsite-sample-apply="" onClick={loadSample}>
            {t.sampleApply}
          </button>
        </div>
        <details className="rmc-sample-details">
          <summary className="rmc-sample-summary">{t.sampleSummary}</summary>
          <div className="rmc-sample-grid">
            <div>
              <h3 className="rmc-sample-title">{t.sampleInput}</h3>
              <pre className="rmc-sample-text">{sampleResume}</pre>
              <pre className="rmc-sample-text">{samplePosting}</pre>
            </div>
            <div>
              <h3 className="rmc-sample-title">{t.sampleOutput}</h3>
              <p className="rmc-sample-score">
                {t.matchScoreLabel}: <strong>{sampleReport.numerator}/{sampleReport.denominator}</strong>
              </p>
              <p>
                {sampleReport.requiredMissing.length
                  ? `${t.missingRequiredLabel}: ${sampleReport.requiredMissing.join(", ")}`
                  : t.noMissing}
              </p>
              <p className="rmc-sample-matched">
                {t.matchedLabel}:{" "}
                {sampleReport.terms
                  .filter((term) => term.matched)
                  .map((term) => term.term)
                  .join(", ")}
              </p>
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}
