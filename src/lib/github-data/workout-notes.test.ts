import { describe, expect, it, vi } from "vitest";
import { GitHubConflictError, type GitHubContentsAdapter, type GitHubDirectoryItem } from "./github-contents";
import { serializeRecord } from "./protocol";
import { readWorkoutNotes, writeWorkoutNote, workoutNotePath, type SyncedWorkoutNote } from "./workout-notes";

const owner = "github_test";
const id = "workout_run";
const path = workoutNotePath(id);
const location = { location: "滨江公园", body: "" };
const text = { location: "", body: "间歇跑\n最后一圈放慢" };

function writer() {
  let version = 0;
  return {
    writeText: vi.fn<GitHubContentsAdapter["writeText"]>(async input => ({
      path: input.path, blobSha: String(++version), commitSha: "commit",
    })),
    readText: vi.fn<GitHubContentsAdapter["readText"]>(),
  };
}

function stored(note: SyncedWorkoutNote) {
  const content = serializeRecord(note.record);
  return { text: content, path, blobSha: note.blobSha, sizeBytes: new TextEncoder().encode(content).length };
}

describe("workout notes", () => {
  it("keeps location-only and multiline notes independent of the workout and versions deletion and re-add", async () => {
    const adapter = writer();
    const first = await writeWorkoutNote(adapter, owner, id, { ...location, location: " 滨江公园 " });
    const edited = await writeWorkoutNote(adapter, owner, id, text, first);
    const removed = await writeWorkoutNote(adapter, owner, id, null, edited);
    const added = await writeWorkoutNote(adapter, owner, id, location, removed);
    expect(first.record.data).toEqual({ ...location, workout_id: id });
    expect(edited.record.data).toEqual({ ...text, workout_id: id });
    expect(removed.record.deleted_at).toBeTruthy();
    expect(removed.record.data).toEqual({ workout_id: id, location: "", body: "" });
    expect(added.record).toMatchObject({ version: 4, deleted_at: null, created_at: first.record.created_at, data: location });
    expect(adapter.writeText.mock.calls.map(([input]) => input.expectedBlobSha)).toEqual([undefined, "1", "2", "3"]);
    for (const [input] of adapter.writeText.mock.calls) {
      expect(input.path).toBe("data/workout-notes/note_workout_run.json");
      expect(input.message).not.toMatch(/滨江公园|间歇跑/);
    }
  });

  it("rejects blank, oversized and mismatched notes before writing", async () => {
    const adapter = writer();
    const first = await writeWorkoutNote(adapter, owner, id, location);
    await expect(writeWorkoutNote(adapter, owner, id, { location: " ", body: "\n" })).rejects.toThrow();
    await expect(writeWorkoutNote(adapter, owner, id, { ...text, body: "x".repeat(2001) })).rejects.toThrow();
    await expect(writeWorkoutNote(adapter, owner, id, { ...location, location: "x".repeat(121) })).rejects.toThrow();
    await expect(writeWorkoutNote(adapter, owner, "workout_ride", text, first)).rejects.toThrow();
    await expect(writeWorkoutNote(adapter, "other", id, null, first)).rejects.toThrow();
    expect(adapter.writeText).toHaveBeenCalledTimes(1);
  });

  it("only reads existing notes for the requested workouts and checks the owner and file version", async () => {
    const note = await writeWorkoutNote(writer(), owner, id, text);
    const file = stored(note);
    const item: GitHubDirectoryItem = { type: "file", path, name: "note_workout_run.json", blobSha: file.blobSha, sizeBytes: file.sizeBytes };
    const other = workoutNotePath("workout_ride");
    const catalog = new Map([[path, item], [other, { ...item, path: other }]]);
    const adapter = { readBlobTexts: vi.fn<GitHubContentsAdapter["readBlobTexts"]>().mockResolvedValue([file]) };
    const signal = new AbortController().signal;
    expect((await readWorkoutNotes(adapter, owner, catalog, ["walk"], signal)).size).toBe(0);
    expect(adapter.readBlobTexts).not.toHaveBeenCalled();
    const notes = await readWorkoutNotes(adapter, owner, catalog, [id, "walk"], signal);
    expect(adapter.readBlobTexts.mock.calls[0][0]).toEqual([item]);
    expect(notes.get(id)).toEqual(note);
    await expect(readWorkoutNotes(adapter, "other", catalog, [id], signal)).rejects.toThrow();
    adapter.readBlobTexts.mockResolvedValueOnce([{ ...file, blobSha: "wrong" }]);
    await expect(readWorkoutNotes(adapter, owner, catalog, [id], signal)).rejects.toThrow();
  });

  it("recognizes a lost write response and never overwrites another device's changes", async () => {
    const adapter = writer();
    const original = await writeWorkoutNote(adapter, owner, id, location);
    const updated = await writeWorkoutNote(adapter, owner, id, text, original);
    adapter.readText.mockResolvedValue(stored(updated));
    adapter.writeText.mockRejectedValue(new GitHubConflictError());
    await expect(writeWorkoutNote(adapter, owner, id, text, original)).resolves.toEqual(updated);
    await expect(writeWorkoutNote(adapter, owner, id, null, original)).rejects.toMatchObject({ code: "WORKOUT_NOTE_CHANGED" });
    expect(adapter.writeText).toHaveBeenCalledTimes(4);
  });
});
