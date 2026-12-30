import { GitHubContentsAdapter, GitHubDataError } from "./github-contents";
import { createWorkspaceRecord, recordPath, serializeRecord, setWorkspaceRecordDeleted, updateWorkspaceRecord } from "./protocol";
import { createTrainingPlanData, parseTrainingPlanRecord, type TrainingPlanData, type TrainingPlanRecord } from "./training-plans";

export type SyncedTrainingPlan = { record: TrainingPlanRecord; path: string; blobSha: string };

export async function readTrainingPlans(adapter: GitHubContentsAdapter, ownerId: string): Promise<SyncedTrainingPlan[]> {
  let items;
  try { items = await adapter.listDirectory("data/training-plans"); }
  catch (error) {
    if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return [];
    throw error;
  }
  const candidates = items.filter(item => item.type === "file" && item.name.endsWith(".json"));
  const files: SyncedTrainingPlan[] = [];
  for (let i = 0; i < candidates.length; i += 6) {
    files.push(...await Promise.all(candidates.slice(i, i + 6).map(async item => {
      const file = await adapter.readText(item.path);
      const record = parseTrainingPlanRecord(file.text);
      if (record.owner_id !== ownerId || recordPath("training_plan", record.id) !== item.path || file.blobSha !== item.blobSha) throw new Error("TRAINING_PLAN_SNAPSHOT_CHANGED");
      return { record, path: file.path, blobSha: file.blobSha };
    })));
  }
  return files;
}

export type TrainingPlanMutation =
  | { kind: "save"; data: TrainingPlanData; current?: SyncedTrainingPlan; id?: string; timestamp?: string }
  | { kind: "delete" | "restore"; current: SyncedTrainingPlan; timestamp?: string };

export async function writeTrainingPlan(adapter: GitHubContentsAdapter, ownerId: string, input: TrainingPlanMutation): Promise<SyncedTrainingPlan> {
  const current = input.current;
  if (current && (current.record.entity_type !== "training_plan" || current.record.owner_id !== ownerId || current.path !== recordPath("training_plan", current.record.id))) throw new Error("INVALID_TRAINING_PLAN");
  const timestamp = input.timestamp ?? new Date().toISOString();
  if (Number.isNaN(Date.parse(timestamp))) throw new Error("INVALID_TRAINING_PLAN");
  const record = input.kind === "save"
    ? current
      ? updateWorkspaceRecord(current.record, { ...current.record.data, ...createTrainingPlanData(input.data) }, timestamp)
      : createWorkspaceRecord({ entityType: "training_plan", id: input.id ?? `training_plan_${crypto.randomUUID()}`, ownerId, data: createTrainingPlanData(input.data), timestamp })
    : setWorkspaceRecordDeleted(current!.record, input.kind === "delete" ? timestamp : null, timestamp);
  if (input.kind === "save" && current && current.record.deleted_at !== null) throw new Error("INVALID_TRAINING_PLAN");
  const path = recordPath("training_plan", record.id);
  const text = serializeRecord(record);
  try {
    const result = await adapter.writeText({ path, text, message: `workspace: ${input.kind} training plan`, expectedBlobSha: current?.blobSha });
    return { record, path, blobSha: result.blobSha };
  } catch (error) {
    // A response can be lost after GitHub commits. A retry uses the same ID and
    // timestamp; acknowledge only an exact match, never overwrite newer text.
    try {
      const remote = await adapter.readText(path);
      if (remote.text === text) return { record, path, blobSha: remote.blobSha };
    } catch { /* Preserve the original write failure. */ }
    throw error;
  }
}
