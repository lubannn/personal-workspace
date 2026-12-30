import { parseRecord, type WorkspaceRecord } from "./protocol";

export const TRAINING_PLAN_TITLE_MAX = 120;
export const TRAINING_PLAN_BODY_MAX = 16_000;
export const TRAINING_PLAN_KINDS = ["goal", "weekly", "strength"] as const;
export const TRAINING_PLAN_STATUSES = ["active", "planned", "completed", "paused"] as const;
export const TRAINING_PLAN_PRIORITIES = ["high", "medium", "low"] as const;
export type TrainingPlanKind = (typeof TRAINING_PLAN_KINDS)[number];
export type TrainingPlanStatus = (typeof TRAINING_PLAN_STATUSES)[number];
export type TrainingPlanPriority = (typeof TRAINING_PLAN_PRIORITIES)[number];
export type TrainingPlanData = {
  title: string;
  kind: TrainingPlanKind;
  status: TrainingPlanStatus;
  priority: TrainingPlanPriority;
  target_date: string | null;
  body: string;
};
export type TrainingPlanRecord = WorkspaceRecord<TrainingPlanData>;

function validLocalDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const instant = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(instant.getTime()) && instant.toISOString().slice(0, 10) === value;
}

/** Validate both new input and untrusted remote record content. Preserve intended line breaks. */
export function createTrainingPlanData(value: unknown): TrainingPlanData {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("INVALID_TRAINING_PLAN");
  const data = value as Partial<TrainingPlanData>;
  if (typeof data.title !== "string" || !data.title.trim() || data.title.length > TRAINING_PLAN_TITLE_MAX
    || !TRAINING_PLAN_KINDS.includes(data.kind as TrainingPlanKind)
    || !TRAINING_PLAN_STATUSES.includes(data.status as TrainingPlanStatus)
    || !TRAINING_PLAN_PRIORITIES.includes(data.priority as TrainingPlanPriority)
    || (data.target_date !== null && !validLocalDate(data.target_date))
    || typeof data.body !== "string" || !data.body.trim() || data.body.length > TRAINING_PLAN_BODY_MAX) {
    throw new Error("INVALID_TRAINING_PLAN");
  }
  return { title: data.title.trim(), kind: data.kind!, status: data.status!, priority: data.priority!, target_date: data.target_date!, body: data.body };
}

export function parseTrainingPlanRecord(text: string): TrainingPlanRecord {
  const record = parseRecord(text);
  if (record.entity_type !== "training_plan"
    || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(record.id)
    || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(record.owner_id)
    || !Number.isSafeInteger(record.version)
    || typeof record.created_at !== "string" || Number.isNaN(Date.parse(record.created_at))
    || typeof record.updated_at !== "string" || Number.isNaN(Date.parse(record.updated_at))
    || (record.deleted_at !== null && (typeof record.deleted_at !== "string" || Number.isNaN(Date.parse(record.deleted_at))))
  ) throw new Error("INVALID_TRAINING_PLAN");
  createTrainingPlanData(record.data);
  return record as TrainingPlanRecord;
}
