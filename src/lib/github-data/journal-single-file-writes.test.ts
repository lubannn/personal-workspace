import { describe, expect, it, vi } from "vitest";
import { GitHubConflictError, GitHubContentsAdapter, GitHubDataError } from "./github-contents";
import { createJournalEntryData, parseJournalEntryRecord, resolveJournalCreateDate } from "./journal-entries";
import { createWorkspaceRecord, recordPath, setWorkspaceRecordDeleted } from "./protocol";
import { createJournalEntrySingleFile, createPastedJournalEntriesSingleFile, updateJournalEntrySingleFile } from "./journal-single-file-writes";
import { journalDisplaySegments } from "./journal-display";
import { journalDateFromPath, journalMonthFileCandidates, recentJournalFileCandidates } from "./journal-archive-catalog";

const timestamp = "2026-10-02T01:00:00.000Z";
const id = "journal_entry_20261002_20261002010000000_abcdef";
const path = recordPath("journal_entry", id);
const current = createWorkspaceRecord({ entityType: "journal_entry", id, ownerId: "owner_1", timestamp,
  data: createJournalEntryData({ journalDate: "2026-10-02", timezone: "Asia/Shanghai", bodyMarkdown: "原文", timestamp, currentRevisionId: "old_revision" }),
});

describe("pasted journal batch saving", () => {
  const fields = { ownerId: "owner_1", requestId: `20261002010000000_${"a".repeat(32)}`, journalDate: "2026-10-02", timezone: "Asia/Shanghai", timestamp,
    entries: [{ localTime: "08:00", bodyMarkdown: "* 清晨记录。\n* 第二段。" }, { localTime: "00:00", bodyMarkdown: "* 午夜记录。" }] };
  const batchPath = recordPath("journal_entry", `journal_entry_20261002_${fields.requestId}`);
  function fakeWriter() {
    const readText = vi.fn();
    const writeText = vi.fn<GitHubContentsAdapter["writeText"]>().mockImplementation(async (input) => ({ path: input.path, blobSha: "batch-sha", commitSha: "commit-one" }));
    return { readText, writeText };
  }
  it("writes every copied timestamp with one PUT and no initial archive reads", async () => {
    const api = fakeWriter();
    const saved = await createPastedJournalEntriesSingleFile(api, fields);
    expect(api.writeText).toHaveBeenCalledTimes(1);
    expect(api.readText).not.toHaveBeenCalled();
    expect(saved.entry.data).toMatchObject({ journal_date: fields.journalDate, first_entry_at: timestamp });
    const catalog = [{ path: batchPath, type: "file" as const, name: batchPath.split("/").at(-1)!, blobSha: "batch-sha", sizeBytes: 1 }];
    expect(journalDateFromPath(batchPath)).toBe(fields.journalDate);
    expect(journalMonthFileCandidates(catalog, "2026-10")).toHaveLength(1);
    expect(journalMonthFileCandidates(catalog, "2026-09")).toHaveLength(0);
    expect(recentJournalFileCandidates(catalog)).toEqual(catalog);
    expect(journalDisplaySegments(saved.entry.data.body_markdown)).toEqual([
      { time: "08:00", body: fields.entries[0].bodyMarkdown }, { time: "00:00", body: fields.entries[1].bodyMarkdown },
    ]);
  });
  it("keeps yesterday's selected date and publication times when saved after midnight", async () => {
    const api = fakeWriter();
    const saved = await createPastedJournalEntriesSingleFile(api, { ...fields, timestamp: "2026-10-02T16:00:00Z" });
    expect(saved.entry.data).toMatchObject({ journal_date: "2026-10-02", first_entry_at: "2026-10-02T16:00:00Z" });
    expect(saved.file.path).toBe(batchPath);
    expect(journalDisplaySegments(saved.entry.data.body_markdown).map((segment) => segment.time)).toEqual(["08:00", "00:00"]);
    expect(api.writeText).toHaveBeenCalledTimes(1);
    expect(api.readText).not.toHaveBeenCalled();
  });
  it.each([
    ["2026-12-31", "2026-12-31T16:10:00Z"],
    ["2028-02-29", "2028-02-29T16:10:00Z"],
  ])("uses yesterday's date in calendar filenames and segment instants across %s", async (journalDate, savedAt) => {
    const api = fakeWriter();
    const saved = await createPastedJournalEntriesSingleFile(api, { ...fields, journalDate, timestamp: savedAt });
    expect(journalDateFromPath(saved.file.path)).toBe(journalDate);
    expect(saved.entry.data.journal_date).toBe(journalDate);
    expect(saved.entry.data.body_markdown).toContain("## 08:00");
    expect(api.writeText).toHaveBeenCalledTimes(1);
  });
  it("rejects dates outside today/yesterday and invalid source fields before network writes", async () => {
    const api = fakeWriter();
    await expect(createPastedJournalEntriesSingleFile(api, { ...fields, timestamp: "2026-10-03T16:00:00Z" })).rejects.toThrow("PASTED_JOURNAL_DATE_CHANGED");
    await expect(createPastedJournalEntriesSingleFile(api, { ...fields, journalDate: "2026-10-03" })).rejects.toThrow("PASTED_JOURNAL_DATE_CHANGED");
    await expect(createPastedJournalEntriesSingleFile(api, { ...fields, requestId: "../bad" })).rejects.toThrow();
    await expect(createPastedJournalEntriesSingleFile(api, { ...fields, entries: [{ localTime: "25:00", bodyMarkdown: "正文" }] })).rejects.toThrow();
    expect(api.writeText).not.toHaveBeenCalled();
    expect(api.readText).not.toHaveBeenCalled();
  });
  it("verifies the same saved file after a lost response or a retry collision", async () => {
    const api = fakeWriter();
    const first = await createPastedJournalEntriesSingleFile(api, fields);
    api.readText.mockResolvedValue({ path: batchPath, blobSha: "batch-sha", text: JSON.stringify(first.entry), sizeBytes: 1 });
    for (const error of [new GitHubDataError("lost", 0, "GITHUB_TRANSPORT_ERROR"), new GitHubConflictError()]) {
      api.writeText.mockRejectedValueOnce(error);
      const result = await createPastedJournalEntriesSingleFile(api, { ...fields, timestamp: "2026-10-02T16:00:00Z" });
      expect(result.entry).toEqual(first.entry);
      expect(api.readText).toHaveBeenLastCalledWith(batchPath);
    }
    expect(api.writeText.mock.calls.every((call) => call.length === 1 && call[0].path === batchPath)).toBe(true);
  });
  it("preserves conflicts and auth failures instead of accepting a different saved batch", async () => {
    const api = fakeWriter();
    const first = await createPastedJournalEntriesSingleFile(api, fields);
    api.readText.mockResolvedValue({ path: batchPath, blobSha: "other-sha", text: JSON.stringify(first.entry), sizeBytes: 1 });
    api.writeText.mockRejectedValueOnce(new GitHubConflictError());
    await expect(createPastedJournalEntriesSingleFile(api, { ...fields, entries: [{ localTime: "10:00", bodyMarkdown: "另一份内容" }] })).rejects.toBeInstanceOf(GitHubConflictError);
    api.readText.mockClear();
    api.writeText.mockRejectedValueOnce(new GitHubDataError("expired", 401, "GITHUB_UNAUTHORIZED"));
    await expect(createPastedJournalEntriesSingleFile(api, fields)).rejects.toMatchObject({ code: "GITHUB_UNAUTHORIZED" });
    expect(api.readText).not.toHaveBeenCalled();
  });
});
const createInput = { ownerId: "owner_1", id, journalDate: "2026-10-02", todayDate: "2026-10-02", timezone: "Asia/Shanghai", bodyMarkdown: "正文", timestamp };
const editInput = { ownerId: "owner_1", current, path, expectedBlobSha: "old-sha", todayDate: "2026-10-02", bodyMarkdown: "修改后的正文", timestamp: "2026-10-02T02:00:00.000Z" };

function adapter(status = 201) {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(status === 201
    ? { content: { path, sha: "new-sha" }, commit: { sha: "commit-one" } }
    : { message: "conflict" }), { status, headers: { "Content-Type": "application/json" } }));
  return { api: new GitHubContentsAdapter({ owner: "owner", repository: "private-data", token: "test", branch: "main" }, fetcher), fetcher };
}

describe("single-file journal saving", () => {
  it("writes the resolved midnight date and original timestamp in a single PUT", async () => {
    const { api, fetcher } = adapter();
    const timestamp = "2026-10-04T16:00:22.631Z";
    const dates = resolveJournalCreateDate({ journalDate: "2026-10-04", dateChoice: "today", timezone: "Asia/Shanghai", timestamp });
    const saved = await createJournalEntrySingleFile(api, { ...createInput, ...dates, timestamp });
    expect(saved.entry.data).toMatchObject({ journal_date: "2026-10-05", first_entry_at: timestamp });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[1]?.method).toBe("PUT");
  });
  it("creates date, time and body with exactly one PUT, with no archive or revision requests", async () => {
    const { api, fetcher } = adapter();
    const saved = await createJournalEntrySingleFile(api, createInput);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toContain(`/contents/${path}`);
    expect(fetcher.mock.calls[0]?.[1]?.method).toBe("PUT");
    const body = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
    expect(body.sha).toBeUndefined();
    expect(saved.entry.data).toMatchObject({ journal_date: "2026-10-02", first_entry_at: timestamp, body_markdown: "正文", current_revision_id: null });
    expect(saved.file.commitSha).toBe("commit-one");
  });

  it("edits only this file using its SHA and preserves the date and first submission time", async () => {
    const { api, fetcher } = adapter();
    const saved = await updateJournalEntrySingleFile(api, editInput);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
    expect(body.sha).toBe("old-sha");
    expect(saved.entry.version).toBe(2);
    expect(saved.entry.data).toMatchObject({ journal_date: current.data.journal_date, first_entry_at: timestamp, last_entry_at: editInput.timestamp, body_markdown: editInput.bodyMarkdown, current_revision_id: null });
    expect(current.data.current_revision_id).toBe("old_revision");
    expect(parseJournalEntryRecord(JSON.stringify(saved.entry))).toEqual(saved.entry);
  });

  it("rejects concurrent changes without retries or overwriting another device's diary", async () => {
    const { api, fetcher } = adapter(409);
    await expect(updateJournalEntrySingleFile(api, editInput)).rejects.toBeInstanceOf(GitHubConflictError);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("rejects creation collisions without overwriting or retrying", async () => {
    const { api, fetcher } = adapter(422);
    await expect(createJournalEntrySingleFile(api, createInput)).rejects.toBeInstanceOf(GitHubConflictError);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("enforces today/yesterday and valid content before any network write", async () => {
    const { api, fetcher } = adapter();
    for (const journalDate of ["2026-09-30", "2026-10-03"]) {
      await expect(createJournalEntrySingleFile(api, { ...createInput, journalDate })).rejects.toThrow("JOURNAL_DATE_NOT_WRITABLE");
    }
    await expect(createJournalEntrySingleFile(api, { ...createInput, bodyMarkdown: " " })).rejects.toThrow();
    await expect(updateJournalEntrySingleFile(api, { ...editInput, todayDate: "2026-10-04" })).rejects.toThrow("JOURNAL_DATE_NOT_WRITABLE");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects wrong owners, paths, missing SHAs and deleted records without network requests", async () => {
    const { api, fetcher } = adapter();
    await expect(updateJournalEntrySingleFile(api, { ...editInput, ownerId: "other_owner" })).rejects.toThrow("JOURNAL_OWNER_MISMATCH");
    await expect(updateJournalEntrySingleFile(api, { ...editInput, path: "data/journal-entries/other.json" })).rejects.toThrow("JOURNAL_ENTRY_PATH_MISMATCH");
    await expect(updateJournalEntrySingleFile(api, { ...editInput, expectedBlobSha: "" })).rejects.toThrow("JOURNAL_EXPECTED_BLOB_REQUIRED");
    await expect(updateJournalEntrySingleFile(api, { ...editInput, current: setWorkspaceRecordDeleted(current, editInput.timestamp, editInput.timestamp) })).rejects.toThrow("JOURNAL_ENTRY_NOT_ACTIVE");
    expect(fetcher).not.toHaveBeenCalled();
  });
});
