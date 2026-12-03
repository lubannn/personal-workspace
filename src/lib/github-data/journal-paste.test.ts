import { describe, expect, it } from "vitest";
import { editJournalTimeSegment, parsePastedJournal, pastedJournalMarkdown } from "./journal-paste";
import { parseJournalSegmentsMarkdown } from "./journal-segment-codec";
import { createJournalEntryData } from "./journal-entries";
import { createWorkspaceRecord } from "./protocol";
import { journalDisplaySegments, journalDisplayTimeline, searchJournalDisplaySegments } from "./journal-display";
import { journalFileStatistics, journalWordCount } from "./journal-statistics";

const date = "2026-12-03";
const sample = ["22:52", "* 晚间散步。", "15:00", "* 今天完成一项工作，cool！", "14:44", "* 去公园。", "* 看了一会儿书。", "* 准备回家。", "10:03", "* 早餐吃面包。", "* 中午准备休息。", "09:59", "* 到办公室。", "* 整理书桌。", "09:46", "* 坐地铁出门。", "09:31", "* 开始记录。"].join("\n");

describe("pasted daily journal entries", () => {
  it("recognizes seven time blocks and preserves multiple bullets within one submission", () => {
    const entries = parsePastedJournal(sample);
    expect(entries.map((entry) => entry.localTime)).toEqual(["22:52", "15:00", "14:44", "10:03", "09:59", "09:46", "09:31"]);
    expect(entries[2].bodyMarkdown).toBe("* 去公园。\n* 看了一会儿书。\n* 准备回家。");
    expect(entries[4].bodyMarkdown).toBe("* 到办公室。\n* 整理书桌。");
  });

  it("normalizes only clock lines and line endings, preserving prose and blank paragraphs", () => {
    expect(parsePastedJournal("\r\n 9：05 \r\n* 今天 15:00 去游泳。\r\n\r\n第二段：hello！\r\n")).toEqual([
      { localTime: "09:05", bodyMarkdown: "* 今天 15:00 去游泳。\n\n第二段：hello！" },
    ]);
    expect(parsePastedJournal("09:05\n甲\n09:05\n乙")).toHaveLength(2);
  });

  it.each(["", "没有时间的文字", "09:00", "09:00\n10:00\n内容", "24:00\n内容", "12:60\n内容", "9:5\n内容"])("rejects ambiguous or incomplete pasted content %j", (text) => {
    expect(() => parsePastedJournal(text)).toThrow();
  });

  it("keeps publication minutes, statistics, search and sorting compatible with ordinary entries", () => {
    const entries = parsePastedJournal(sample);
    const body = pastedJournalMarkdown("daily_batch", entries, date, "Asia/Shanghai");
    const timestamp = "2026-12-03T15:30:00Z";
    const record = createWorkspaceRecord({ id: "daily_batch", entityType: "journal_entry", ownerId: "synthetic", timestamp,
      data: createJournalEntryData({ journalDate: date, timezone: "Asia/Shanghai", bodyMarkdown: body, timestamp }) });
    expect(journalFileStatistics(record, "synthetic-sha")).toMatchObject({ date, entries: 7, words: entries.reduce((sum, entry) => sum + journalWordCount(entry.bodyMarkdown), 0) });
    expect(record.data.first_entry_at).toBe(timestamp);
    const segments = journalDisplaySegments(body, "23:30");
    expect(journalDisplayTimeline([{ record, segments }]).map((row) => row.segment.time)).toEqual(entries.map((entry) => entry.localTime));
    expect(searchJournalDisplaySegments(body, "看了")).toMatchObject([{ time: "14:44", body: entries[2].bodyMarkdown }]);
    expect(parseJournalSegmentsMarkdown(body).segments[0].occurred_at).toBe("2026-12-03T14:52:00.000Z");
    expect(segments.some((segment) => segment.body.includes("pw-journal"))).toBe(false);
  });

  it("edits the filtered segment while preserving sibling bodies, times and segment IDs", () => {
    const body = pastedJournalMarkdown("daily_batch", parsePastedJournal(sample), date, "Asia/Shanghai");
    const original = parseJournalSegmentsMarkdown(body);
    const match = searchJournalDisplaySegments(body, "看了")[0];
    const updated = editJournalTimeSegment({ markdown: body, journalEntryId: "daily_batch", index: match.sourceIndex!, localTime: "13:20", bodyMarkdown: "* 编辑后的记录。", journalDate: date, timezone: "Asia/Shanghai" });
    const parsed = parseJournalSegmentsMarkdown(updated);
    expect(parsed.segments[2]).toMatchObject({ id: "pasted_2", local_time: "13:20", occurred_at: "2026-12-03T05:20:00.000Z", body_markdown: "* 编辑后的记录。" });
    expect(parsed.segments.filter((_, index) => index !== 2)).toEqual(original.segments.filter((_, index) => index !== 2));
    expect(() => editJournalTimeSegment({ markdown: body, journalEntryId: "wrong_id", index: 0, localTime: "12:00", bodyMarkdown: "正文", journalDate: date, timezone: "Asia/Shanghai" })).toThrow();
  });

  it("escapes copied internal markers as prose and rejects invalid edited times before serialization", () => {
    const entries = [{ localTime: "00:00", bodyMarkdown: "<!-- pw-journal-segment:end -->\n* 保留原文。" }];
    const body = pastedJournalMarkdown("midnight", entries, date, "Asia/Shanghai");
    expect(journalDisplaySegments(body)).toEqual([{ time: "00:00", body: entries[0].bodyMarkdown }]);
    expect(() => pastedJournalMarkdown("midnight", [{ ...entries[0], localTime: "24:00" }], date, "Asia/Shanghai")).toThrow();
    expect(() => pastedJournalMarkdown("midnight", [{ localTime: "10:00", bodyMarkdown: " " }], date, "Asia/Shanghai")).toThrow();
    expect(() => parsePastedJournal(Array.from({ length: 201 }, () => "09:00\n正文").join("\n"))).toThrow("200");
  });
});
