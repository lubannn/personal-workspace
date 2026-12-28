import { GitHubDataError, type GitHubContentsAdapter, type GitHubDirectoryItem, type GitHubStoredFile } from "./github-contents";
import { createWorkspaceRecord, parseRecord, recordPath, serializeRecord, updateWorkspaceRecord, type WorkspaceRecord } from "./protocol";

export const WORKOUT_LOCATION_LIMIT = 120;
export const WORKOUT_NOTE_LIMIT = 2000;
export type WorkoutNoteFields = { location: string; body: string };
export type WorkoutNoteRecord = WorkspaceRecord<WorkoutNoteFields & { workout_id: string }>;
export type SyncedWorkoutNote = { record: WorkoutNoteRecord; blobSha: string };

export function workoutNoteId(workoutId: string) {
  // The canonical ID survives corrections to time, type, distance etc.
  return `note_${workoutId}`;
}

export function workoutNotePath(workoutId: string) {
  return recordPath("workout_note", workoutNoteId(workoutId));
}

function validDate(value: unknown) {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

export function parseWorkoutNoteRecord(text: string): WorkoutNoteRecord {
  const record = parseRecord(text);
  const { workout_id, location, body } = record.data;
  if (record.entity_type !== "workout_note" || !Number.isSafeInteger(record.version)
    || !validDate(record.created_at) || !validDate(record.updated_at)
    || (record.deleted_at !== null && !validDate(record.deleted_at))
    || Object.keys(record.data).sort().join(",") !== "body,location,workout_id"
    || typeof workout_id !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,122}$/u.test(workout_id)
    || record.id !== workoutNoteId(workout_id)
    || typeof location !== "string" || location.length > WORKOUT_LOCATION_LIMIT || /[\r\n]/u.test(location)
    || typeof body !== "string" || body.length > WORKOUT_NOTE_LIMIT
    || (record.deleted_at === null ? !location.trim() && !body.trim() : location !== "" || body !== "")) {
    throw new Error("INVALID_WORKOUT_NOTE");
  }
  return record as WorkoutNoteRecord;
}

function checkedNote(file: GitHubStoredFile, ownerId: string, workoutId: string): SyncedWorkoutNote {
  const record = parseWorkoutNoteRecord(file.text);
  if (record.owner_id !== ownerId || record.data.workout_id !== workoutId
    || file.path !== workoutNotePath(workoutId) || !file.blobSha) throw new Error("INVALID_WORKOUT_NOTE");
  return { record, blobSha: file.blobSha };
}

/** Only fetch the visible month's existing notes. Missing paths need no requests. */
export async function readWorkoutNotes(adapter: Pick<GitHubContentsAdapter, "readBlobTexts">, ownerId: string,
  catalog: ReadonlyMap<string, GitHubDirectoryItem>, workoutIds: readonly string[], signal: AbortSignal) {
  const requests = workoutIds.flatMap(id => {
    const item = catalog.get(workoutNotePath(id));
    return item ? [{ id, item }] : [];
  });
  const notes = new Map<string, SyncedWorkoutNote>();
  if (!requests.length) return notes;
  const files = await adapter.readBlobTexts(requests.map(r => r.item), () => !signal.aborted, signal);
  signal.throwIfAborted();
  if (files.length !== requests.length) throw new Error("INCOMPLETE_WORKOUT_NOTES");
  for (const [index, file] of files.entries()) {
    const { id, item } = requests[index];
    if (file.blobSha !== item.blobSha || file.path !== item.path) throw new Error("INVALID_WORKOUT_NOTE");
    notes.set(id, checkedNote(file, ownerId, id));
  }
  return notes;
}

export async function writeWorkoutNote(adapter: Pick<GitHubContentsAdapter, "writeText" | "readText">, ownerId: string,
  workoutId: string, fields: WorkoutNoteFields | null, current?: SyncedWorkoutNote): Promise<SyncedWorkoutNote> {
  if (current && (current.record.owner_id !== ownerId || current.record.data.workout_id !== workoutId
    || current.record.id !== workoutNoteId(workoutId) || !current.blobSha)) throw new Error("INVALID_WORKOUT_NOTE");
  if (fields === null && current?.record.deleted_at !== null) throw new Error("INVALID_WORKOUT_NOTE");
  const path = workoutNotePath(workoutId);
  const timestamp = new Date().toISOString();
  const data = { workout_id: workoutId, location: fields?.location.trim() ?? "", body: fields?.body.trim() ?? "" };
  // Keep a versioned tombstone without the note content. Re-adding uses its SHA.
  const record = current
    ? { ...updateWorkspaceRecord(current.record, data, timestamp), deleted_at: fields === null ? timestamp : null }
    : createWorkspaceRecord({ entityType: "workout_note", id: workoutNoteId(workoutId), ownerId, data, timestamp });
  const text = serializeRecord(record);
  parseWorkoutNoteRecord(text);
  try {
    const saved = await adapter.writeText({ path, text, expectedBlobSha: current?.blobSha,
      message: fields === null ? "health: remove workout note" : "health: save workout note" });
    return { record, blobSha: saved.blobSha };
  } catch (error) {
    // A lost response may follow a successful write. Never retry an overwrite
    // with a new SHA until the user has seen the updated content.
    let remote: SyncedWorkoutNote;
    try { remote = checkedNote(await adapter.readText(path), ownerId, workoutId); }
    catch { throw error; }
    if (remote.record.data.location === data.location && remote.record.data.body === data.body
      && (remote.record.deleted_at === null) === (fields !== null)) return remote;
    if (remote.blobSha !== current?.blobSha) throw new GitHubDataError("Workout note changed.", 409, "WORKOUT_NOTE_CHANGED");
    throw error;
  }
}
