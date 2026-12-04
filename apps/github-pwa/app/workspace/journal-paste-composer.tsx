"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { parsePastedJournal, type PastedJournalFields } from "../../../../src/lib/github-data/journal-paste";
import { canWriteJournalDate, previousJournalDate, type JournalDateChoice } from "../../../../src/lib/github-data/journal-entries";

type Props = {
  open: boolean;
  todayDate: string;
  dateChoice: JournalDateChoice;
  onDateChoice: (choice: JournalDateChoice) => void;
  disabled: boolean;
  onSave: (fields: PastedJournalFields) => Promise<boolean>;
  onClose: () => void;
};

export function JournalPasteComposer({ open, todayDate, dateChoice, onDateChoice, disabled, onSave, onClose }: Props) {
  const [source, setSource] = useState("");
  const [preview, setPreview] = useState<PastedJournalFields | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const sourceRef = useRef<HTMLTextAreaElement>(null);
  const reviewRef = useRef<HTMLElement>(null);
  const locked = disabled || saving;
  const selectedDate = dateChoice === "yesterday" && todayDate ? previousJournalDate(todayDate) : todayDate;
  const dateChanged = preview !== null && !canWriteJournalDate(preview.journalDate, todayDate);
  const reviewing = preview !== null;

  useEffect(() => {
    if (open) (reviewing ? reviewRef.current : sourceRef.current)?.focus();
  }, [open, reviewing]);

  function recognize(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked || !todayDate) return;
    try {
      const entries = parsePastedJournal(source);
      const requestId = `${new Date().toISOString().replaceAll(/\D/g, "").slice(0, 17)}_${crypto.randomUUID().replaceAll("-", "")}`;
      setPreview({ journalDate: selectedDate, requestId, entries });
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "未能识别，请检查时间行和正文。");
    }
  }

  function changeEntry(index: number, field: "localTime" | "bodyMarkdown", value: string) {
    setPreview((current) => current ? { ...current, entries: current.entries.map((entry, position) => position === index ? { ...entry, [field]: value } : entry) } : current);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked || submitting.current || !preview || dateChanged) return;
    if (preview.entries.some((entry) => !/^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(entry.localTime) || !entry.bodyMarkdown.trim())) {
      setError("请为每条日记填写有效时间和正文。");
      return;
    }
    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      if (await onSave(preview)) {
        setSource("");
        setPreview(null);
        onClose();
      } else {
        setError("保存尚未确认，内容已保留。可以重试，也可以先刷新日记核对。");
      }
    } catch {
      setError("保存尚未确认，内容已保留。可以重试，也可以先刷新日记核对。");
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return <section className="journal-paste-panel" hidden={!open} aria-labelledby="journal-paste-title">
    <header className="journal-paste-heading">
      <div><h3 id="journal-paste-title">粘贴日记</h3><p>{preview?.journalDate ?? selectedDate} · 每个时间段记为一条日记</p></div>
      <button type="button" className="secondary-button" disabled={locked} onClick={onClose}>返回手写</button>
    </header>
    {preview ? <form onSubmit={save}>
      <div className="journal-paste-review-heading"><strong ref={reviewRef} tabIndex={-1}>已识别 {preview.entries.length} 条，请核对时间和正文</strong><button type="button" className="secondary-button" disabled={locked} onClick={() => { setPreview(null); setError(""); }}>修改粘贴内容</button></div>
      <ol className="journal-paste-preview">{preview.entries.map((entry, index) => <li key={index}>
        <label>第 {index + 1} 条时间<input type="text" placeholder="HH:mm" maxLength={5} pattern="([01][0-9]|2[0-3]):[0-5][0-9]" value={entry.localTime} onChange={(event) => changeEntry(index, "localTime", event.target.value)} disabled={locked} required /></label>
        <label>第 {index + 1} 条正文<textarea value={entry.bodyMarkdown} onChange={(event) => changeEntry(index, "bodyMarkdown", event.target.value)} disabled={locked} maxLength={2_000_000} required /></label>
      </li>)}</ol>
      {dateChanged ? <p className="journal-form-warning" role="alert">所选日期已超出今天或昨天，请点击“修改粘贴内容”后重新选择日期并预览。</p> : null}
      <div className="journal-paste-footer"><span>保存后按发布时间倒序显示。</span><button className="primary-button" type="submit" disabled={locked || dateChanged}>{saving ? "保存中…" : `确认保存 ${preview.entries.length} 条到 ${preview.journalDate}`}</button></div>
    </form> : <form onSubmit={recognize}>
      <label className="journal-paste-date">写入日期<select value={dateChoice} onChange={(event) => onDateChoice(event.target.value === "yesterday" ? "yesterday" : "today")} disabled={locked || !todayDate}>
        <option value="today">今天 · {todayDate}</option>
        {todayDate ? <option value="yesterday">昨天 · {previousJournalDate(todayDate)}</option> : null}
      </select></label>
      <label className="journal-body">时间与正文<textarea ref={sourceRef} value={source} onChange={(event) => setSource(event.target.value)} placeholder={"09:21\n* 今天去散步了。\n\n08:05\n* 早餐吃了面包。\n* 准备开始工作。"} maxLength={2_000_000} disabled={locked} /></label>
      <div className="journal-paste-footer"><span>时间单独一行，例如 09:21。下方多段文字会保留在同一条里。</span><button className="primary-button" type="submit" disabled={locked || !source.trim() || !todayDate}>识别并预览</button></div>
    </form>}
    {error ? <p className="journal-form-warning" role="alert">{error}</p> : null}
  </section>;
}
