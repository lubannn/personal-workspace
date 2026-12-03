import { localDateTimeToIso } from "./calendar-events";
import { createJournalSegmentSnapshot, parseJournalSegmentsMarkdown, renderJournalSegmentsMarkdown } from "./journal-segment-codec";

export type PastedJournalEntry = { localTime: string; bodyMarkdown: string };
export type PastedJournalFields = { journalDate: string; requestId: string; entries: PastedJournalEntry[] };
const MAX_ENTRIES = 200;
const MAX_TEXT_LENGTH = 2_000_000;

export function parsePastedJournal(text: string): PastedJournalEntry[] {
  if (text.length > MAX_TEXT_LENGTH) throw new Error("粘贴内容过长，请分次保存。");
  const entries: PastedJournalEntry[] = [];
  let localTime = "";
  let body: string[] = [];
  function finishEntry() {
    if (!localTime) return;
    const bodyMarkdown = body.join("\n").trim();
    if (!bodyMarkdown) throw new Error(`${localTime} 下方缺少正文，请补充后重新识别。`);
    entries.push({ localTime, bodyMarkdown });
    if (entries.length > MAX_ENTRIES) throw new Error("一次最多粘贴 200 条日记，请分次保存。");
  }
  for (const [index, line] of text.replace(/\r\n?/g, "\n").split("\n").entries()) {
    const time = line.trim().match(/^([01]?\d|2[0-3])[:：]([0-5]\d)$/u);
    if (time) {
      finishEntry();
      localTime = `${time[1].padStart(2, "0")}:${time[2]}`;
      body = [];
    } else {
      if (/^\d{1,2}[:：]\d{1,2}$/u.test(line.trim())) throw new Error(`第 ${index + 1} 行的时间无效，请使用 00:00—23:59。`);
      if (!localTime && line.trim()) throw new Error(`第 ${index + 1} 行还没有对应时间，请先单独写一行 HH:mm。`);
      body.push(line);
    }
  }
  finishEntry();
  if (!entries.length) throw new Error("请粘贴时间和正文，每个 HH:mm 时间单独占一行。");
  return entries;
}

export function pastedJournalMarkdown(id: string, entries: readonly PastedJournalEntry[], date: string, timezone: string) {
  if (!entries.length || entries.length > MAX_ENTRIES) throw new Error("INVALID_PASTED_JOURNAL_ENTRIES");
  const segments = entries.map((entry, index) => createJournalSegmentSnapshot({
    id: `pasted_${index}`, journalEntryId: id, localTime: entry.localTime,
    occurredAt: localDateTimeToIso(date, entry.localTime, timezone),
    bodyMarkdown: entry.bodyMarkdown, sortOrder: index,
  }));
  return renderJournalSegmentsMarkdown(id, segments);
}

export function editJournalTimeSegment(input: {
  markdown: string; journalEntryId: string; index: number; localTime: string;
  bodyMarkdown: string; journalDate: string; timezone: string;
}) {
  const parsed = parseJournalSegmentsMarkdown(input.markdown);
  if (parsed.journalEntryId !== input.journalEntryId || !Number.isInteger(input.index) || !parsed.segments[input.index]) {
    throw new Error("INVALID_JOURNAL_SEGMENT_DOCUMENT");
  }
  const segments = parsed.segments.map((segment, index) => {
    if (index !== input.index) return segment;
    const localTime = input.localTime || null;
    return createJournalSegmentSnapshot({
      ...segment, journalEntryId: input.journalEntryId, localTime,
      occurredAt: localTime === segment.local_time ? segment.occurred_at : localTime ? localDateTimeToIso(input.journalDate, localTime, input.timezone) : null,
      bodyMarkdown: input.bodyMarkdown, sortOrder: segment.sort_order, sourceRef: segment.source_ref,
    });
  });
  return renderJournalSegmentsMarkdown(input.journalEntryId, segments);
}
