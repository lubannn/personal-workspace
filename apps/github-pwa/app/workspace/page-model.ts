import { GitHubContentsAdapter, GitHubDataError } from "../../../../src/lib/github-data/github-contents";
import type { ExportInspectionIssue } from "../../../../src/lib/github-data/portable-export";
import { parseWorkspaceDescriptor, type CaptureRecord } from "../../../../src/lib/github-data/workspace";
import type { TaskCategory, TaskPriority, TaskRecord } from "../../../../src/lib/github-data/tasks";
import type { TimeEntryRecord } from "../../../../src/lib/github-data/time-entries";
import type { ProjectRecord } from "../../../../src/lib/github-data/projects";
import type { ProjectPhaseRecord } from "../../../../src/lib/github-data/project-phases";
import type { MilestoneRecord } from "../../../../src/lib/github-data/milestones";
import type { ProjectNoteRecord } from "../../../../src/lib/github-data/project-notes";
import type { ProjectFileReferenceRecord } from "../../../../src/lib/github-data/project-file-references";
import type { ActivityEventRecord } from "../../../../src/lib/github-data/activity-events";
import type { CalendarEventRecord } from "../../../../src/lib/github-data/calendar-events";
import type { ReportDraftRecord } from "../../../../src/lib/github-data/report-drafts";
import type { JournalEntryRecord } from "../../../../src/lib/github-data/journal-entries";
import type { JournalSegmentRecord } from "../../../../src/lib/github-data/journal-segments";
import type { JournalRevisionRecord } from "../../../../src/lib/github-data/journal-revisions";
import type { JournalImportCheckpointRecord } from "../../../../src/lib/github-data/journal-import-checkpoints";
import type { ObsidianDocumentRecord } from "../../../../src/lib/github-data/obsidian-documents";
import type { SyncConflictRecord } from "../../../../src/lib/github-data/sync-conflicts";
import type { LearningAreaRecord } from "../../../../src/lib/github-data/learning-areas";
import type { LearningGoalRecord } from "../../../../src/lib/github-data/learning-goals";
import type { LearningActivityRecord } from "../../../../src/lib/github-data/learning-activities";
import type { LearningResourceRecord } from "../../../../src/lib/github-data/learning-resources";
import type { HabitRecord } from "../../../../src/lib/github-data/habits";
import type { HabitRuleRecord } from "../../../../src/lib/github-data/habit-rules";
import type { HabitCheckInRecord } from "../../../../src/lib/github-data/habit-check-ins";
import type { HealthStagingRecord } from "../../../../src/lib/github-data/health-staging-records";
import type { HealthMetricRecord } from "../../../../src/lib/github-data/health-metrics";
import type { SleepSessionRecord } from "../../../../src/lib/github-data/sleep-sessions";
import type { WorkoutRecord } from "../../../../src/lib/github-data/workouts";

export type Connection = {
  /** GitHub-verified owner/repository full name. */
  repository: string;
  ownerId: string;
  ownerLogin: string;
  timezone: string;
};

export function targetRepositoryName(connection: Pick<Connection, "repository"> | null): string {
  return connection?.repository ?? "";
}

export type SavedCapture = {
  label?: string;
  tab?: "overview" | "tasks" | "calendar" | "journal" | "ideas";
  path: string;
  commitSha: string;
  text: string;
};

export type SyncedCapture = {
  record: CaptureRecord;
  path: string;
  blobSha: string;
};

export type SyncedTask = {
  record: TaskRecord;
  path: string;
  blobSha: string;
};

export type SyncedTimeEntry = { record: TimeEntryRecord; path: string; blobSha: string };

export type SyncedProject = {
  record: ProjectRecord;
  path: string;
  blobSha: string;
};

export type SyncedProjectPhase = {
  record: ProjectPhaseRecord;
  path: string;
  blobSha: string;
};

export type SyncedMilestone = {
  record: MilestoneRecord;
  path: string;
  blobSha: string;
};

export type SyncedProjectNote = {
  record: ProjectNoteRecord;
  path: string;
  blobSha: string;
};

export type SyncedProjectFileReference = {
  record: ProjectFileReferenceRecord;
  path: string;
  blobSha: string;
};

export type SyncedActivityEvent = {
  record: ActivityEventRecord;
  path: string;
  blobSha: string;
};

export type SyncedCalendarEvent = {
  record: CalendarEventRecord;
  path: string;
  blobSha: string;
};

export type SyncedReportDraft = {
  record: ReportDraftRecord;
  path: string;
  blobSha: string;
};

export type SyncedJournalEntry = { record: JournalEntryRecord; path: string; blobSha: string };
export type SyncedJournalSegment = { record: JournalSegmentRecord; path: string; blobSha: string };
export type SyncedJournalRevision = { record: JournalRevisionRecord; path: string; blobSha: string };
export type SyncedJournalImportCheckpoint = { record: JournalImportCheckpointRecord; path: string; blobSha: string };
export type SyncedObsidianDocument = { record: ObsidianDocumentRecord; path: string; blobSha: string };
export type SyncedSyncConflict = { record: SyncConflictRecord; path: string; blobSha: string };
export type SyncedLearningArea = { record: LearningAreaRecord; path: string; blobSha: string };
export type SyncedLearningGoal = { record: LearningGoalRecord; path: string; blobSha: string };
export type SyncedLearningActivity = { record: LearningActivityRecord; path: string; blobSha: string };
export type SyncedLearningResource = { record: LearningResourceRecord; path: string; blobSha: string };
export type SyncedHabit = { record: HabitRecord; path: string; blobSha: string };
export type SyncedHabitRule = { record: HabitRuleRecord; path: string; blobSha: string };
export type SyncedHabitCheckIn = { record: HabitCheckInRecord; path: string; blobSha: string };
export type SyncedHealthStagingRecord = { record: HealthStagingRecord; path: string; blobSha: string };
export type SyncedHealthMetric = { record: HealthMetricRecord; path: string; blobSha: string };
export type SyncedSleepSession = { record: SleepSessionRecord; path: string; blobSha: string };
export type SyncedWorkout = { record: WorkoutRecord; path: string; blobSha: string };

export type AuthAvailability = "checking" | "unavailable" | "configured";
export type ConnectionMethod = "github-app" | "personal-token";

export type PortabilityResult = {
  notices?: number;
  trainingPlans?: number;
  fileName: string;
  valid: boolean;
  files: number;
  captures: number;
  dashboardLayouts: number;
  tasks: number;
  timeEntries: number;
  projects: number;
  projectPhases: number;
  milestones: number;
  projectNotes: number;
  projectFileReferences: number;
  activityEvents: number;
  calendarEvents: number;
  reportDrafts: number;
  journalEntries: number;
  journalSegments: number;
  journalRevisions: number;
  journalImportCheckpoints: number;
  obsidianDocuments: number;
  syncConflicts: number;
  learningAreas: number;
  learningGoals: number;
  learningActivities: number;
  learningResources: number;
  habits: number;
  habitRules: number;
  habitCheckIns: number;
  healthStagingRecords: number;
  healthMetrics: number;
  sleepSessions: number;
  errors: ExportInspectionIssue[];
  warnings: ExportInspectionIssue[];
};

export const DEFAULT_OWNER = "lubannn";
export const DEFAULT_REPOSITORY = "personal-workspace-data";

export function readCookie(name: string): string | null {
  const prefix = `${name}=`;
  const entry = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : null;
}

export async function openPrivateRepository(rawToken: string, owner: string, repository: string) {
  const adapter = new GitHubContentsAdapter({
    owner: owner.trim(),
    repository: repository.trim(),
    branch: "main",
    token: rawToken.trim(),
  });
  const repositoryStatus = await adapter.verifyPrivateRepository();
  const descriptor = parseWorkspaceDescriptor((await adapter.readText("workspace.json")).text);
  return {
    adapter,
    connection: {
      repository: repositoryStatus.fullName,
      ownerId: descriptor.owner_id,
      ownerLogin: descriptor.owner_login,
      timezone: descriptor.timezone,
    } satisfies Connection,
  };
}

export const TASK_CATEGORY_LABELS: Record<TaskCategory, string> = {
  work: "工作",
  life: "生活",
  life_goal: "人生",
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  none: "无",
  low: "低",
  medium: "中",
  high: "高",
  urgent: "紧急",
};

export function friendlyError(error: unknown) {
  if (error instanceof GitHubDataError) {
    if (error.code === "GITHUB_UNAUTHORIZED") return "令牌无效或已过期，请重新创建后再连接。";
    if (error.code === "GITHUB_FORBIDDEN") return "令牌权限不足：需要该数据仓库的 Contents 读写权限。";
    if (error.code === "GITHUB_NOT_FOUND") return "找不到数据仓库或 workspace.json，请检查仓库名称与令牌授权范围。";
    if (error.code === "GITHUB_REPOSITORY_NOT_PRIVATE") return "安全检查未通过：数据仓库必须保持 Private。";
    if (error.code === "GITHUB_SYNC_CONFLICT") return "文件已在另一台设备更新，请刷新后重试。";
    if (error.code === "GITHUB_NETWORK_ERROR") return "浏览器无法访问 GitHub API。请确认当前网络能打开 api.github.com，然后重试。";
    if (error.code === "GITHUB_CROSS_ORIGIN_BLOCKED") return "GitHub 请求未能完成，可能是网络、代理或浏览器连接中断。请保留正文，检查连接后再试。";
    if (error.code === "GITHUB_AUTH_REQUEST_BLOCKED") return "GitHub 的公开接口可访问，但本次授权请求未能完成。请保留正文，检查网络、代理或浏览器扩展后再试。";
    if (error.code === "GITHUB_TRANSPORT_ERROR") return "GitHub 数据读取超时或连接中断。请保留当前正文，稍后点击刷新重试。";
    if (error.code === "GITHUB_GRAPHQL_ERROR") return "GitHub 批量读取未完成。请稍后点击刷新重试。";
    if (["GITHUB_INVALID_RESPONSE", "GITHUB_UNSUPPORTED_CONTENT", "GITHUB_TREE_TRUNCATED"].includes(error.code)) return "GitHub 返回的数据不完整或格式异常，暂时无法核验结果。请保留当前正文并刷新核对。";
    if (error.code === "GITHUB_RATE_LIMITED") return "GitHub API 请求次数已达上限，请稍后再试。";
    if (error.code === "GITHUB_BAD_REQUEST") return "GitHub 拒绝了连接请求（HTTP 400）。请使用 fine-grained token，并只授权 personal-workspace-data。";
    if (error.code === "GITHUB_UNAVAILABLE") return `GitHub 服务暂时不可用（HTTP ${error.status}），请稍后重试。`;
    if (error.code === "GITHUB_API_ERROR") return `GitHub 返回了异常响应（HTTP ${error.status}），请截图此提示给我。`;
  }
  if (error instanceof SyntaxError) return "数据仓库中的 JSON 格式无效。";
  if (error instanceof Error && error.message === "INVALID_WORKSPACE_DESCRIPTOR") {
    return "数据仓库中的 workspace.json 结构不符合当前版本，请让我修复初始化文件。";
  }
  return "连接 GitHub 时发生错误，请稍后重试。";
}

export function friendlyJournalWriteError(error: unknown, operation: "create" | "edit") {
  if (error instanceof GitHubDataError) return friendlyError(error);
  if (!(error instanceof Error)) return friendlyError(error);
  if (error.message === "JOURNAL_ENTRY_NOT_ACTIVE") return "这篇日记已在另一处进入回收站；请刷新后重试，本次没有写入。";
  if (error.message === "JOURNAL_ENTRY_ID_CONFLICT" || error.message === "JOURNAL_REVISION_ID_CONFLICT") return "生成的 Journal 记录 ID 已存在；本次没有写入，请重试。";
  if (error.message.startsWith("INVALID_JOURNAL_ENTRY") || error.message.startsWith("INVALID_JOURNAL_REVISION")) {
    return operation === "create" ? "日记日期、时区或正文无效，未写入任何数据。" : "日记正文或元数据无效，未保存修订。";
  }
  if (
    error.message.startsWith("JOURNAL_")
    || error.message.startsWith("DUPLICATE_JOURNAL_")
  ) return "Journal Revision 历史未通过一致性校验；为防止覆盖，本次没有写入。请刷新，若仍出现请先修复 canonical 数据。";
  return friendlyError(error);
}

export function formatCaptureTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function localDateInTimezone(timezone: string, value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const byType = new Map(parts.map((part) => [part.type, part.value]));
  return `${byType.get("year")}-${byType.get("month")}-${byType.get("day")}`;
}

export function formatTaskDue(value: string | null, today: string) {
  if (!value) return "无 DDL";
  const date = value.slice(0, 10);
  if (date < today) return `已逾期 · ${date.slice(5).replace("-", "/")}`;
  if (date === today) return "今天";
  return date.slice(5).replace("-", "/");
}

export function buildReadiness(
  connection: Connection | null,
  connectionMethod: ConnectionMethod | null,
  authAvailability: AuthAvailability,
) {
  return [
    { label: "Static PWA", detail: "Mac 关机时仍可打开", done: true },
    { label: "Private data repo", detail: "可见性连接时强制检查", done: true },
    {
      label: "GitHub authorization",
      detail: connection
        ? connectionMethod === "github-app" ? "GitHub App 会话已授权" : "当前页面已授权"
        : authAvailability === "configured" ? "等待 GitHub 登录" : "等待最小权限令牌",
      done: Boolean(connection),
    },
    { label: "Real sync", detail: connection ? "Capture 与 Tasks 已启用" : "连接后写入真实文件", done: Boolean(connection) },
  ];
}
