"use client";

import { useRef, useState } from "react";
import { extractTerms } from "../../lib/resume-match";
import type { UiStrings } from "../../lib/ui-strings";
import { formatMessage } from "../../lib/ui-strings";

type Term = { term: string; list: "required" | "preferred" | "nice" };

type Props = { t: UiStrings; samplePosting: string };

function buildList(terms: Term[], t: UiStrings): string {
  const groups: Array<[Term["list"], string]> = [
    ["required", t.listRequired],
    ["preferred", t.listPreferred],
    ["nice", t.listNice],
  ];
  const lines: string[] = [];
  for (const [key, label] of groups) {
    const items = terms.filter((term) => term.list === key).map((term) => term.term);
    if (!items.length) continue;
    lines.push(`${label}:`);
    for (const item of items) lines.push(`- ${item}`);
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}

export function JdKeywordTool({ t, samplePosting }: Props) {
  const [posting, setPosting] = useState("");
  const [terms, setTerms] = useState<Term[] | null>(null);
  const [state, setState] = useState<"idle" | "working" | "success">("idle");
  const [newTerm, setNewTerm] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [fileError, setFileError] = useState("");
  const postingRef = useRef<HTMLTextAreaElement>(null);

  const ready = posting.trim().length > 0;
  const sampleTerms: Term[] = extractTerms(samplePosting).terms.map((term) => ({
    term: term.term,
    list: term.list,
  }));

  function editPosting(value: string) {
    setPosting(value);
    if (terms) {
      setTerms(null);
      setState("idle");
    }
    setCopied(false);
  }

  function run() {
    if (!posting.trim()) {
      postingRef.current?.focus();
      return;
    }
    setState("working");
    const result = extractTerms(posting);
    setTerms(result.terms.map((term) => ({ term: term.term, list: term.list })));
    setNotice(result.terms.length ? "" : t.extractEmpty);
    setCopied(false);
    setState("success");
  }

  function loadSample() {
    setPosting(samplePosting);
    setState("working");
    const result = extractTerms(samplePosting);
    setTerms(result.terms.map((term) => ({ term: term.term, list: term.list })));
    setNotice(result.terms.length ? "" : t.extractEmpty);
    setCopied(false);
    setState("success");
  }

  function clearAll() {
    setPosting("");
    setTerms(null);
    setNotice("");
    setState("idle");
    setCopied(false);
    postingRef.current?.focus();
  }

  function removeTerm(index: number) {
    setTerms((current) => (current ? current.filter((_, i) => i !== index) : current));
    setCopied(false);
  }

  function addTerm() {
    const value = newTerm.trim();
    if (!value) {
      setNotice(t.addTermEmpty);
      return;
    }
    if (terms?.some((term) => term.term.toLowerCase() === value.toLowerCase())) {
      setNotice(t.termExists);
      return;
    }
    setTerms((current) => [...(current ?? []), { term: value, list: "required" }]);
    setNewTerm("");
    setNotice("");
    setCopied(false);
  }

  async function readFile(control: HTMLInputElement) {
    const files = control.files;
    control.value = "";
    if (!files || !files.length) return;
    const file = files[0];
    if (file.size > 2 * 1024 * 1024) {
      setFileError(formatMessage(t.fileTooLarge, { limit: "2 MB" }));
      return;
    }
    try {
      editPosting(await file.text());
      setFileError("");
    } catch {
      setFileError(formatMessage(t.fileTooLarge, { limit: "2 MB" }));
    }
  }

  async function copyList() {
    if (!terms) return;
    try {
      await navigator.clipboard.writeText(buildList(terms, t));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  function downloadList() {
    if (!terms) return;
    const blob = new Blob([buildList(terms, t)], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "job-description-keywords.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const grouped: Array<[Term["list"], string]> = [
    ["required", t.listRequired],
    ["preferred", t.listPreferred],
    ["nice", t.listNice],
  ];

  return (
    <div
      className="rmc"
      data-capability="jd-keyword-extractor"
      data-operation="tool-spec"
      data-state={state}
    >
      <div className="rmc-frame" data-state={state}>
        <div className="rmc-inputs">
          <div className="rmc-field">
            <label htmlFor="jd-posting" className="rmc-field-label">
              {t.postingLabel}
            </label>
            <textarea
              id="jd-posting"
              ref={postingRef}
              className="rmc-textarea"
              data-tool-input="jobdescription"
              value={posting}
              onChange={(e) => editPosting(e.target.value)}
              placeholder={t.postingPlaceholder}
              rows={10}
              spellCheck={false}
            />
            <p className="rmc-hint">{t.postingHint}</p>
            <label className="rmc-file-label" htmlFor="jd-posting-file">
              <input
                id="jd-posting-file"
                type="file"
                className="rmc-file"
                data-tool-input="jobfile"
                accept=".txt,.md,.markdown,.csv,text/plain"
                onChange={(e) => void readFile(e.target)}
              />
              <span className="rmc-file-text">{t.fileLabel}</span>
            </label>
            {fileError ? (
              <p className="rmc-file-error" role="status">{fileError}</p>
            ) : null}
          </div>
          <div className="rmc-controls">
            <button
              type="button"
              className="rmc-primary"
              data-jd-run=""
              data-jtbd-action=""
              aria-disabled={ready ? undefined : "true"}
              onClick={run}
            >
              {ready ? t.extract : t.extractNotReady}
            </button>
            <button type="button" className="rmc-secondary rmc-quiet" onClick={loadSample}>
              {t.sample}
            </button>
            {posting ? (
              <button type="button" className="rmc-secondary" onClick={clearAll}>
                {t.clear}
              </button>
            ) : null}
          </div>
          <p className="rmc-privacy">{t.privacyLine}</p>
        </div>

        <div className="rmc-output" data-tool-output="" data-state={state} aria-live="polite">
          {terms ? (
            <div className="rmc-result">
              <p className="rmc-score-label">
                {terms.length === 1 ? t.keywordCountOne : formatMessage(t.keywordCount, { count: terms.length })}
              </p>
              {notice ? <p className="rmc-warning">{notice}</p> : null}
              {grouped.map(([key, label]) => {
                const items = terms.filter((term) => term.list === key);
                if (!items.length) return null;
                return (
                  <div key={key} className="rmc-group">
                    <h3 className="rmc-subhead">{label}</h3>
                    <ul className="rmc-terms">
                      {items.map((item) => {
                        const index = terms.indexOf(item);
                        return (
                          <li key={`${item.term}-${index}`} className="rmc-term is-matched" data-list={key}>
                            <span className="rmc-term-name">{item.term}</span>
                            <button
                              type="button"
                              className="rmc-remove"
                              aria-label={formatMessage(t.removeTerm, { term: item.term })}
                              onClick={() => removeTerm(index)}
                            >
                              ×
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
              <div className="rmc-add">
                <label htmlFor="jd-add" className="rmc-field-label">
                  {t.addTermLabel}
                </label>
                <div className="rmc-add-row">
                  <input
                    id="jd-add"
                    className="rmc-input"
                    type="text"
                    value={newTerm}
                    onChange={(e) => setNewTerm(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addTerm();
                      }
                    }}
                    placeholder={t.addTermPlaceholder}
                  />
                  <button type="button" className="rmc-secondary" onClick={addTerm}>
                    {t.addTerm}
                  </button>
                </div>
              </div>
              <div className="rmc-actions">
                <button type="button" className="rmc-secondary" onClick={copyList}>
                  {copied ? t.listCopied : t.copyList}
                </button>
                <button type="button" className="rmc-secondary" onClick={downloadList}>
                  {t.downloadList}
                </button>
              </div>
            </div>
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
        <div className="rmc-sample-grid">
          <div>
            <h3 className="rmc-sample-title">{t.sampleInput}</h3>
            <pre className="rmc-sample-text">{samplePosting}</pre>
          </div>
          <div>
            <h3 className="rmc-sample-title">{t.sampleOutput}</h3>
            {grouped.map(([key, label]) => {
              const items = sampleTerms.filter((term) => term.list === key);
              if (!items.length) return null;
              return (
                <p key={key}>
                  <strong>{label}:</strong> {items.map((term) => term.term).join(", ")}
                </p>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
