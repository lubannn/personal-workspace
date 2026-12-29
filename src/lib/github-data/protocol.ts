export const GITHUB_DATA_SCHEMA_VERSION = 1 as const;

export type EntityType =
  | "training_plan"
  | "notice"
  | "travel_visit"
  | "capture"
  | "task"
  | "time_entry"
  | "project"
  | "project_phase"
  | "milestone"
  | "project_note"
  | "project_file_reference"
  | "activity_event"
  | "calendar_event"
  | "report_draft"
  | "journal_entry"
  | "journal_segment"
  | "journal_revision"
  | "journal_import_checkpoint"
  | "obsidian_document"
  | "sync_conflict"
  | "coros_sync_conflict"
  | "coros_sync_index"
  | "learning_area"
  | "learning_goal"
  | "learning_activity"
  | "learning_resource"
  | "habit_rule"
  | "habit_check_in"
  | "health_staging_record"
  | "health_metric"
  | "sleep_session"
  | "workout"
  | "workout_note"
  | "journal"
  | "learning"
  | "habit"
  | "health";

export type WorkspaceRecord<TData extends Record<string, unknown> = Record<string, unknown>> = {
  schema_version: typeof GITHUB_DATA_SCHEMA_VERSION;
  entity_type: EntityType;
  id: string;
  owner_id: string;
  version: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  data: TData;
};

const ENTITY_DIRECTORIES: Record<Exclude<EntityType, "journal">, string> = {
  training_plan: "training-plans",
  notice: "notices",
  travel_visit: "travel-visits",
  capture: "captures",
  task: "tasks",
  time_entry: "time-entries",
  project: "projects",
  project_phase: "project-phases",
  milestone: "milestones",
  project_note: "project-notes",
  project_file_reference: "project-file-references",
  activity_event: "activity-events",
  calendar_event: "calendar-events",
  report_draft: "report-drafts",
  journal_entry: "journal-entries",
  journal_segment: "journal-segments",
  journal_revision: "journal-revisions",
  journal_import_checkpoint: "journal-import-checkpoints",
  obsidian_document: "obsidian-documents",
  sync_conflict: "sync-conflicts",
  coros_sync_conflict: "coros-sync-conflicts",
  coros_sync_index: "coros-sync-index",
  learning_area: "learning-areas",
  learning_goal: "learning-goals",
  learning_activity: "learning-activities",
  learning_resource: "learning-resources",
  habit_rule: "habit-rules",
  habit_check_in: "habit-check-ins",
  health_staging_record: "health-staging-records",
  health_metric: "health-metrics",
  sleep_session: "sleep-sessions",
  workout: "workouts",
  workout_note: "workout-notes",
  learning: "learning",
  habit: "habits",
  health: "health",
};

function assertStableId(value: string) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(value)) throw new Error("INVALID_RECORD_ID");
}

export function recordPath(entityType: EntityType, id: string, localDate?: string) {
  assertStableId(id);
  if (entityType === "journal") {
    if (!localDate || !/^\d{4}-\d{2}-\d{2}$/.test(localDate)) throw new Error("INVALID_JOURNAL_DATE");
    return `journal/${localDate.slice(0, 4)}/${id}.md`;
  }
  return `data/${ENTITY_DIRECTORIES[entityType]}/${id}.json`;
}

export function createWorkspaceRecord<TData extends Record<string, unknown>>(input: {
  entityType: EntityType;
  id: string;
  ownerId: string;
  data: TData;
  timestamp?: string;
}): WorkspaceRecord<TData> {
  assertStableId(input.id);
  assertStableId(input.ownerId);
  const timestamp = input.timestamp ?? new Date().toISOString();
  return {
    schema_version: GITHUB_DATA_SCHEMA_VERSION,
    entity_type: input.entityType,
    id: input.id,
    owner_id: input.ownerId,
    version: 1,
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: null,
    data: input.data,
  };
}

export function updateWorkspaceRecord<TData extends Record<string, unknown>>(
  current: WorkspaceRecord<TData>,
  data: TData,
  timestamp = new Date().toISOString(),
): WorkspaceRecord<TData> {
  return { ...current, version: current.version + 1, updated_at: timestamp, data };
}

export function setWorkspaceRecordDeleted<TData extends Record<string, unknown>>(
  current: WorkspaceRecord<TData>,
  deletedAt: string | null,
  timestamp = new Date().toISOString(),
): WorkspaceRecord<TData> {
  if (deletedAt !== null && Number.isNaN(Date.parse(deletedAt))) throw new Error("INVALID_DELETED_AT");
  if (Number.isNaN(Date.parse(timestamp))) throw new Error("INVALID_UPDATED_AT");
  return {
    ...current,
    version: current.version + 1,
    updated_at: timestamp,
    deleted_at: deletedAt,
  };
}

export function serializeRecord(record: WorkspaceRecord) {
  if (record.schema_version !== GITHUB_DATA_SCHEMA_VERSION || record.version < 1) throw new Error("INVALID_RECORD");
  return `${JSON.stringify(record, null, 2)}\n`;
}

export function parseRecord(value: string): WorkspaceRecord {
  const parsed = JSON.parse(value) as Partial<WorkspaceRecord>;
  if (
    parsed.schema_version !== GITHUB_DATA_SCHEMA_VERSION
    || typeof parsed.entity_type !== "string"
    || typeof parsed.id !== "string"
    || typeof parsed.owner_id !== "string"
    || typeof parsed.version !== "number"
    || parsed.version < 1
    || !parsed.data
    || typeof parsed.data !== "object"
  ) throw new Error("UNSUPPORTED_OR_INVALID_RECORD");
  return parsed as WorkspaceRecord;
}
