"use client";

import { calendarEventProjectId, canLinkCalendarProject } from "../../../src/lib/github-data/calendar-projects";
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { GitHubConflictError, GitHubContentsAdapter, GitHubDataError } from "../../../src/lib/github-data/github-contents";
import { writeLearningChildWithParents } from "../../../src/lib/github-data/learning-parent-write";
import {
  DASHBOARD_LAYOUT_PATH,
  createDefaultDashboardLayout,
  serializeDashboardLayout,
  setDashboardWidgetEnabled,
  setDashboardWidgetSize,
  updateDashboardWidgets,
  type DashboardLayout,
  type DashboardWidgetConfig,
  type DashboardWidgetSize,
} from "../../../src/lib/github-data/dashboard-layout";
import {
  buildPortableWorkspaceExport,
  inspectPortableWorkspaceExport,
  serializePortableWorkspaceExport,
} from "../../../src/lib/github-data/portable-export";
import {
  createPortableRestorePlan,
  type PortableRestorePlan,
} from "../../../src/lib/github-data/portable-restore";
import {
  dryRunPortableWorkspaceMigrations,
  type SchemaMigrationDryRun,
} from "../../../src/lib/github-data/schema-migrations";
import {
  createWorkspaceRecord,
  recordPath,
  serializeRecord,
  setWorkspaceRecordDeleted,
  updateWorkspaceRecord,
} from "../../../src/lib/github-data/protocol";
import {
  newestCaptures,
  newestTrashedCaptures,
} from "../../../src/lib/github-data/workspace";
import {
  archivedProjects,
  cancelledProjects,
  completedProjects,
  createProjectData,
  currentProjects,
  setProjectStatus,
  trashedProjects,
  updateProjectDetails,
  updateProjectCurrentPhase,
  type ProjectEditableFields,
} from "../../../src/lib/github-data/projects";
import { createProjectPhaseData } from "../../../src/lib/github-data/project-phases";
import { createMilestoneData, setMilestoneStatus } from "../../../src/lib/github-data/milestones";
import { createProjectNoteData, updateProjectNoteDetails, type ProjectNoteEditableFields } from "../../../src/lib/github-data/project-notes";
import { createProjectFileReferenceData, type ProjectFileReferenceFields } from "../../../src/lib/github-data/project-file-references";
import { createActivityEventData, type ActivityChangeSummary } from "../../../src/lib/github-data/activity-events";
import {
  createCalendarEventData,
  setCalendarEventCompleted,
  setCalendarEventStatus,
  updateCalendarEventDetails,
} from "../../../src/lib/github-data/calendar-events";
import { createReportDraftData } from "../../../src/lib/github-data/report-drafts";
import type { DeterministicReport, DeterministicReportAudience } from "../../../src/lib/github-data/deterministic-reports";
import {
  archivedTasks,
  cancelledTasks,
  completedTasks,
  createSubtaskData,
  openTasks,
  setTaskStatus,
  tasksForToday,
  trashedTasks,
  updateTaskDetails,
  type TaskCategory,
  type TaskData,
  type TaskEditableFields,
  type TaskPriority,
} from "../../../src/lib/github-data/tasks";
import {
  createLearningAreaData,
  parseLearningAreaRecord,
  setLearningAreaStatus,
  updateLearningAreaDetails,
  type LearningAreaFields,
  type LearningAreaStatus,
} from "../../../src/lib/github-data/learning-areas";
import {
  createLearningGoalData,
  parseLearningGoalRecord,
  setLearningGoalStatus,
  updateLearningGoalDetails,
  type LearningGoalFields,
  type LearningGoalStatus,
} from "../../../src/lib/github-data/learning-goals";
import {
  createLearningActivityData,
  updateLearningActivityDetails,
  type LearningActivityFields,
} from "../../../src/lib/github-data/learning-activities";
import { createLearningResourceData, setLearningResourceStatus, updateLearningResourceDetails, type LearningResourceFields, type LearningResourceStatus } from "../../../src/lib/github-data/learning-resources";
import { createHabitData, nextHabitSortOrder, setHabitStatus, updateHabitDetails, type HabitFields, type HabitStatus } from "../../../src/lib/github-data/habits";
import { correctLegacySleepHabitDate, planSleepHabitDateCorrections } from "../../../src/lib/github-data/sleep-habit-date-corrections";
import { correctHabitCheckIn, createAutomaticHabitCheckInData, createManualHabitCheckInData, recentHabitCheckInDates, type HabitCheckInStatus } from "../../../src/lib/github-data/habit-check-ins";
import { createSleepHabitRuleData, evaluateSleepHabitRule, type SleepHabitRuleFields } from "../../../src/lib/github-data/sleep-habit-rules";
import { listCompleteHealthDirectory } from "./workspace/health-collection-loading";
import { canWriteJournalDate, resolveJournalCreateDate, type JournalDateChoice } from "../../../src/lib/github-data/journal-entries";
import { watchWorkspaceDate } from "./workspace/current-date";
import { createJournalEntrySingleFile, createPastedJournalEntriesSingleFile, updateJournalEntrySingleFile } from "../../../src/lib/github-data/journal-single-file-writes";
import type { PastedJournalFields } from "../../../src/lib/github-data/journal-paste";
import {
  DEFAULT_OWNER,
  DEFAULT_REPOSITORY,
  buildReadiness,
  friendlyError,
  friendlyJournalWriteError,
  localDateInTimezone,
  openPrivateRepository,
  readCookie,
  type AuthAvailability,
  type Connection,
  type ConnectionMethod,
  type PortabilityResult,
  type SavedCapture,
  type SyncedCapture,
  type SyncedCalendarEvent,
  type SyncedJournalEntry,
  type SyncedHabit,
  type SyncedHabitRule,
  type SyncedLearningArea,
  type SyncedLearningActivity,
  type SyncedLearningGoal,
  type SyncedLearningResource,
  type SyncedProject,
  type SyncedProjectPhase,
  type SyncedMilestone,
  type SyncedProjectNote,
  type SyncedReportDraft,
  type SyncedSleepSession,
  type SyncedTask,
} from "./workspace/page-model";
import { useOnlineStatus } from "./workspace/use-online-status";
import { useWorkspaceCollections } from "./workspace/use-workspace-collections";
import { useGitHubAppBootstrap } from "./workspace/use-github-app-bootstrap";
import { WorkspaceModuleLoader, type WorkspaceCollectionLoaders } from "./workspace/workspace-module-loading";
import { CaptureInboxSection, type CaptureOperation, type CaptureView } from "./workspace/capture-inbox-section";
import { useCaptureDraft } from "./workspace/use-capture-draft";
import { suggestCapture, updateCaptureDetails, type CaptureFields } from "../../../src/lib/github-data/capture-details";
import { writeCaptureChange } from "../../../src/lib/github-data/capture-write";
import { transferCapture } from "../../../src/lib/github-data/capture-transfer";
import { prepareCaptureSubmission, writeCaptureSubmission, captureScheduleWindow, type CaptureSubmission } from "../../../src/lib/github-data/capture-routing";
import type { CalendarEventRecord } from "../../../src/lib/github-data/calendar-events";
import type { TaskRecord } from "../../../src/lib/github-data/tasks";
import type { JournalEntryRecord } from "../../../src/lib/github-data/journal-entries";
import type { CaptureRecord } from "../../../src/lib/github-data/workspace";
import { DashboardSection } from "./workspace/dashboard-section";
import { isTodayDashboardWidget, moveTodayDashboardWidget } from "./workspace/dashboard-presentation";
import { CaptureComposer } from "./workspace/capture-composer";
import { AuthSection } from "./workspace/auth-section";
import { CorosConnectionSection } from "./workspace/coros-connection-section";
import { PortabilitySection } from "./workspace/portability-section";
import { ProjectsSection } from "./workspace/projects-section";
import { CalendarSection, type CalendarEventFields } from "./workspace/calendar-section";
import { useCalendarReminders } from "./workspace/use-calendar-reminders";
import { ReadinessSection } from "./workspace/readiness-section";
import { ReportsSection } from "./workspace/reports-section";
import { TasksSection } from "./workspace/tasks-section";
import { JournalSection } from "./workspace/journal-section";
import { LearningSection } from "./workspace/learning-section";
import { HabitsSection } from "./workspace/habits-section";
import { useHabitOrder } from "./workspace/use-habit-order";
import { useHabitSleep } from "./workspace/use-habit-sleep";
import { HealthRecordsSection } from "./workspace/health-records-section";
import { WorkspaceTabNavigation, WorkspaceTabPanel, workspaceTabFromHash, type WorkspaceTabId } from "./workspace/workspace-tab-navigation";

import { readTrainingPlans } from "../../../src/lib/github-data/training-plan-sync";
import { TrainingPlansSection } from "./workspace/training-plans-section";
import { useTrainingPlans } from "./workspace/use-training-plans";
import { readNotices } from "../../../src/lib/github-data/notice-sync";
import { NoticesSection } from "./workspace/notices-section";
import { useNotices } from "./workspace/use-notices";
import { readTravelVisits } from "../../../src/lib/github-data/travel-sync";
import { TravelSection } from "./workspace/travel-section";
import { useTravelVisits } from "./workspace/use-travel-visits";

export default function GitHubWorkspacePage() {
  const adapterRef = useRef<GitHubContentsAdapter | null>(null);
  const restoreAdapterRef = useRef<GitHubContentsAdapter | null>(null);
  const [owner, setOwner] = useState(DEFAULT_OWNER);
  const [repository, setRepository] = useState(DEFAULT_REPOSITORY);
  const [token, setToken] = useState("");
  const [connection, setConnection] = useState<Connection | null>(null);
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<WorkspaceTabId>("overview");
  const [travelNationalMapRequest, setTravelNationalMapRequest] = useState(0);
  const [workspaceTabReady, setWorkspaceTabReady] = useState(false);
  const [visitedWorkspaceTabs, setVisitedWorkspaceTabs] = useState<Set<WorkspaceTabId>>(() => new Set());
  const moduleLoaderRef = useRef(new WorkspaceModuleLoader<GitHubContentsAdapter>());
  const [connectionMethod, setConnectionMethod] = useState<ConnectionMethod | null>(null);
  const [authAvailability, setAuthAvailability] = useState<AuthAvailability>("checking");
  const [connecting, setConnecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingCaptureId, setSavingCaptureId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState("");
  const [checkingRestore, setCheckingRestore] = useState(false);
  const [checkingRestoreTarget, setCheckingRestoreTarget] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [confirmingRevokeAll, setConfirmingRevokeAll] = useState(false);
  const [revokingAll, setRevokingAll] = useState(false);
  const { draft: captureDraft, updateDraft: updateCaptureDraft, clearDraft: clearCaptureDraft, storageFailed: captureStorageFailed } = useCaptureDraft(connection?.repository ?? `${owner}/${repository}`);
  const capture = captureDraft.text;
  const { draft: ideaDraft, updateDraft: updateIdeaDraft, clearDraft: clearIdeaDraft, storageFailed: ideaStorageFailed } = useCaptureDraft(`ideas:${connection?.repository ?? `${owner}/${repository}`}`);
  const captureWriteRef = useRef(false);
  const captureSubmissionRef = useRef<{ fingerprint: string; submission: CaptureSubmission } | null>(null);
  const ideaSubmissionRef = useRef<{ fingerprint: string; submission: CaptureSubmission } | null>(null);
  const [captureView, setCaptureView] = useState<CaptureView>("inbox");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskCategory, setTaskCategory] = useState<TaskCategory>("work");
  const [taskPriority, setTaskPriority] = useState<TaskPriority>("medium");
  const [taskProjectId, setTaskProjectId] = useState("");
  const [taskDueDateOverride, setTaskDueDate] = useState<string | null>(null);
  const [taskView, setTaskView] = useState<"open" | "done" | "cancelled" | "archived" | "trash">("open");
  const [savingTask, setSavingTask] = useState(false);
  const [savingReportDraft, setSavingReportDraft] = useState(false);
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);
  const [calendarNavigation, setCalendarNavigation] = useState<{ projectId: string; date?: string } | null>(null);
  const [projectFocusRequest, setProjectFocusRequest] = useState<{ projectId: string } | null>(null);
  const [reportProjectId, setReportProjectId] = useState("");
  const [projectName, setProjectName] = useState("");
  const [projectTargetDate, setProjectTargetDate] = useState("");
  const [projectView, setProjectView] = useState<"current" | "completed" | "cancelled" | "archived" | "trash">("current");
  const [savingProject, setSavingProject] = useState(false);
  const [savingProjectId, setSavingProjectId] = useState<string | null>(null);
  const [savingProjectPhaseProjectId, setSavingProjectPhaseProjectId] = useState<string | null>(null);
  const [savingMilestoneProjectId, setSavingMilestoneProjectId] = useState<string | null>(null);
  const [savingMilestoneId, setSavingMilestoneId] = useState<string | null>(null);
  const [savingProjectNoteProjectId, setSavingProjectNoteProjectId] = useState<string | null>(null);
  const [savingProjectNoteId, setSavingProjectNoteId] = useState<string | null>(null);
  const [savingProjectFileReferenceProjectId, setSavingProjectFileReferenceProjectId] = useState<string | null>(null);
  const [savingCalendarEvent, setSavingCalendarEvent] = useState(false);
  const [savingCalendarEventId, setSavingCalendarEventId] = useState<string | null>(null);
  const calendarWriteRef = useRef(false);
  const [savingJournalEntry, setSavingJournalEntry] = useState(false);
  const [savingJournalEntryId, setSavingJournalEntryId] = useState<string | null>(null);
  const [savingLearningArea, setSavingLearningArea] = useState(false);
  const [savingLearningAreaId, setSavingLearningAreaId] = useState<string | null>(null);
  const [savingLearningGoal, setSavingLearningGoal] = useState(false);
  const [savingLearningGoalId, setSavingLearningGoalId] = useState<string | null>(null);
  const [savingLearningActivity, setSavingLearningActivity] = useState(false);
  const [savingLearningActivityId, setSavingLearningActivityId] = useState<string | null>(null);
  const [savingLearningResource, setSavingLearningResource] = useState(false);
  const [savingLearningResourceId, setSavingLearningResourceId] = useState<string | null>(null);
  const [savingHabit, setSavingHabit] = useState(false);
  const [savingHabitId, setSavingHabitId] = useState<string | null>(null);
  const [dashboardDirty, setDashboardDirty] = useState(false);
  const [editingDashboard, setEditingDashboard] = useState(false);
  const [savingDashboard, setSavingDashboard] = useState(false);
  const [savedCapture, setSavedCapture] = useState<SavedCapture | null>(null);
  const [exportResult, setExportResult] = useState<PortabilityResult | null>(null);
  const [restoreResult, setRestoreResult] = useState<PortabilityResult | null>(null);
  const [migrationDryRun, setMigrationDryRun] = useState<SchemaMigrationDryRun | null>(null);
  const [restorePackage, setRestorePackage] = useState<unknown | null>(null);
  const [restoreTargetOwner, setRestoreTargetOwner] = useState(DEFAULT_OWNER);
  const [restoreTargetRepository, setRestoreTargetRepository] = useState("personal-workspace-restore-test");
  const [restorePlan, setRestorePlan] = useState<PortableRestorePlan | null>(null);
  const [restoreConfirmation, setRestoreConfirmation] = useState("");
  const [restoreCommitSha, setRestoreCommitSha] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const setDashboardClean = useCallback(() => setDashboardDirty(false), []);
  const clearAdapters = useCallback(() => {
    adapterRef.current = null;
    restoreAdapterRef.current = null;
    moduleLoaderRef.current.reset();
  }, []);
  const online = useOnlineStatus(clearAdapters);
  useEffect(() => {
    function openLinkedTab() {
      const tab = workspaceTabFromHash(window.location.hash) ?? "overview";
      setActiveWorkspaceTab(tab);
      setVisitedWorkspaceTabs((visited) => new Set(visited).add(tab));
      setWorkspaceTabReady(true);
      let anchor: string;
      try { anchor = decodeURIComponent(window.location.hash.slice(1)); }
      catch { return; }
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        document.getElementById(anchor)?.scrollIntoView({ block: "start", behavior: "instant" });
      }));
    }
    window.addEventListener("hashchange", openLinkedTab);
    openLinkedTab();
    return () => window.removeEventListener("hashchange", openLinkedTab);
  }, []);

  function selectWorkspaceTab(tab: WorkspaceTabId) {
    setActiveWorkspaceTab(tab);
    setVisitedWorkspaceTabs((visited) => new Set(visited).add(tab));
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}#workspace-panel-${tab}`);
    const anchor = document.getElementById("workspace-navigation-anchor");
    if (anchor) window.scrollTo({ top: anchor.offsetTop, behavior: "instant" });
  }
  const {
    captureFiles,
    setCaptureFiles,
    taskFiles,
    setTaskFiles,
    timeEntryFiles,
    projectFiles,
    setProjectFiles,
    projectPhaseFiles,
    setProjectPhaseFiles,
    milestoneFiles,
    setMilestoneFiles,
    projectNoteFiles,
    setProjectNoteFiles,
    projectFileReferenceFiles,
    setProjectFileReferenceFiles,
    activityEventFiles,
    setActivityEventFiles,
    calendarEventFiles,
    setCalendarEventFiles,
    reportDraftFiles,
    setReportDraftFiles,
    journalEntryFiles,
    rememberJournalEntry,
    journalEntryCatalog,
    journalCatalogReady,
    journalLoadedMonths,
    journalLoadError,
    learningAreaFiles,
    setLearningAreaFiles,
    learningGoalFiles,
    setLearningGoalFiles,
    learningActivityFiles,
    setLearningActivityFiles,
    learningResourceFiles,
    setLearningResourceFiles,
    habitFiles,
    setHabitFiles,
    habitRuleFiles,
    setHabitRuleFiles,
    habitCheckInFiles,
    setHabitCheckInFiles,
    healthStagingFiles,
    sleepSessionFiles,
    workoutFiles,
    dashboardLayout,
    setDashboardLayout,
    dashboardBlobSha,
    setDashboardBlobSha,
    loadingCaptures,
    loadingTasks,
    loadingTimeEntries,
    loadingProjects,
    loadingProjectPhases,
    loadingMilestones,
    loadingProjectNotes,
    loadingProjectFileReferences,
    loadingActivityEvents,
    loadingCalendarEvents,
    loadingReportDrafts,
    loadingJournalEntries,
    loadingLearningAreas,
    loadingHabits, habitLoadError,
    loadingHealth,
    healthLoaded,
    healthArchive,
    todayHealth, todayHealthDate, todayHealthError, loadingTodayHealth,
    healthLoadError,
    healthUnverifiedWorkoutCount,
    loadingDashboard,
    loadRecentCaptures,
    loadTasks,
    loadTimeEntries,
    loadProjects,
    loadProjectPhases,
    loadMilestones,
    loadProjectNotes,
    loadProjectFileReferences,
    loadActivityEvents,
    loadCalendarEvents,
    loadReportDrafts,
    loadJournalEntries,
    loadJournalMonth,
    loadRecentJournalEntries,
    loadLearningAreas,
    loadHabitDomain,
    loadHealthDomain,
    loadTodayHealth,
    loadHealthMonth,
    loadTrailHistory,
    clearHealthCache,
    loadDashboardLayout,
    clearCollections,
  } = useWorkspaceCollections({ adapterRef, setErrorMessage, setDashboardClean, timezone: connection?.timezone, healthVisible: activeWorkspaceTab === "health" });

  useGitHubAppBootstrap({
    adapterRef,
    setConnection,
    setConnectionMethod,
    setAuthAvailability,
    setConnecting,
    setErrorMessage,
    setStatusMessage,
  });

  const habitOrder = useHabitOrder(adapterRef, connection, habitFiles, setHabitFiles);

  const calendarReminderRecords = useMemo(() => calendarEventFiles.map((item) => item.record), [calendarEventFiles]);
  const calendarReminders = useCalendarReminders(calendarReminderRecords);

  const travel = useTravelVisits(adapterRef, connection, online);
  const loadTravel = travel.load;
  const notices = useNotices(adapterRef, connection, online);
  const loadNotices = notices.load;
  const training = useTrainingPlans(adapterRef, connection, online);
  const loadTraining = training.load;

  const moduleLoaders = useMemo<WorkspaceCollectionLoaders<GitHubContentsAdapter>>(() => ({
    captures: loadRecentCaptures,
    dashboard: (adapter) => loadDashboardLayout(adapter, connection?.ownerId),
    tasks: loadTasks,
    timeEntries: loadTimeEntries,
    projects: loadProjects,
    projectPhases: loadProjectPhases,
    milestones: loadMilestones,
    projectNotes: loadProjectNotes,
    projectFiles: loadProjectFileReferences,
    activity: loadActivityEvents,
    calendar: loadCalendarEvents,
    reports: loadReportDrafts,
    journal: loadJournalEntries,
    travel: loadTravel,
    notices: loadNotices,
    training: loadTraining,
    learning: loadLearningAreas,
    habits: loadHabitDomain,
    health: loadHealthDomain,
    todayHealth: loadTodayHealth,
  }), [loadTraining, loadNotices, loadTravel, connection?.ownerId, loadActivityEvents, loadCalendarEvents, loadDashboardLayout, loadHabitDomain, loadHealthDomain, loadTodayHealth, loadJournalEntries, loadLearningAreas, loadMilestones, loadProjectFileReferences, loadProjectNotes, loadProjectPhases, loadProjects, loadRecentCaptures, loadReportDrafts, loadTasks, loadTimeEntries]);

  useEffect(() => {
    const adapter = adapterRef.current;
    if (!connection || !adapter || !workspaceTabReady || online === false) return;
    void moduleLoaderRef.current.load(adapter, activeWorkspaceTab, moduleLoaders).catch((error: unknown) => {
      if (adapterRef.current === adapter) setErrorMessage(friendlyError(error));
    });
  }, [activeWorkspaceTab, connection, moduleLoaders, online, workspaceTabReady]);


  const workspaceTimezone = connection?.timezone ?? "Asia/Shanghai";
  const [currentTaskDate, setCurrentTaskDate] = useState("");
  useEffect(() => watchWorkspaceDate(workspaceTimezone, setCurrentTaskDate), [workspaceTimezone]);
  useEffect(() => {
    if (activeWorkspaceTab === "overview" && connection && workspaceTabReady && online !== false && currentTaskDate) {
      void loadTodayHealth();
    }
  }, [activeWorkspaceTab, connection, workspaceTabReady, online, currentTaskDate, loadTodayHealth]);
  const habitSleep = useHabitSleep(adapterRef, connection, currentTaskDate, workspaceTabReady && activeWorkspaceTab === "habits" && online !== false);
  const refreshHabitSleep = habitSleep.refresh;
  useEffect(() => {
    const refreshSyncedHealth = (event: Event) => {
      if ((event as CustomEvent<{ recordsChanged?: boolean }>).detail?.recordsChanged === false) return;
      if (connection && online !== false) {
        if (activeWorkspaceTab === "habits") void refreshHabitSleep();
        else void (activeWorkspaceTab === "overview" ? loadTodayHealth(adapterRef.current, true) : loadHealthDomain());
      }
    };
    window.addEventListener("coros-sync-updated", refreshSyncedHealth);
    return () => window.removeEventListener("coros-sync-updated", refreshSyncedHealth);
  }, [activeWorkspaceTab, connection, loadHealthDomain, loadTodayHealth, online, refreshHabitSleep]);

  const taskDueDate = taskDueDateOverride ?? currentTaskDate;

  const readiness = useMemo(
    () => buildReadiness(connection, connectionMethod, authAvailability),
    [authAvailability, connection, connectionMethod],
  );

  const inboxCaptures = useMemo(() => {
    const byId = new Map(captureFiles.map((item) => [item.record.id, item]));
    return newestCaptures(captureFiles.map((item) => item.record).filter((record) => record.data.status === "inbox"), captureFiles.length)
      .map((record) => byId.get(record.id))
      .filter((item): item is SyncedCapture => Boolean(item));
  }, [captureFiles]);

  const trashedCaptures = useMemo(() => {
    const byId = new Map(captureFiles.map((item) => [item.record.id, item]));
    return newestTrashedCaptures(captureFiles.map((item) => item.record), captureFiles.length)
      .map((record) => byId.get(record.id))
      .filter((item): item is SyncedCapture => Boolean(item));
  }, [captureFiles]);

  const archivedCaptures = useMemo(() => captureFiles.filter((item) => item.record.deleted_at === null && item.record.data.status === "archived").sort((left, right) => right.record.created_at.localeCompare(left.record.created_at)), [captureFiles]);
  const captureModules = useMemo(() => {
    const split = (items: SyncedCapture[]) => ({ overview: items.filter((item) => item.record.data.kind !== "idea"), ideas: items.filter((item) => item.record.data.kind === "idea") });
    return { inbox: split(inboxCaptures), archived: split(archivedCaptures), trash: split(trashedCaptures) };
  }, [inboxCaptures, archivedCaptures, trashedCaptures]);
  const visibleCaptureModule = captureView === "inbox" ? captureModules.inbox : captureView === "archived" ? captureModules.archived : captureModules.trash;
  const captureSuggestion = suggestCapture(capture, new Date(), workspaceTimezone);
  const captureKind = captureDraft.kind === "auto" ? captureSuggestion.kind : captureDraft.kind;
  const captureFields: CaptureFields = { rawText: capture, kind: captureKind, date: (captureDraft.date ?? (captureKind === "journal" ? currentTaskDate || localDateInTimezone(workspaceTimezone) : captureSuggestion.date)) || null, time: captureKind === "journal" ? null : (captureDraft.time ?? captureSuggestion.time) || null, endTime: (captureDraft.endTime ?? captureSuggestion.endTime) || null, timezone: workspaceTimezone };
  const openTaskFiles = useMemo(() => {
    const byId = new Map(taskFiles.map((item) => [item.record.id, item]));
    return openTasks(taskFiles.map((item) => item.record))
      .map((record) => byId.get(record.id))
      .filter((item): item is SyncedTask => Boolean(item));
  }, [taskFiles]);
  const completedTaskFiles = useMemo(() => {
    const byId = new Map(taskFiles.map((item) => [item.record.id, item]));
    return completedTasks(taskFiles.map((item) => item.record))
      .map((record) => byId.get(record.id))
      .filter((item): item is SyncedTask => Boolean(item));
  }, [taskFiles]);
  const cancelledTaskFiles = useMemo(() => {
    const byId = new Map(taskFiles.map((item) => [item.record.id, item]));
    return cancelledTasks(taskFiles.map((item) => item.record))
      .map((record) => byId.get(record.id))
      .filter((item): item is SyncedTask => Boolean(item));
  }, [taskFiles]);
  const archivedTaskFiles = useMemo(() => {
    const byId = new Map(taskFiles.map((item) => [item.record.id, item]));
    return archivedTasks(taskFiles.map((item) => item.record))
      .map((record) => byId.get(record.id))
      .filter((item): item is SyncedTask => Boolean(item));
  }, [taskFiles]);
  const trashedTaskFiles = useMemo(() => {
    const byId = new Map(taskFiles.map((item) => [item.record.id, item]));
    return trashedTasks(taskFiles.map((item) => item.record))
      .map((record) => byId.get(record.id))
      .filter((item): item is SyncedTask => Boolean(item));
  }, [taskFiles]);
  const todayTaskFiles = useMemo(() => {
    if (!currentTaskDate) return [];
    const byId = new Map(taskFiles.map((item) => [item.record.id, item]));
    return tasksForToday(taskFiles.map((item) => item.record), currentTaskDate)
      .map((record) => byId.get(record.id))
      .filter((item): item is SyncedTask => Boolean(item));
  }, [currentTaskDate, taskFiles]);
  const visibleTaskFiles = {
    open: openTaskFiles,
    done: completedTaskFiles,
    cancelled: cancelledTaskFiles,
    archived: archivedTaskFiles,
    trash: trashedTaskFiles,
  }[taskView];
  const currentProjectFiles = useMemo(() => {
    const byId = new Map(projectFiles.map((item) => [item.record.id, item]));
    return currentProjects(projectFiles.map((item) => item.record))
      .map((record) => byId.get(record.id))
      .filter((item): item is SyncedProject => Boolean(item));
  }, [projectFiles]);
  const completedProjectFiles = useMemo(() => selectSyncedProjects(projectFiles, completedProjects), [projectFiles]);
  const cancelledProjectFiles = useMemo(() => selectSyncedProjects(projectFiles, cancelledProjects), [projectFiles]);
  const archivedProjectFiles = useMemo(() => selectSyncedProjects(projectFiles, archivedProjects), [projectFiles]);
  const trashedProjectFiles = useMemo(() => selectSyncedProjects(projectFiles, trashedProjects), [projectFiles]);
  const visibleProjectFiles = {
    current: currentProjectFiles,
    completed: completedProjectFiles,
    cancelled: cancelledProjectFiles,
    archived: archivedProjectFiles,
    trash: trashedProjectFiles,
  }[projectView];
  const displayedDashboardLayout = useMemo(
    () => dashboardLayout ?? createDefaultDashboardLayout("preview", "1970-01-01T00:00:00.000Z"),
    [dashboardLayout],
  );
  const visibleDashboardWidgets = useMemo(
    () => displayedDashboardLayout.widgets.filter((widget) => widget.enabled && isTodayDashboardWidget(widget)),
    [displayedDashboardLayout],
  );
  const hiddenDashboardWidgets = useMemo(
    () => displayedDashboardLayout.widgets.filter((widget) => !widget.enabled && isTodayDashboardWidget(widget)),
    [displayedDashboardLayout],
  );

  function applyDashboardLayout(next: DashboardLayout) {
    setDashboardLayout(next);
    setDashboardDirty(true);
    setStatusMessage("");
  }

  function changeDashboardWidget(
    widget: DashboardWidgetConfig,
    operation: "up" | "down" | "hide" | "show",
  ) {
    if (!dashboardLayout) return;
    if (operation === "up" || operation === "down") {
      applyDashboardLayout(moveTodayDashboardWidget(dashboardLayout, widget.id, operation));
      return;
    }
    applyDashboardLayout(setDashboardWidgetEnabled(dashboardLayout, widget.id, operation === "show"));
  }

  function resizeDashboardWidget(widget: DashboardWidgetConfig, size: DashboardWidgetSize) {
    if (!dashboardLayout) return;
    applyDashboardLayout(setDashboardWidgetSize(dashboardLayout, widget.id, size));
  }

  function resetDashboardToDefault() {
    if (!dashboardLayout || !connection) return;
    const defaults = createDefaultDashboardLayout(connection.ownerId).widgets;
    applyDashboardLayout(updateDashboardWidgets(dashboardLayout, defaults));
  }

  async function saveDashboardLayout() {
    const adapter = adapterRef.current;
    if (!adapter || !dashboardLayout || !connection || savingDashboard || online === false) return;
    setSavingDashboard(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const result = await adapter.writeText({
        path: DASHBOARD_LAYOUT_PATH,
        text: serializeDashboardLayout(dashboardLayout),
        message: `dashboard: save layout v${dashboardLayout.version}`,
        expectedBlobSha: dashboardBlobSha ?? undefined,
      });
      setDashboardBlobSha(result.blobSha);
      setDashboardDirty(false);
      setEditingDashboard(false);
      setStatusMessage("Dashboard 布局已保存到 Private 数据仓库，可在其他设备刷新后读取。");
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setSavingDashboard(false);
    }
  }

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!owner.trim() || !repository.trim() || !token || online === false) return;
    setConnecting(true);
    setErrorMessage("");
    setStatusMessage("");
    setSavedCapture(null);
    try {
      const opened = await openPrivateRepository(token, owner, repository);
      training.clear();
      adapterRef.current = opened.adapter;
      setConnection(opened.connection);
      setConnectionMethod("personal-token");
      setToken("");
      setStatusMessage("已通过 Private 仓库检查。令牌仅保留在当前页面内存中。");
    } catch (error) {
      adapterRef.current = null;
      setConnection(null);
      setConnectionMethod(null);
      setErrorMessage(friendlyError(error));
    } finally {
      setConnecting(false);
    }
  }

  function clearConnection(message: string) {
    setCalendarNavigation(null); setProjectFocusRequest(null); setReportProjectId("");
    adapterRef.current = null;
    moduleLoaderRef.current.reset();
    setVisitedWorkspaceTabs(new Set());
    setConnection(null);
    setConnectionMethod(null);
    setToken("");
    clearCaptureDraft();
    clearIdeaDraft();
    captureSubmissionRef.current = null;
    ideaSubmissionRef.current = null;
    clearCollections();
    travel.clear();
    notices.clear();
    training.clear();
    setTaskTitle("");
    setTaskProjectId("");
    setProjectName("");
    setProjectTargetDate("");
    setProjectView("current");
    setTaskView("open");
    setCaptureView("inbox");
    setDashboardDirty(false);
    setEditingDashboard(false);
    setSavedCapture(null);
    setExportResult(null);
    setRestoreResult(null);
    setMigrationDryRun(null);
    setRestorePackage(null);
    setRestorePlan(null);
    setRestoreConfirmation("");
    setRestoreCommitSha(null);
    restoreAdapterRef.current = null;
    setExportProgress("");
    setConfirmingRevokeAll(false);
    setErrorMessage("");
    setStatusMessage(message);
  }

  async function disconnect() {
    if (connectionMethod === "github-app") {
      const csrf = readCookie("__Host-pw_csrf");
      if (csrf) {
        try {
          await fetch("/auth/logout", {
            method: "POST",
            credentials: "same-origin",
            headers: { "x-pw-csrf": csrf },
          });
        } catch {
          // Local credentials are still cleared even if the network logout cannot complete.
        }
      }
    }
    clearConnection("已退出当前设备；页面中的令牌和私人内容已清除。");
  }

  async function revokeAllSessions() {
    if (connectionMethod !== "github-app" || revokingAll) return;
    const csrf = readCookie("__Host-pw_csrf");
    if (!csrf) {
      setConfirmingRevokeAll(false);
      setErrorMessage("登录会话缺少安全校验信息，请刷新页面后重试。");
      return;
    }

    setRevokingAll(true);
    setErrorMessage("");
    try {
      const response = await fetch("/auth/logout-all", {
        method: "POST",
        credentials: "same-origin",
        headers: { "x-pw-csrf": csrf },
      });
      if (!response.ok) throw new Error("SessionRevocationFailed");
      clearConnection("已撤销全部设备会话；所有设备需要重新使用 GitHub 登录。");
    } catch {
      setErrorMessage("无法撤销全部设备会话，请稍后重试。");
    } finally {
      setRevokingAll(false);
    }
  }

  async function saveCapture(ideaText?: string) {
    const adapter = adapterRef.current;
    const directIdea = ideaText !== undefined;
    const submittedDraft = directIdea ? { ...ideaDraft, text: ideaText, kind: "idea" as const, date: null, time: null, endTime: null } : captureDraft;
    const submissionRef = directIdea ? ideaSubmissionRef : captureSubmissionRef;
    const text = directIdea ? submittedDraft.text : submittedDraft.text.trim();
    if (!adapter || !connection || !text.trim() || captureWriteRef.current || online === false) return false;
    captureWriteRef.current = true;
    setSaving(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      // Retry identity follows the user's draft, not date suggestions refreshed at midnight.
      const fingerprint = JSON.stringify({ repository: connection.repository, ownerId: connection.ownerId, timezone: connection.timezone, draft: submittedDraft });
      const retry = submissionRef.current?.fingerprint === fingerprint;
      if (!retry) {
        const timestamp = new Date().toISOString();
        const suffix = `${timestamp.replaceAll(/\D/g, "").slice(0, 17)}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
        const today = localDateInTimezone(connection.timezone, new Date(timestamp));
        const fields: CaptureFields = directIdea ? { rawText: text, kind: "idea", date: null, time: null, endTime: null, timezone: connection.timezone, ideaCategory: ideaDraft.ideaCategory ?? "auto" } : captureFields.kind === "journal" && captureDraft.date == null ? { ...captureFields, date: today } : captureFields;
        submissionRef.current = { fingerprint, submission: prepareCaptureSubmission(fields, { ownerId: connection.ownerId, suffix, timestamp, today }) };
      }
      const submission = submissionRef.current!.submission;
      const result = await writeCaptureSubmission(adapter, submission, retry);
      if (adapter !== adapterRef.current) return false;
      const synced = { record: submission.record, path: result.path, blobSha: result.blobSha };
      if (synced.record.entity_type === "task") {
        setTaskFiles((current) => [{ ...synced, record: synced.record as TaskRecord }, ...current.filter((item) => item.record.id !== synced.record.id)]);
        setTaskView("open");
      }
      else if (synced.record.entity_type === "calendar_event") setCalendarEventFiles((current) => [{ ...synced, record: synced.record as CalendarEventRecord }, ...current.filter((item) => item.record.id !== synced.record.id)]);
      else if (synced.record.entity_type === "journal_entry") rememberJournalEntry({ ...synced, record: synced.record as JournalEntryRecord }, adapter);
      else setCaptureFiles((current) => [{ ...synced, record: synced.record as CaptureRecord }, ...current.filter((item) => item.record.id !== synced.record.id)]);
      if (directIdea) clearIdeaDraft(ideaDraft);
      else clearCaptureDraft(captureDraft);
      submissionRef.current = null;
      setSavedCapture({ path: result.path, commitSha: result.commitSha, text, label: submission.label, tab: submission.tab });
      setCaptureView("inbox");
      setStatusMessage(`已保存到${submission.label}，其他设备刷新后可读取。`);
      return true;
    } catch (error) {
      if (adapter === adapterRef.current) setErrorMessage(error instanceof Error && error.message === "JOURNAL_DATE_NOT_WRITABLE" ? "日记只能写今天或昨天，请调整日记日期。草稿已保留。" : error instanceof Error && error.message.startsWith("CAPTURE_") ? "请检查内容、日期和时间后重试。草稿已保留。" : friendlyError(error));
      return false;
    } finally {
      captureWriteRef.current = false;
      setSaving(false);
    }
  }

  async function persistCaptureChange(item: SyncedCapture, build: () => CaptureRecord, operation: string) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || captureWriteRef.current || online === false) return false;
    captureWriteRef.current = true;
    setSavingCaptureId(item.record.id);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const updated = build();
      const saved = await writeCaptureChange({
        adapter, source: item, updated, operation, optimistic: operation !== "edit",
        isCurrent: () => adapter === adapterRef.current, onChange: setCaptureFiles,
      });
      if (!saved) return false;
      setStatusMessage("随手记修改已保存，其他设备刷新后即可查看。");
      return true;
    } catch (error) {
      if (adapter === adapterRef.current) setErrorMessage(friendlyError(error));
      return false;
    } finally {
      captureWriteRef.current = false;
      setSavingCaptureId(null);
    }
  }

  async function updateCaptureLifecycle(item: SyncedCapture, operation: CaptureOperation) {
    if (item.record.data.routed_to) return;
    await persistCaptureChange(item, () => {
      const timestamp = new Date().toISOString();
      return operation === "archive" || operation === "unarchive"
        ? updateWorkspaceRecord(item.record, { ...item.record.data, status: operation === "archive" ? "archived" : "inbox" }, timestamp)
        : setWorkspaceRecordDeleted(item.record, operation === "trash" ? timestamp : null, timestamp);
    }, operation);
  }

  async function editCapture(item: SyncedCapture, fields: CaptureFields) {
    if (item.record.data.routed_to) return false;
    if (fields.kind === "note" || fields.kind === "idea") {
      const saved = await persistCaptureChange(item, () => updateCaptureDetails(item.record, fields), "edit");
      if (saved && fields.kind === "idea") { setStatusMessage("已保存到顶部“想法”模块。"); selectWorkspaceTab("ideas"); }
      return saved;
    }
    const adapter = adapterRef.current;
    if (!adapter || !connection || captureWriteRef.current || online === false) return false;
    captureWriteRef.current = true; setSavingCaptureId(item.record.id); setErrorMessage(""); setStatusMessage("");
    try {
      const result = await transferCapture(adapter, item, fields, { ownerId: connection.ownerId, timestamp: new Date().toISOString(), today: localDateInTimezone(connection.timezone) });
      if (adapter !== adapterRef.current) return false;
      setCaptureFiles((current) => current.map((candidate) => candidate.record.id === item.record.id ? result.source : candidate));
      const synced = { record: result.destination.record, path: result.destination.path, blobSha: result.destinationBlobSha };
      if (synced.record.entity_type === "task") {
        setTaskFiles((current) => [{ ...synced, record: synced.record as TaskRecord }, ...current.filter((candidate) => candidate.record.id !== synced.record.id)]);
        setTaskView("open");
      } else if (synced.record.entity_type === "calendar_event") setCalendarEventFiles((current) => [{ ...synced, record: synced.record as CalendarEventRecord }, ...current.filter((candidate) => candidate.record.id !== synced.record.id)]);
      else if (synced.record.entity_type === "journal_entry") rememberJournalEntry({ ...synced, record: synced.record as JournalEntryRecord }, adapter);
      setStatusMessage(`已转入${result.destination.label}模块，原随手记已归档。`);
      selectWorkspaceTab(result.destination.tab);
      return true;
    } catch (error) {
      if (adapter === adapterRef.current) setErrorMessage(error instanceof Error && error.message === "JOURNAL_DATE_NOT_WRITABLE" ? "日记只能写今天或昨天，请调整日期；编辑内容已保留。" : error instanceof Error && error.message.startsWith("CAPTURE_") ? "请检查内容、日期和时间后重试；编辑内容已保留。" : friendlyError(error));
      return false;
    } finally { captureWriteRef.current = false; setSavingCaptureId(null); }
  }

  async function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const adapter = adapterRef.current;
    const title = taskTitle.trim();
    if (!adapter || !connection || !title || savingTask || online === false) return;
    setSavingTask(true);
    setErrorMessage("");
    setStatusMessage("");
    const timestamp = new Date().toISOString();
    const timePart = timestamp.replaceAll(/\D/g, "").slice(0, 17);
    const id = `task_${timePart}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
    const data: TaskData = {
      title,
      category: taskCategory,
      project_id: taskProjectId || null,
      parent_task_id: null,
      status: "todo",
      priority: taskPriority,
      planned_start_at: null,
      planned_end_at: null,
      due_at: taskDueDate || null,
      due_timezone: connection.timezone,
      is_due_date_only: true,
      estimated_duration_minutes: null,
      actual_duration_minutes: null,
      tags: [],
      notes_markdown: "",
      completed_at: null,
      cancelled_at: null,
    };
    const record = createWorkspaceRecord({
      entityType: "task",
      id,
      ownerId: connection.ownerId,
      timestamp,
      data,
    });
    const path = recordPath("task", id);
    try {
      const result = await adapter.writeText({
        path,
        text: serializeRecord(record),
        message: `task: create ${id}`,
      });
      setTaskTitle("");
      setTaskFiles((current) => [{ record, path: result.path, blobSha: result.blobSha }, ...current]);
      setTaskView("open");
      setStatusMessage("任务已保存到 Private 数据仓库；今日或逾期任务会立即进入 Dashboard。");
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setSavingTask(false);
    }
  }

  async function saveCalendarEvent(fields: CalendarEventFields) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || calendarWriteRef.current || savingCalendarEvent || savingCalendarEventId || online === false) return false;
    if (fields.linkedTaskId && !taskFiles.some((item) => item.record.id === fields.linkedTaskId && item.record.deleted_at === null)) {
      setErrorMessage("关联 Task 已不在当前数据中，请刷新后重新选择；未写入 CalendarEvent。");
      return false;
    }
    if (!canLinkCalendarProject(fields.projectId ?? null, projectFiles.map((project) => project.record), null)) {
      setErrorMessage("所属项目已不可用，请刷新后重新选择；日程尚未保存。");
      return false;
    }
    calendarWriteRef.current = true;
    setSavingCalendarEvent(true);
    setErrorMessage("");
    setStatusMessage("");
    const timestamp = new Date().toISOString();
    const timePart = timestamp.replaceAll(/\D/g, "").slice(0, 17);
    const id = `calendar_event_${timePart}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
    try {
      const window = captureScheduleWindow(fields.localDate, fields.allDay ? null : fields.startTime, fields.allDay ? null : fields.endTime, connection.timezone);
      const record = createWorkspaceRecord({
        entityType: "calendar_event",
        id,
        ownerId: connection.ownerId,
        timestamp,
        data: { ...createCalendarEventData({
          title: fields.title,
          eventType: fields.eventType,
          startAt: window.startAt,
          endAt: window.endAt,
          timezone: connection.timezone,
          localDate: fields.localDate,
          linkedTaskId: fields.linkedTaskId,
          projectId: fields.projectId,
          reminderOffsetsMinutes: fields.reminderOffsetsMinutes,
        }), all_day: window.allDay, local_end_date: window.localEndDate },
      });
      const result = await adapter.writeText({
        path: recordPath("calendar_event", id),
        text: serializeRecord(record),
        message: `calendar: create ${id}`,
      });
      setCalendarEventFiles((current) => [...current, { record, path: result.path, blobSha: result.blobSha }]);
      setStatusMessage(fields.linkedTaskId
        ? "时间块已保存；关联 Task 只作为引用，DDL、状态和耗时均未改写。"
        : "内部日程已保存到 Private 数据仓库。");
      return true;
    } catch (error) {
      setErrorMessage(error instanceof Error && error.message.startsWith("INVALID_CALENDAR")
        ? "日程日期、时间或时区无效，未写入任何数据。"
        : friendlyError(error));
      return false;
    } finally {
      calendarWriteRef.current = false;
      setSavingCalendarEvent(false);
    }
  }

  async function saveCalendarEventEdit(item: SyncedCalendarEvent, fields: CalendarEventFields) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || calendarWriteRef.current || savingCalendarEvent || savingCalendarEventId || online === false) return false;
    if (fields.linkedTaskId && !taskFiles.some((candidate) => candidate.record.id === fields.linkedTaskId && candidate.record.deleted_at === null)) {
      setErrorMessage("关联 Task 已不在当前数据中，请刷新后重新选择；未改写 CalendarEvent。");
      return false;
    }
    if (!canLinkCalendarProject(fields.projectId ?? null, projectFiles.map((project) => project.record), calendarEventProjectId(item.record, taskFiles.map((task) => task.record)))) {
      setErrorMessage("所属项目已不可用，请刷新后重新选择；日程尚未保存。");
      return false;
    }
    calendarWriteRef.current = true;
    setSavingCalendarEventId(item.record.id);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const window = captureScheduleWindow(fields.localDate, fields.allDay ? null : fields.startTime, fields.allDay ? null : fields.endTime, connection.timezone);
      const modified = updateCalendarEventDetails(item.record, {
        title: fields.title,
        eventType: fields.eventType,
        startAt: window.startAt,
        endAt: window.endAt,
        timezone: connection.timezone,
        localDate: fields.localDate,
        linkedTaskId: fields.linkedTaskId,
          projectId: fields.projectId,
        reminderOffsetsMinutes: fields.reminderOffsetsMinutes,
      });
      const updated = { ...modified, data: { ...modified.data, all_day: window.allDay, local_end_date: window.localEndDate } };
      const result = await adapter.writeText({
        path: item.path,
        text: serializeRecord(updated),
        message: `calendar: edit ${item.record.id}`,
        expectedBlobSha: item.blobSha,
      });
      setCalendarEventFiles((current) => current.map((candidate) => candidate.record.id === item.record.id
        ? { record: updated, path: result.path, blobSha: result.blobSha }
        : candidate));
      setStatusMessage("日程修改已保存；关联 Task 未被改写，Git 历史和旧 blob SHA 冲突保护保持启用。");
      return true;
    } catch (error) {
      setErrorMessage(error instanceof Error && error.message.startsWith("INVALID_CALENDAR")
        ? "日程日期、时间或时区无效，未写入任何数据。"
        : friendlyError(error));
      return false;
    } finally {
      calendarWriteRef.current = false;
      setSavingCalendarEventId(null);
    }
  }

  async function updateCalendarEventLifecycle(item: SyncedCalendarEvent, operation: "cancel" | "reopen") {
    const adapter = adapterRef.current;
    if (!adapter || !connection || calendarWriteRef.current || savingCalendarEvent || savingCalendarEventId || online === false) return;
    calendarWriteRef.current = true;
    setSavingCalendarEventId(item.record.id);
    setErrorMessage("");
    setStatusMessage("");
    const updated = setCalendarEventStatus(item.record, operation === "cancel" ? "cancelled" : "confirmed");
    try {
      const result = await adapter.writeText({
        path: item.path,
        text: serializeRecord(updated),
        message: `calendar: ${operation} ${item.record.id}`,
        expectedBlobSha: item.blobSha,
      });
      setCalendarEventFiles((current) => current.map((candidate) => candidate.record.id === item.record.id
        ? { record: updated, path: result.path, blobSha: result.blobSha }
        : candidate));
      setStatusMessage(operation === "cancel"
        ? "日程已取消；记录和 Git 历史仍保留，可从“已取消”视图恢复。"
        : "日程已恢复为已安排；关联 Task 的状态、DDL 和耗时均未改写。");
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      calendarWriteRef.current = false;
      setSavingCalendarEventId(null);
    }
  }

  async function updateCalendarEventDeletion(item: SyncedCalendarEvent, operation: "trash" | "restore") {
    const adapter = adapterRef.current;
    if (!adapter || !connection || calendarWriteRef.current || savingCalendarEvent || savingCalendarEventId || online === false) return;
    calendarWriteRef.current = true;
    setSavingCalendarEventId(item.record.id);
    setErrorMessage("");
    setStatusMessage("");
    const timestamp = new Date().toISOString();
    const updated = setWorkspaceRecordDeleted(item.record, operation === "trash" ? timestamp : null, timestamp);
    try {
      const result = await adapter.writeText({
        path: item.path,
        text: serializeRecord(updated),
        message: `calendar: ${operation} ${item.record.id}`,
        expectedBlobSha: item.blobSha,
      });
      setCalendarEventFiles((current) => current.map((candidate) => candidate.record.id === item.record.id
        ? { record: updated, path: result.path, blobSha: result.blobSha }
        : candidate));
      setStatusMessage(operation === "trash"
        ? "日程已移到回收站；原状态和 Git 历史均保留，可随时恢复。"
        : "日程已从回收站恢复到原状态；关联 Task 未被改写。");
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      calendarWriteRef.current = false;
      setSavingCalendarEventId(null);
    }
  }

  async function updateCalendarEventCompletion(item: SyncedCalendarEvent, completed: boolean) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || calendarWriteRef.current || savingCalendarEvent || savingCalendarEventId || loadingCalendarEvents || online === false
      || item.record.deleted_at !== null || item.record.data.status !== "confirmed" || item.record.data.completed === completed) return;
    const updated = setCalendarEventCompleted(item.record, completed);
    calendarWriteRef.current = true;
    setSavingCalendarEventId(item.record.id);
    setErrorMessage("");
    setStatusMessage("");
    setCalendarEventFiles((current) => current.map((candidate) => candidate.record.id === item.record.id
      ? { ...candidate, record: updated } : candidate));
    try {
      const result = await adapter.writeText({
        path: item.path,
        text: serializeRecord(updated),
        message: `calendar: ${completed ? "complete" : "uncomplete"} ${item.record.id}`,
        expectedBlobSha: item.blobSha,
      });
      if (adapter !== adapterRef.current) return;
      setCalendarEventFiles((current) => current.map((candidate) => candidate.record.id === item.record.id
        ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      setStatusMessage(completed ? "日程已完成；关联待办保持原状态。" : "日程已取消完成；关联待办保持原状态。");
    } catch (error) {
      if (adapter !== adapterRef.current) return;
      setCalendarEventFiles((current) => current.map((candidate) => candidate.record === updated ? item : candidate));
      setErrorMessage(`日程完成状态未保存，已恢复原状态。${friendlyError(error)}`);
    } finally {
      calendarWriteRef.current = false;
      setSavingCalendarEventId(null);
    }
  }

  async function saveProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const adapter = adapterRef.current;
    if (!adapter || !connection || !projectName.trim() || savingProject || online === false) return null;
    setSavingProject(true);
    setErrorMessage("");
    setStatusMessage("");
    const timestamp = new Date().toISOString();
    const timePart = timestamp.replaceAll(/\D/g, "").slice(0, 17);
    const id = `project_${timePart}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
    try {
      const record = createWorkspaceRecord({
        entityType: "project",
        id,
        ownerId: connection.ownerId,
        timestamp,
        data: createProjectData(projectName, projectTargetDate || null),
      });
      const result = await adapter.writeText({
        path: recordPath("project", id),
        text: serializeRecord(record),
        message: `project: create ${id}`,
      });
      setProjectName("");
      setProjectTargetDate("");
      setProjectFiles((current) => [{ record, path: result.path, blobSha: result.blobSha }, ...current]);
      setProjectView("current");
      await appendProjectActivity({ projectId: id, eventType: "project.created", changeSummary: { name: record.data.name, status: record.data.status }, sourceRef: id, timestamp });
      setStatusMessage("项目已保存；进度将按未删除、未取消、未归档的关联任务事实计算。");
      return id;
    } catch (error) {
      setErrorMessage(friendlyError(error));
      return null;
    } finally {
      setSavingProject(false);
    }
  }

  async function appendProjectActivity(input: {
    projectId: string;
    eventType: string;
    changeSummary: ActivityChangeSummary;
    sourceRef?: string | null;
    timestamp?: string;
  }) {
    const adapter = adapterRef.current;
    if (!adapter || !connection) {
      setErrorMessage("主操作已成功，但当前连接已失效，Activity Log 未写入；Git 历史仍保留主操作事实。");
      return false;
    }
    const timestamp = input.timestamp ?? new Date().toISOString();
    const timePart = timestamp.replaceAll(/\D/g, "").slice(0, 17);
    const id = `activity_${timePart}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
    try {
      const record = createWorkspaceRecord({
        entityType: "activity_event",
        id,
        ownerId: connection.ownerId,
        timestamp,
        data: createActivityEventData({
          projectId: input.projectId,
          eventType: input.eventType,
          occurredAt: timestamp,
          actorId: connection.ownerId,
          changeSummary: input.changeSummary,
          sourceRef: input.sourceRef,
        }),
      });
      const result = await adapter.writeText({
        path: recordPath("activity_event", id),
        text: serializeRecord(record),
        message: `activity: ${input.eventType} ${input.projectId}`,
      });
      setActivityEventFiles((current) => [{ record, path: result.path, blobSha: result.blobSha }, ...current]);
      return true;
    } catch (error) {
      setErrorMessage(`主操作已成功，但 Activity Log 未写入：${friendlyError(error)} Git 历史仍保留主操作事实。`);
      return false;
    }
  }

  async function updateProjectLifecycle(
    item: SyncedProject,
    operation: "pause" | "resume" | "complete" | "reopen" | "cancel" | "archive",
  ) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingProjectId || online === false) return;
    setSavingProjectId(item.record.id);
    setErrorMessage("");
    setStatusMessage("");
    const nextStatus = {
      pause: "on_hold",
      resume: "active",
      complete: "completed",
      reopen: "active",
      cancel: "cancelled",
      archive: "archived",
    } as const;
    const updated = setProjectStatus(item.record, nextStatus[operation]);
    try {
      const result = await adapter.writeText({
        path: item.path,
        text: serializeRecord(updated),
        message: `project: ${operation} ${item.record.id}`,
        expectedBlobSha: item.blobSha,
      });
      setProjectFiles((current) => current.map((candidate) => candidate.record.id === item.record.id
        ? { record: updated, path: result.path, blobSha: result.blobSha }
        : candidate));
      if (taskProjectId === item.record.id && !["active", "planned", "on_hold"].includes(updated.data.status)) setTaskProjectId("");
      await appendProjectActivity({ projectId: item.record.id, eventType: "project.status_changed", changeSummary: { from: item.record.data.status, to: updated.data.status }, sourceRef: item.record.id, timestamp: updated.updated_at });
      setStatusMessage({
        pause: "项目已暂停；关联任务保持原状态。",
        resume: "项目已恢复进行；关联任务关系保持不变。",
        complete: "项目已完成；完成时间和 Git 历史已保留。",
        reopen: "项目已重新打开；完成时间已清空，历史版本仍保留。",
        cancel: "项目已取消；关联任务没有被自动取消。",
        archive: "项目已归档；关联任务和 Git 历史保持不变。",
      }[operation]);
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setSavingProjectId(null);
    }
  }

  async function saveProjectEdit(item: SyncedProject, details: ProjectEditableFields) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingProjectId || online === false) return false;
    setSavingProjectId(item.record.id);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const updated = updateProjectDetails(item.record, details);
      const result = await adapter.writeText({
        path: item.path,
        text: serializeRecord(updated),
        message: `project: edit ${item.record.id}`,
        expectedBlobSha: item.blobSha,
      });
      setProjectFiles((current) => current.map((candidate) => candidate.record.id === item.record.id
        ? { record: updated, path: result.path, blobSha: result.blobSha }
        : candidate));
      await appendProjectActivity({ projectId: item.record.id, eventType: "project.updated", changeSummary: { name: updated.data.name, start_date: updated.data.start_date, target_date: updated.data.target_date, progress_mode: updated.data.progress_mode }, sourceRef: item.record.id, timestamp: updated.updated_at });
      setStatusMessage("项目基本信息与进度口径已保存；生命周期和 Git 历史保持不变。");
      return true;
    } catch (error) {
      setErrorMessage(friendlyError(error));
      return false;
    } finally {
      setSavingProjectId(null);
    }
  }

  async function saveProjectPhase(project: SyncedProject, rawName: string) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingProjectPhaseProjectId || online === false) return false;
    setSavingProjectPhaseProjectId(project.record.id);
    setErrorMessage("");
    setStatusMessage("");
    const timestamp = new Date().toISOString();
    const timePart = timestamp.replaceAll(/\D/g, "").slice(0, 17);
    const id = `phase_${timePart}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
    const projectPhases = projectPhaseFiles.filter((item) => item.record.deleted_at === null && item.record.data.project_id === project.record.id);
    const sortOrder = projectPhases.reduce((maximum, item) => Math.max(maximum, item.record.data.sort_order), 0) + 10;
    try {
      const record = createWorkspaceRecord({
        entityType: "project_phase",
        id,
        ownerId: connection.ownerId,
        timestamp,
        data: createProjectPhaseData({ projectId: project.record.id, name: rawName, sortOrder, timestamp }),
      });
      const result = await adapter.writeText({
        path: recordPath("project_phase", id),
        text: serializeRecord(record),
        message: `project phase: create ${id}`,
      });
      setProjectPhaseFiles((current) => [...current, { record, path: result.path, blobSha: result.blobSha }]);
      await appendProjectActivity({ projectId: project.record.id, eventType: "project_phase.created", changeSummary: { name: record.data.name, sort_order: record.data.sort_order }, sourceRef: id, timestamp });
      setStatusMessage("项目阶段已保存；选择“设为当前”后才会更新 Project 引用。");
      return true;
    } catch (error) {
      setErrorMessage(friendlyError(error));
      return false;
    } finally {
      setSavingProjectPhaseProjectId(null);
    }
  }

  async function setCurrentProjectPhase(project: SyncedProject, phase: SyncedProjectPhase) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingProjectId || online === false || phase.record.data.project_id !== project.record.id) return;
    setSavingProjectId(project.record.id);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const updated = updateProjectCurrentPhase(project.record, phase.record.id);
      const result = await adapter.writeText({
        path: project.path,
        text: serializeRecord(updated),
        message: `project: set current phase ${project.record.id}`,
        expectedBlobSha: project.blobSha,
      });
      setProjectFiles((current) => current.map((candidate) => candidate.record.id === project.record.id
        ? { record: updated, path: result.path, blobSha: result.blobSha }
        : candidate));
      await appendProjectActivity({ projectId: project.record.id, eventType: "project.phase_changed", changeSummary: { from: project.record.data.current_phase_id, to: phase.record.id, phase_name: phase.record.data.name }, sourceRef: phase.record.id, timestamp: updated.updated_at });
      setStatusMessage(`当前阶段已切换为“${phase.record.data.name}”；阶段文件和 Project 引用均保留独立历史。`);
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setSavingProjectId(null);
    }
  }

  async function saveMilestone(project: SyncedProject, rawTitle: string, targetDate: string) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingMilestoneProjectId || online === false) return false;
    setSavingMilestoneProjectId(project.record.id);
    setErrorMessage("");
    setStatusMessage("");
    const timestamp = new Date().toISOString();
    const timePart = timestamp.replaceAll(/\D/g, "").slice(0, 17);
    const id = `milestone_${timePart}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
    const projectMilestones = milestoneFiles.filter((item) => item.record.deleted_at === null && item.record.data.project_id === project.record.id);
    const sortOrder = projectMilestones.reduce((maximum, item) => Math.max(maximum, item.record.data.sort_order), 0) + 10;
    try {
      const record = createWorkspaceRecord({
        entityType: "milestone",
        id,
        ownerId: connection.ownerId,
        timestamp,
        data: createMilestoneData({ projectId: project.record.id, title: rawTitle, targetDate: targetDate || null, sortOrder }),
      });
      const result = await adapter.writeText({
        path: recordPath("milestone", id),
        text: serializeRecord(record),
        message: `milestone: create ${id}`,
      });
      setMilestoneFiles((current) => [...current, { record, path: result.path, blobSha: result.blobSha }]);
      await appendProjectActivity({ projectId: project.record.id, eventType: "milestone.created", changeSummary: { title: record.data.title, target_date: record.data.target_date, weight: record.data.weight }, sourceRef: id, timestamp });
      setStatusMessage("里程碑已保存；项目进度仍按关联任务事实计算。");
      return true;
    } catch (error) {
      setErrorMessage(friendlyError(error));
      return false;
    } finally {
      setSavingMilestoneProjectId(null);
    }
  }

  async function updateMilestoneLifecycle(item: SyncedMilestone, operation: "complete" | "reopen" | "cancel") {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingMilestoneId || online === false) return;
    setSavingMilestoneId(item.record.id);
    setErrorMessage("");
    setStatusMessage("");
    const nextStatus = { complete: "completed", reopen: "open", cancel: "cancelled" } as const;
    const updated = setMilestoneStatus(item.record, nextStatus[operation]);
    try {
      const result = await adapter.writeText({
        path: item.path,
        text: serializeRecord(updated),
        message: `milestone: ${operation} ${item.record.id}`,
        expectedBlobSha: item.blobSha,
      });
      setMilestoneFiles((current) => current.map((candidate) => candidate.record.id === item.record.id
        ? { record: updated, path: result.path, blobSha: result.blobSha }
        : candidate));
      await appendProjectActivity({ projectId: item.record.data.project_id, eventType: "milestone.status_changed", changeSummary: { title: item.record.data.title, from: item.record.data.status, to: updated.data.status }, sourceRef: item.record.id, timestamp: updated.updated_at });
      setStatusMessage({
        complete: "里程碑已完成；完成时间与 Git 历史已保留。",
        reopen: "里程碑已重新打开；完成时间已清空，历史版本仍保留。",
        cancel: "里程碑已取消；项目和关联任务没有被自动修改。",
      }[operation]);
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setSavingMilestoneId(null);
    }
  }

  async function saveProjectNote(project: SyncedProject, details: ProjectNoteEditableFields) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingProjectNoteProjectId || online === false) return false;
    setSavingProjectNoteProjectId(project.record.id);
    setErrorMessage("");
    setStatusMessage("");
    const timestamp = new Date().toISOString();
    const timePart = timestamp.replaceAll(/\D/g, "").slice(0, 17);
    const id = `project_note_${timePart}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
    try {
      const record = createWorkspaceRecord({
        entityType: "project_note",
        id,
        ownerId: connection.ownerId,
        timestamp,
        data: createProjectNoteData({
          projectId: project.record.id,
          title: details.title,
          bodyMarkdown: details.body_markdown,
          noteDate: details.note_date,
        }),
      });
      const result = await adapter.writeText({
        path: recordPath("project_note", id),
        text: serializeRecord(record),
        message: `project note: create ${id}`,
      });
      setProjectNoteFiles((current) => [{ record, path: result.path, blobSha: result.blobSha }, ...current]);
      await appendProjectActivity({ projectId: project.record.id, eventType: "project_note.created", changeSummary: { title: record.data.title, note_date: record.data.note_date }, sourceRef: id, timestamp });
      setStatusMessage("工作笔记已保存。");
      return true;
    } catch (error) {
      setErrorMessage(friendlyError(error));
      return false;
    } finally {
      setSavingProjectNoteProjectId(null);
    }
  }

  async function saveProjectNoteEdit(item: SyncedProjectNote, details: ProjectNoteEditableFields) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingProjectNoteId || online === false) return false;
    setSavingProjectNoteId(item.record.id);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const updated = updateProjectNoteDetails(item.record, details);
      const result = await adapter.writeText({
        path: item.path,
        text: serializeRecord(updated),
        message: `project note: edit ${item.record.id}`,
        expectedBlobSha: item.blobSha,
      });
      setProjectNoteFiles((current) => current.map((candidate) => candidate.record.id === item.record.id
        ? { record: updated, path: result.path, blobSha: result.blobSha }
        : candidate));
      await appendProjectActivity({ projectId: item.record.data.project_id, eventType: "project_note.updated", changeSummary: { title: updated.data.title, note_date: updated.data.note_date }, sourceRef: item.record.id, timestamp: updated.updated_at });
      setStatusMessage("工作笔记已更新。");
      return true;
    } catch (error) {
      setErrorMessage(friendlyError(error));
      return false;
    } finally {
      setSavingProjectNoteId(null);
    }
  }

  async function saveProjectFileReference(project: SyncedProject, fields: ProjectFileReferenceFields) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingProjectFileReferenceProjectId || online === false) return false;
    setSavingProjectFileReferenceProjectId(project.record.id);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const timestamp = new Date().toISOString();
      const timePart = timestamp.replaceAll(/\D/g, "").slice(0, 17);
      const id = `project_file_${timePart}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
      const record = createWorkspaceRecord({
        entityType: "project_file_reference",
        id,
        ownerId: connection.ownerId,
        timestamp,
        data: createProjectFileReferenceData(project.record.id, fields),
      });
      const result = await adapter.writeText({
        path: recordPath("project_file_reference", id),
        text: serializeRecord(record),
        message: `project file: create ${id}`,
      });
      setProjectFileReferenceFiles((current) => [{ record, path: result.path, blobSha: result.blobSha }, ...current]);
      await appendProjectActivity({ projectId: project.record.id, eventType: "project_file_reference.created", changeSummary: { title: record.data.title }, sourceRef: id, timestamp });
      setStatusMessage("项目文件引用已保存为独立元数据；外部文件本体没有复制到仓库。");
      return true;
    } catch (error) {
      setErrorMessage(friendlyError(error));
      return false;
    } finally {
      setSavingProjectFileReferenceProjectId(null);
    }
  }

  async function updateProjectDeletion(item: SyncedProject, operation: "trash" | "restore") {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingProjectId || online === false) return;
    setSavingProjectId(item.record.id);
    setErrorMessage("");
    setStatusMessage("");
    const timestamp = new Date().toISOString();
    const updated = setWorkspaceRecordDeleted(item.record, operation === "trash" ? timestamp : null, timestamp);
    try {
      const result = await adapter.writeText({
        path: item.path,
        text: serializeRecord(updated),
        message: `project: ${operation} ${item.record.id}`,
        expectedBlobSha: item.blobSha,
      });
      setProjectFiles((current) => current.map((candidate) => candidate.record.id === item.record.id
        ? { record: updated, path: result.path, blobSha: result.blobSha }
        : candidate));
      if (operation === "trash" && taskProjectId === item.record.id) setTaskProjectId("");
      await appendProjectActivity({ projectId: item.record.id, eventType: operation === "trash" ? "project.trashed" : "project.restored", changeSummary: { deleted_at: updated.deleted_at }, sourceRef: item.record.id, timestamp: updated.updated_at });
      setStatusMessage(operation === "trash"
        ? "项目已移到回收站；关联任务只会暂时显示为项目不可用，不会被删除。"
        : "项目已从回收站恢复；关联任务关系会自动重新显示。");
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setSavingProjectId(null);
    }
  }

  async function updateTaskLifecycle(
    item: SyncedTask,
    operation: "complete" | "reopen" | "cancel" | "archive",
  ) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingTaskId || online === false) return;
    setSavingTaskId(item.record.id);
    setErrorMessage("");
    setStatusMessage("");
    const nextStatus = {
      complete: "done",
      reopen: "todo",
      cancel: "cancelled",
      archive: "archived",
    } as const;
    const updated = setTaskStatus(item.record, nextStatus[operation]);
    try {
      const result = await adapter.writeText({
        path: item.path,
        text: serializeRecord(updated),
        message: `task: ${operation} ${item.record.id}`,
        expectedBlobSha: item.blobSha,
      });
      setTaskFiles((current) => current.map((candidate) => candidate.record.id === item.record.id
        ? { record: updated, path: result.path, blobSha: result.blobSha }
        : candidate));
      setStatusMessage({
        complete: "任务已完成；完成时间和 Git 历史已保留。",
        reopen: "任务已恢复为待办；请在其他设备刷新后查看最新状态。",
        cancel: "任务已取消；取消时间和 Git 历史已保留，可随时恢复。",
        archive: "任务已归档；Git 历史已保留，可随时恢复为待办。",
      }[operation]);
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setSavingTaskId(null);
    }
  }

  async function saveSubtask(parent: SyncedTask, rawTitle: string) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingTaskId || online === false) return false;
    setSavingTaskId(parent.record.id);
    setErrorMessage("");
    setStatusMessage("");
    const timestamp = new Date().toISOString();
    const timePart = timestamp.replaceAll(/\D/g, "").slice(0, 17);
    const id = `task_${timePart}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
    try {
      const data = createSubtaskData(parent.record, rawTitle);
      const record = createWorkspaceRecord({
        entityType: "task",
        id,
        ownerId: connection.ownerId,
        timestamp,
        data,
      });
      const result = await adapter.writeText({
        path: recordPath("task", id),
        text: serializeRecord(record),
        message: `task: create subtask ${id}`,
      });
      setTaskFiles((current) => [{ record, path: result.path, blobSha: result.blobSha }, ...current]);
      setTaskView("open");
      setStatusMessage("子任务已保存；它继承父任务的分类、项目、优先级和 DDL，可继续单独编辑。");
      return true;
    } catch (error) {
      setErrorMessage(friendlyError(error));
      return false;
    } finally {
      setSavingTaskId(null);
    }
  }

  async function saveTaskEdit(item: SyncedTask, details: TaskEditableFields) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingTaskId || online === false) return false;
    setSavingTaskId(item.record.id);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const updated = updateTaskDetails(item.record, details);
      const result = await adapter.writeText({
        path: item.path,
        text: serializeRecord(updated),
        message: `task: edit ${item.record.id}`,
        expectedBlobSha: item.blobSha,
      });
      setTaskFiles((current) => current.map((candidate) => candidate.record.id === item.record.id
        ? { record: updated, path: result.path, blobSha: result.blobSha }
        : candidate));
      setStatusMessage("任务修改已保存；Git 历史和跨设备冲突保护保持启用。");
      return true;
    } catch (error) {
      setErrorMessage(friendlyError(error));
      return false;
    } finally {
      setSavingTaskId(null);
    }
  }

  async function updateTaskDeletion(item: SyncedTask, operation: "trash" | "restore") {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingTaskId || online === false) return;
    setSavingTaskId(item.record.id);
    setErrorMessage("");
    setStatusMessage("");
    const timestamp = new Date().toISOString();
    const updated = setWorkspaceRecordDeleted(
      item.record,
      operation === "trash" ? timestamp : null,
      timestamp,
    );
    try {
      const result = await adapter.writeText({
        path: item.path,
        text: serializeRecord(updated),
        message: `task: ${operation} ${item.record.id}`,
        expectedBlobSha: item.blobSha,
      });
      setTaskFiles((current) => current.map((candidate) => candidate.record.id === item.record.id
        ? { record: updated, path: result.path, blobSha: result.blobSha }
        : candidate));
      setStatusMessage(operation === "trash"
        ? "任务已移到回收站；原状态和 Git 历史均保留，可随时恢复。"
        : "任务已从回收站恢复到原状态；请在其他设备刷新后查看最新版本。");
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setSavingTaskId(null);
    }
  }

  async function saveReportDraft(report: DeterministicReport, audience: DeterministicReportAudience, markdown: string) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingReportDraft || online === false) return false;
    setSavingReportDraft(true);
    setErrorMessage("");
    setStatusMessage("");
    const timestamp = new Date().toISOString();
    const timePart = timestamp.replaceAll(/\D/g, "").slice(0, 17);
    const id = `report_draft_${timePart}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
    try {
      const record = createWorkspaceRecord({
        entityType: "report_draft",
        id,
        ownerId: connection.ownerId,
        timestamp,
        data: createReportDraftData(report, audience, markdown),
      });
      const result = await adapter.writeText({
        path: recordPath("report_draft", id),
        text: serializeRecord(record),
        message: `report: save draft ${id}`,
      });
      const saved: SyncedReportDraft = { record, path: result.path, blobSha: result.blobSha };
      setReportDraftFiles((current) => [saved, ...current]);
      setStatusMessage("ReportDraft 已保存为新的不可变事实快照；旧草稿没有被覆盖，也没有调用 AI 或自动发送。");
      return true;
    } catch (error) {
      setErrorMessage(error instanceof Error && error.message.startsWith("INVALID_REPORT_DRAFT")
        ? "报告草稿或事实快照无效，未写入任何数据。"
        : friendlyError(error));
      return false;
    } finally {
      setSavingReportDraft(false);
    }
  }

  async function saveJournalEntry(fields: { journalDate: string; dateChoice?: JournalDateChoice; bodyMarkdown: string }) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingJournalEntry || online === false) return false;
    const timestamp = new Date().toISOString();
    let dates: ReturnType<typeof resolveJournalCreateDate>;
    try { dates = resolveJournalCreateDate({ ...fields, timezone: connection.timezone, timestamp }); }
    catch { setErrorMessage("只能写今天或昨天的日记；未保存。"); return false; }
    setSavingJournalEntry(true); setErrorMessage(""); setStatusMessage("");
    const id = `journal_entry_${dates.journalDate.replaceAll("-", "")}_${timestamp.replaceAll(/\D/g, "").slice(0, 17)}_${crypto.randomUUID().replaceAll("-", "")}`;
    try {
      const { entry, file } = await createJournalEntrySingleFile(adapter, {
        ownerId: connection.ownerId, id, ...dates, timezone: connection.timezone,
        bodyMarkdown: fields.bodyMarkdown, timestamp,
      });
      if (!rememberJournalEntry({ record: entry, path: file.path, blobSha: file.blobSha }, adapter)) return false;
      setStatusMessage("日记已保存到 GitHub；日期、时间与正文已记录，版本历史由 Git 保留。");
      return true;
    } catch (error) {
      setErrorMessage(friendlyJournalWriteError(error, "create"));
      return false;
    } finally { setSavingJournalEntry(false); }
  }

  async function savePastedJournalEntries(fields: PastedJournalFields) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingJournalEntry || savingJournalEntryId || online === false) return false;
    setSavingJournalEntry(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const { entry, file } = await createPastedJournalEntriesSingleFile(adapter, {
        ...fields, ownerId: connection.ownerId, timezone: connection.timezone, timestamp: new Date().toISOString(),
      });
      if (!rememberJournalEntry({ record: entry, path: file.path, blobSha: file.blobSha }, adapter)) return false;
      setStatusMessage(`已保存 ${fields.entries.length} 条日记到 ${fields.journalDate}，按粘贴的发布时间排列。`);
      return true;
    } catch (error) {
      if (error instanceof Error && error.message === "PASTED_JOURNAL_DATE_CHANGED") {
        setErrorMessage("所选日期已超出今天或昨天，请重新选择日期并预览。");
      } else if (error instanceof Error && (error.message.startsWith("INVALID_PASTED_JOURNAL") || error.message === "INVALID_CALENDAR_LOCAL_TIME")) {
        setErrorMessage("粘贴日记的时间或正文无效，请核对预览后重试。");
      } else {
        setErrorMessage(friendlyJournalWriteError(error, "create"));
      }
      return false;
    } finally {
      setSavingJournalEntry(false);
    }
  }

  async function saveJournalEntryEdit(item: SyncedJournalEntry, fields: { bodyMarkdown: string }) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingJournalEntryId || online === false) return false;
    if (!canWriteJournalDate(item.record.data.journal_date, localDateInTimezone(connection.timezone))) {
      setErrorMessage("只能修改今天或昨天的日记；未保存。"); return false;
    }
    setSavingJournalEntryId(item.record.id); setErrorMessage(""); setStatusMessage("");
    const timestamp = new Date().toISOString();
    try {
      const { entry, file } = await updateJournalEntrySingleFile(adapter, {
        ownerId: connection.ownerId, current: item.record, path: item.path, expectedBlobSha: item.blobSha,
        todayDate: localDateInTimezone(connection.timezone), bodyMarkdown: fields.bodyMarkdown, timestamp,
      });
      if (!rememberJournalEntry({ record: entry, path: file.path, blobSha: file.blobSha }, adapter)) return false;
      setStatusMessage("日记修改已保存；日期与首次提交时间保持不变，旧版本仍保留在 Git 历史中。");
      return true;
    } catch (error) {
      setErrorMessage(friendlyJournalWriteError(error, "edit"));
      return false;
    } finally { setSavingJournalEntryId(null); }
  }

  async function saveLearningArea(fields: LearningAreaFields) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingLearningArea || online === false) return false;
    setSavingLearningArea(true); setErrorMessage(""); setStatusMessage("");
    const timestamp = new Date().toISOString();
    const id = `learning_area_${timestamp.replaceAll(/\D/g, "").slice(0, 17)}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
    try {
      const record = createWorkspaceRecord({ entityType: "learning_area", id, ownerId: connection.ownerId, timestamp, data: createLearningAreaData(fields) });
      const result = await adapter.writeText({ path: recordPath("learning_area", id), text: serializeRecord(record), message: `learning area: create ${id}` });
      setLearningAreaFiles((current) => [{ record, path: result.path, blobSha: result.blobSha }, ...current]);
      setStatusMessage("学习领域已保存到 Private GitHub；名称与类型均由你定义。");
      return true;
    } catch (error) { setErrorMessage(friendlyError(error)); return false; }
    finally { setSavingLearningArea(false); }
  }

  async function saveLearningAreaEdit(item: SyncedLearningArea, fields: LearningAreaFields) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingLearningAreaId || online === false) return false;
    setSavingLearningAreaId(item.record.id); setErrorMessage(""); setStatusMessage("");
    try {
      const updated = updateLearningAreaDetails(item.record, fields);
      const result = await adapter.writeText({ path: item.path, text: serializeRecord(updated), message: `learning area: edit ${item.record.id}`, expectedBlobSha: item.blobSha });
      setLearningAreaFiles((current) => current.map((candidate) => candidate.record.id === item.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      setStatusMessage("学习领域已更新；Git 历史和跨设备并发保护保持有效。");
      return true;
    } catch (error) { setErrorMessage(friendlyError(error)); return false; }
    finally { setSavingLearningAreaId(null); }
  }

  async function updateLearningAreaStatus(item: SyncedLearningArea, status: LearningAreaStatus) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingLearningAreaId || online === false) return;
    setSavingLearningAreaId(item.record.id); setErrorMessage(""); setStatusMessage("");
    try {
      const updated = setLearningAreaStatus(item.record, status);
      const result = await adapter.writeText({ path: item.path, text: serializeRecord(updated), message: `learning area: ${status} ${item.record.id}`, expectedBlobSha: item.blobSha });
      setLearningAreaFiles((current) => current.map((candidate) => candidate.record.id === item.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      setStatusMessage(status === "archived" ? "学习领域已归档。" : status === "on_hold" ? "学习领域已暂停。" : "学习领域已恢复进行。");
    } catch (error) { setErrorMessage(friendlyError(error)); }
    finally { setSavingLearningAreaId(null); }
  }

  async function updateLearningAreaDeletion(item: SyncedLearningArea, operation: "trash" | "restore") {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingLearningAreaId || online === false) return;
    setSavingLearningAreaId(item.record.id); setErrorMessage(""); setStatusMessage("");
    const timestamp = new Date().toISOString();
    const updated = setWorkspaceRecordDeleted(item.record, operation === "trash" ? timestamp : null, timestamp);
    try {
      const result = await adapter.writeText({ path: item.path, text: serializeRecord(updated), message: `learning area: ${operation} ${item.record.id}`, expectedBlobSha: item.blobSha });
      setLearningAreaFiles((current) => current.map((candidate) => candidate.record.id === item.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      setStatusMessage(operation === "trash" ? "学习领域已移到可恢复回收站。" : "学习领域已恢复到原状态。");
    } catch (error) { setErrorMessage(friendlyError(error)); }
    finally { setSavingLearningAreaId(null); }
  }

  function currentManageableLearningArea(areaId: string) {
    const area = learningAreaFiles.find((candidate) => candidate.record.id === areaId);
    if (!area || area.record.deleted_at !== null || area.record.data.status !== "active") throw new Error("LEARNING_GOAL_AREA_UNAVAILABLE");
    return area;
  }

  async function saveLearningGoal(fields: LearningGoalFields) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingLearningGoal || online === false) return false;
    setSavingLearningGoal(true); setErrorMessage(""); setStatusMessage("");
    const timestamp = new Date().toISOString();
    const id = `learning_goal_${timestamp.replaceAll(/\D/g, "").slice(0, 17)}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
    try {
      const area = currentManageableLearningArea(fields.learning_area_id);
      const snapshot = await adapter.readBranchSnapshot();
      const currentAreaFile = await adapter.readText(area.path, snapshot.headCommitSha);
      const currentArea = parseLearningAreaRecord(currentAreaFile.text);
      if (currentAreaFile.blobSha !== area.blobSha || currentArea.owner_id !== connection.ownerId || currentArea.deleted_at !== null || currentArea.data.status !== "active") throw new GitHubConflictError("LearningArea changed before goal creation.");
      const record = createWorkspaceRecord({ entityType: "learning_goal", id, ownerId: connection.ownerId, timestamp, data: createLearningGoalData(fields) });
      const path = recordPath("learning_goal", id);
      const result = await adapter.writeAtomicFiles({ files: [{ path, text: serializeRecord(record) }], message: `learning goal: create ${id}`, expectedHeadCommitSha: snapshot.headCommitSha, baseTreeSha: snapshot.rootTreeSha });
      setLearningGoalFiles((current) => [{ record, path, blobSha: result.files[0]!.blobSha }, ...current]);
      setStatusMessage("学习目标已原子保存到 Private GitHub；Area 引用已在同一 HEAD 上复核。");
      return true;
    } catch (error) {
      setErrorMessage(error instanceof Error && error.message === "LEARNING_GOAL_AREA_UNAVAILABLE" ? "所选学习领域已暂停、归档、删除或不可见；请刷新后选择有效领域。" : friendlyError(error));
      return false;
    } finally { setSavingLearningGoal(false); }
  }

  async function saveLearningGoalEdit(item: SyncedLearningGoal, fields: Omit<LearningGoalFields, "learning_area_id">) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingLearningGoalId || online === false) return false;
    setSavingLearningGoalId(item.record.id); setErrorMessage(""); setStatusMessage("");
    try {
      const area = currentManageableLearningArea(item.record.data.learning_area_id);
      const updated = updateLearningGoalDetails(item.record, fields);
      const result = await writeLearningChildWithParents({ adapter, ownerId: connection.ownerId, area, child: item, text: serializeRecord(updated), message: `learning goal: edit ${item.record.id}` });
      setLearningGoalFiles((current) => current.map((candidate) => candidate.record.id === item.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      setStatusMessage("学习目标已更新；Area 引用保持不变，blob SHA 并发保护有效。");
      return true;
    } catch (error) {
      setErrorMessage(error instanceof Error && error.message === "LEARNING_GOAL_AREA_UNAVAILABLE" ? "目标所属领域当前不可管理；恢复领域后再修改 Goal。" : friendlyError(error));
      return false;
    } finally { setSavingLearningGoalId(null); }
  }

  async function updateLearningGoalStatus(item: SyncedLearningGoal, status: LearningGoalStatus) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingLearningGoalId || online === false) return;
    setSavingLearningGoalId(item.record.id); setErrorMessage(""); setStatusMessage("");
    try {
      const area = currentManageableLearningArea(item.record.data.learning_area_id);
      const updated = setLearningGoalStatus(item.record, status);
      const result = await writeLearningChildWithParents({ adapter, ownerId: connection.ownerId, area, child: item, text: serializeRecord(updated), message: `learning goal: ${status} ${item.record.id}` });
      setLearningGoalFiles((current) => current.map((candidate) => candidate.record.id === item.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      setStatusMessage(status === "completed" ? "学习目标已完成。" : status === "archived" ? "学习目标已归档。" : "学习目标已恢复进行。" );
    } catch (error) { setErrorMessage(error instanceof Error && error.message === "LEARNING_GOAL_AREA_UNAVAILABLE" ? "目标所属领域当前不可管理；恢复领域后再更改 Goal。" : friendlyError(error)); }
    finally { setSavingLearningGoalId(null); }
  }

  async function updateLearningGoalDeletion(item: SyncedLearningGoal, operation: "trash" | "restore") {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingLearningGoalId || online === false) return;
    setSavingLearningGoalId(item.record.id); setErrorMessage(""); setStatusMessage("");
    try {
      const area = currentManageableLearningArea(item.record.data.learning_area_id);
      const timestamp = new Date().toISOString();
      const updated = setWorkspaceRecordDeleted(item.record, operation === "trash" ? timestamp : null, timestamp);
      const result = await writeLearningChildWithParents({ adapter, ownerId: connection.ownerId, area, child: item, text: serializeRecord(updated), message: `learning goal: ${operation} ${item.record.id}` });
      setLearningGoalFiles((current) => current.map((candidate) => candidate.record.id === item.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      setStatusMessage(operation === "trash" ? "学习目标已移到可恢复回收站。" : "学习目标已恢复到原状态。");
    } catch (error) { setErrorMessage(error instanceof Error && error.message === "LEARNING_GOAL_AREA_UNAVAILABLE" ? "目标所属领域当前不可管理；恢复领域后再更改 Goal。" : friendlyError(error)); }
    finally { setSavingLearningGoalId(null); }
  }

  function currentManageableLearningActivityParents(areaId: string, goalId: string | null) {
    const area = currentManageableLearningArea(areaId);
    const goal = goalId === null ? null : learningGoalFiles.find((candidate) => candidate.record.id === goalId);
    if (goalId !== null && (!goal || goal.record.deleted_at !== null || goal.record.data.status === "archived" || goal.record.data.learning_area_id !== areaId)) {
      throw new Error("LEARNING_ACTIVITY_PARENT_UNAVAILABLE");
    }
    return { area, goal };
  }

  async function saveLearningActivity(fields: LearningActivityFields) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingLearningActivity || online === false) return false;
    setSavingLearningActivity(true); setErrorMessage(""); setStatusMessage("");
    const timestamp = new Date().toISOString();
    const id = `learning_activity_${timestamp.replaceAll(/\D/g, "").slice(0, 17)}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
    try {
      const { area, goal } = currentManageableLearningActivityParents(fields.learning_area_id, fields.goal_id);
      const snapshot = await adapter.readBranchSnapshot();
      const currentAreaFile = await adapter.readText(area.path, snapshot.headCommitSha);
      const currentArea = parseLearningAreaRecord(currentAreaFile.text);
      if (currentAreaFile.blobSha !== area.blobSha || currentArea.owner_id !== connection.ownerId || currentArea.deleted_at !== null || currentArea.data.status !== "active") throw new GitHubConflictError("LearningArea changed before activity creation.");
      if (goal) {
        const currentGoalFile = await adapter.readText(goal.path, snapshot.headCommitSha);
        const currentGoal = parseLearningGoalRecord(currentGoalFile.text);
        if (currentGoalFile.blobSha !== goal.blobSha || currentGoal.owner_id !== connection.ownerId || currentGoal.deleted_at !== null || currentGoal.data.status === "archived" || currentGoal.data.learning_area_id !== fields.learning_area_id) throw new GitHubConflictError("LearningGoal changed before activity creation.");
      }
      const record = createWorkspaceRecord({ entityType: "learning_activity", id, ownerId: connection.ownerId, timestamp, data: createLearningActivityData(fields) });
      const path = recordPath("learning_activity", id);
      const result = await adapter.writeAtomicFiles({ files: [{ path, text: serializeRecord(record) }], message: `learning activity: create ${id}`, expectedHeadCommitSha: snapshot.headCommitSha, baseTreeSha: snapshot.rootTreeSha });
      setLearningActivityFiles((current) => [{ record, path, blobSha: result.files[0]!.blobSha }, ...current]);
      setStatusMessage("学习活动已原子保存；Area 与可选 Goal 已在同一 HEAD 上复核。");
      return true;
    } catch (error) {
      setErrorMessage(error instanceof Error && (error.message === "LEARNING_GOAL_AREA_UNAVAILABLE" || error.message === "LEARNING_ACTIVITY_PARENT_UNAVAILABLE") ? "所选 Area 或 Goal 当前不可用；请刷新后重新选择。" : friendlyError(error));
      return false;
    } finally { setSavingLearningActivity(false); }
  }

  async function saveLearningActivityEdit(item: SyncedLearningActivity, fields: Omit<LearningActivityFields, "learning_area_id" | "goal_id">) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingLearningActivityId || online === false) return false;
    setSavingLearningActivityId(item.record.id); setErrorMessage(""); setStatusMessage("");
    try {
      const { area, goal } = currentManageableLearningActivityParents(item.record.data.learning_area_id, item.record.data.goal_id);
      const updated = updateLearningActivityDetails(item.record, fields);
      const result = await writeLearningChildWithParents({ adapter, ownerId: connection.ownerId, area, goal, child: item, text: serializeRecord(updated), message: `learning activity: edit ${item.record.id}` });
      setLearningActivityFiles((current) => current.map((candidate) => candidate.record.id === item.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      setStatusMessage("学习活动已更新；Area 与 Goal 引用保持不变。");
      return true;
    } catch (error) {
      setErrorMessage(error instanceof Error && (error.message === "LEARNING_GOAL_AREA_UNAVAILABLE" || error.message === "LEARNING_ACTIVITY_PARENT_UNAVAILABLE") ? "活动所属 Area 或 Goal 当前不可管理；恢复父记录后再修改。" : friendlyError(error));
      return false;
    } finally { setSavingLearningActivityId(null); }
  }

  async function updateLearningActivityDeletion(item: SyncedLearningActivity, operation: "trash" | "restore") {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingLearningActivityId || online === false) return;
    setSavingLearningActivityId(item.record.id); setErrorMessage(""); setStatusMessage("");
    try {
      const { area, goal } = currentManageableLearningActivityParents(item.record.data.learning_area_id, item.record.data.goal_id);
      const timestamp = new Date().toISOString();
      const updated = setWorkspaceRecordDeleted(item.record, operation === "trash" ? timestamp : null, timestamp);
      const result = await writeLearningChildWithParents({ adapter, ownerId: connection.ownerId, area, goal, child: item, text: serializeRecord(updated), message: `learning activity: ${operation} ${item.record.id}` });
      setLearningActivityFiles((current) => current.map((candidate) => candidate.record.id === item.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      setStatusMessage(operation === "trash" ? "学习活动已移到可恢复回收站。" : "学习活动已恢复。");
    } catch (error) {
      setErrorMessage(error instanceof Error && (error.message === "LEARNING_GOAL_AREA_UNAVAILABLE" || error.message === "LEARNING_ACTIVITY_PARENT_UNAVAILABLE") ? "活动所属 Area 或 Goal 当前不可管理；恢复父记录后再操作。" : friendlyError(error));
    } finally { setSavingLearningActivityId(null); }
  }

  async function saveLearningResource(fields: LearningResourceFields) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingLearningResource || online === false) return false;
    setSavingLearningResource(true); setErrorMessage(""); setStatusMessage("");
    const timestamp = new Date().toISOString();
    const id = `learning_resource_${timestamp.replaceAll(/\D/g, "").slice(0, 17)}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
    try {
      const area = currentManageableLearningArea(fields.learning_area_id);
      const snapshot = await adapter.readBranchSnapshot();
      const currentAreaFile = await adapter.readText(area.path, snapshot.headCommitSha);
      const currentArea = parseLearningAreaRecord(currentAreaFile.text);
      if (currentAreaFile.blobSha !== area.blobSha || currentArea.owner_id !== connection.ownerId || currentArea.deleted_at !== null || currentArea.data.status !== "active") throw new GitHubConflictError("LearningArea changed before resource creation.");
      const record = createWorkspaceRecord({ entityType: "learning_resource", id, ownerId: connection.ownerId, timestamp, data: createLearningResourceData(fields) });
      const path = recordPath("learning_resource", id);
      const result = await adapter.writeAtomicFiles({ files: [{ path, text: serializeRecord(record) }], message: `learning resource: create ${id}`, expectedHeadCommitSha: snapshot.headCommitSha, baseTreeSha: snapshot.rootTreeSha });
      setLearningResourceFiles((current) => [{ record, path, blobSha: result.files[0]!.blobSha }, ...current]);
      setStatusMessage("学习资源元数据已原子保存；未抓取或上传外部正文。");
      return true;
    } catch (error) {
      setErrorMessage(error instanceof Error && error.message === "LEARNING_GOAL_AREA_UNAVAILABLE" ? "所选 Area 当前不可用；请刷新后重新选择。" : friendlyError(error));
      return false;
    } finally { setSavingLearningResource(false); }
  }

  async function saveLearningResourceEdit(item: SyncedLearningResource, fields: Omit<LearningResourceFields, "learning_area_id">) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingLearningResourceId || online === false) return false;
    setSavingLearningResourceId(item.record.id); setErrorMessage(""); setStatusMessage("");
    try {
      const area = currentManageableLearningArea(item.record.data.learning_area_id);
      const updated = updateLearningResourceDetails(item.record, fields);
      const result = await writeLearningChildWithParents({ adapter, ownerId: connection.ownerId, area, child: item, text: serializeRecord(updated), message: `learning resource: edit ${item.record.id}` });
      setLearningResourceFiles((current) => current.map((candidate) => candidate.record.id === item.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      setStatusMessage("学习资源元数据已更新；Area 引用保持不变。");
      return true;
    } catch (error) { setErrorMessage(error instanceof Error && error.message === "LEARNING_GOAL_AREA_UNAVAILABLE" ? "资源所属 Area 当前不可管理；恢复 Area 后再修改。" : friendlyError(error)); return false; }
    finally { setSavingLearningResourceId(null); }
  }

  async function updateLearningResourceStatus(item: SyncedLearningResource, status: LearningResourceStatus) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingLearningResourceId || online === false) return;
    setSavingLearningResourceId(item.record.id); setErrorMessage(""); setStatusMessage("");
    try {
      const area = currentManageableLearningArea(item.record.data.learning_area_id);
      const updated = setLearningResourceStatus(item.record, status);
      const result = await writeLearningChildWithParents({ adapter, ownerId: connection.ownerId, area, child: item, text: serializeRecord(updated), message: `learning resource: ${status} ${item.record.id}` });
      setLearningResourceFiles((current) => current.map((candidate) => candidate.record.id === item.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      setStatusMessage(status === "completed" ? "学习资源已标记完成。" : status === "archived" ? "学习资源已归档。" : "学习资源已恢复使用。");
    } catch (error) { setErrorMessage(error instanceof Error && error.message === "LEARNING_GOAL_AREA_UNAVAILABLE" ? "资源所属 Area 当前不可管理；恢复 Area 后再操作。" : friendlyError(error)); }
    finally { setSavingLearningResourceId(null); }
  }

  async function updateLearningResourceDeletion(item: SyncedLearningResource, operation: "trash" | "restore") {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingLearningResourceId || online === false) return;
    setSavingLearningResourceId(item.record.id); setErrorMessage(""); setStatusMessage("");
    try {
      const area = currentManageableLearningArea(item.record.data.learning_area_id);
      const timestamp = new Date().toISOString();
      const updated = setWorkspaceRecordDeleted(item.record, operation === "trash" ? timestamp : null, timestamp);
      const result = await writeLearningChildWithParents({ adapter, ownerId: connection.ownerId, area, child: item, text: serializeRecord(updated), message: `learning resource: ${operation} ${item.record.id}` });
      setLearningResourceFiles((current) => current.map((candidate) => candidate.record.id === item.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      setStatusMessage(operation === "trash" ? "学习资源已移到可恢复回收站。" : "学习资源已恢复。");
    } catch (error) { setErrorMessage(error instanceof Error && error.message === "LEARNING_GOAL_AREA_UNAVAILABLE" ? "资源所属 Area 当前不可管理；恢复 Area 后再操作。" : friendlyError(error)); }
    finally { setSavingLearningResourceId(null); }
  }

  async function saveHabit(fields: HabitFields, sleepRule?: SleepHabitRuleFields) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingHabit || habitOrder.pending || online === false) return false;
    setSavingHabit(true); setErrorMessage(""); setStatusMessage("");
    const timestamp = new Date().toISOString();
    const id = `habit_${timestamp.replaceAll(/\D/g, "").slice(0, 17)}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
    try {
      const record = createWorkspaceRecord({ entityType: "habit", id, ownerId: connection.ownerId, timestamp, data: createHabitData(fields, nextHabitSortOrder(habitFiles.map((item) => item.record))) });
      if (sleepRule) {
        const ruleId = `habit_rule_${timestamp.replaceAll(/\D/g, "").slice(0, 17)}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
        const rule = createWorkspaceRecord({ entityType: "habit_rule", id: ruleId, ownerId: connection.ownerId, timestamp, data: createSleepHabitRuleData({ habitId: id, timezone: fields.timezone, activeFrom: fields.start_date, fields: sleepRule }) });
        const snapshot = await adapter.readBranchSnapshot();
        const habitPath = recordPath("habit", id); const rulePath = recordPath("habit_rule", ruleId);
        const result = await adapter.writeAtomicFiles({ files: [{ path: habitPath, text: serializeRecord(record) }, { path: rulePath, text: serializeRecord(rule) }], message: `habit: create assisted ${id}`, expectedHeadCommitSha: snapshot.headCommitSha, baseTreeSha: snapshot.rootTreeSha });
        setHabitFiles((current) => [{ record, path: habitPath, blobSha: result.files.find((file) => file.path === habitPath)!.blobSha }, ...current]);
        setHabitRuleFiles((current) => [{ record: rule, path: rulePath, blobSha: result.files.find((file) => file.path === rulePath)!.blobSha }, ...current]);
        setStatusMessage("睡眠辅助习惯及规则已原子保存；只生成可解释建议，不会自动打卡。");
      } else {
        const result = await adapter.writeText({ path: recordPath("habit", id), text: serializeRecord(record), message: `habit: create ${id}` });
        setHabitFiles((current) => [{ record, path: result.path, blobSha: result.blobSha }, ...current]);
        setStatusMessage("习惯已保存到 Private GitHub；默认只接受手工打卡。");
      }
      return true;
    } catch (error) { setErrorMessage(friendlyError(error)); return false; }
    finally { setSavingHabit(false); }
  }

  async function moveHabitItem(item: SyncedHabit, direction: "up" | "down") {
    if (!connection || savingHabit || savingHabitId || loadingHabits || online === false) return;
    habitOrder.move(item, direction);
  }

  async function renameHabitItem(item: SyncedHabit, name: string) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingHabit || savingHabitId || loadingHabits || habitOrder.pending || online === false || item.record.deleted_at !== null) return false;
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 200) return false;
    if (trimmed === item.record.data.name) return true;
    setSavingHabitId(item.record.id); setErrorMessage(""); setStatusMessage("");
    try {
      const updated = updateHabitDetails(item.record, { ...item.record.data, name: trimmed });
      const result = await adapter.writeText({ path: item.path, text: serializeRecord(updated), message: `habit: rename ${item.record.id}`, expectedBlobSha: item.blobSha });
      if (adapterRef.current !== adapter) return false;
      setHabitFiles((current) => current.map((candidate) => candidate.record.id === item.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      setStatusMessage(`习惯名称已修改为“${trimmed}”。`);
      return true;
    } catch (error) {
      if (adapterRef.current === adapter) setErrorMessage(friendlyError(error));
      return false;
    } finally { if (adapterRef.current === adapter) setSavingHabitId(null); }
  }

  async function updateHabitStatus(item: SyncedHabit, status: HabitStatus) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingHabitId || habitOrder.pending || online === false) return;
    setSavingHabitId(item.record.id); setErrorMessage(""); setStatusMessage("");
    try {
      const updated = setHabitStatus(item.record, status);
      const result = await adapter.writeText({ path: item.path, text: serializeRecord(updated), message: `habit: ${status} ${item.record.id}`, expectedBlobSha: item.blobSha });
      setHabitFiles((current) => current.map((candidate) => candidate.record.id === item.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      setStatusMessage(status === "archived" ? "习惯已归档。" : status === "paused" ? "习惯已暂停。" : "习惯已恢复进行。");
    } catch (error) { setErrorMessage(friendlyError(error)); }
    finally { setSavingHabitId(null); }
  }

  async function updateHabitDeletion(item: SyncedHabit, operation: "trash" | "restore") {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingHabitId || habitOrder.pending || online === false) return;
    setSavingHabitId(item.record.id); setErrorMessage(""); setStatusMessage("");
    const timestamp = new Date().toISOString();
    const updated = setWorkspaceRecordDeleted(item.record, operation === "trash" ? timestamp : null, timestamp);
    try {
      const result = await adapter.writeText({ path: item.path, text: serializeRecord(updated), message: `habit: ${operation} ${item.record.id}`, expectedBlobSha: item.blobSha });
      setHabitFiles((current) => current.map((candidate) => candidate.record.id === item.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      setStatusMessage(operation === "trash" ? "习惯已移到可恢复回收站；既有打卡历史仍保留。" : "习惯已恢复。");
    } catch (error) { setErrorMessage(friendlyError(error)); }
    finally { setSavingHabitId(null); }
  }

  async function saveManualHabitCheckIn(item: SyncedHabit, date: string, status: HabitCheckInStatus) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingHabitId || habitOrder.pending || online === false) return false;
    if (!recentHabitCheckInDates(localDateInTimezone(connection.timezone)).includes(date)) {
      setErrorMessage("只能修改前天、昨天和今天的习惯打卡，请刷新后重试。");
      return false;
    }
    if (item.record.deleted_at !== null || item.record.data.status !== "active"
      || (item.record.data.end_date !== null && date > item.record.data.end_date)) return false;
    setSavingHabitId(item.record.id); setErrorMessage(""); setStatusMessage("");
    const timestamp = new Date().toISOString();
    const existing = habitCheckInFiles.find((candidate) => candidate.record.deleted_at === null && candidate.record.data.habit_id === item.record.id && candidate.record.data.local_date === date);
    try {
      const data = existing && existing.record.data.entry_method !== "manual"
        ? correctHabitCheckIn(existing.record, { status, valueJson: existing.record.data.value_json, reason: "用户在习惯面板更正规则判定", confirmedAt: timestamp }).data
        : createManualHabitCheckInData({ habitId: item.record.id, localDate: date, timezone: connection.timezone, status, confirmedAt: timestamp });
      if (existing) {
        const updated = updateWorkspaceRecord(existing.record, data, timestamp);
        const result = await adapter.writeText({ path: existing.path, text: serializeRecord(updated), message: `habit check-in: update ${existing.record.id}`, expectedBlobSha: existing.blobSha });
        setHabitCheckInFiles((current) => current.map((candidate) => candidate.record.id === existing.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
      } else {
        const id = `habit_check_in_${timestamp.replaceAll(/\D/g, "").slice(0, 17)}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
        const record = createWorkspaceRecord({ entityType: "habit_check_in", id, ownerId: connection.ownerId, timestamp, data });
        const result = await adapter.writeText({ path: recordPath("habit_check_in", id), text: serializeRecord(record), message: `habit check-in: create ${id}` });
        setHabitCheckInFiles((current) => [{ record, path: result.path, blobSha: result.blobSha }, ...current]);
      }
      setStatusMessage(status === "completed" ? `${item.record.data.name} · ${date} 已完成。` : status === "missed" ? `${item.record.data.name} · ${date} 已标记为未完成。` : `${item.record.data.name} · ${date} 打卡已撤销为待确认。`);
      return true;
    } catch (error) { setErrorMessage(friendlyError(error)); return false; }
    finally { setSavingHabitId(null); }
  }

  async function repairSleepHabitDates() {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingHabitId || savingHabit || loadingHabits || habitOrder.pending || online === false) return;
    const plan = planSleepHabitDateCorrections(habitCheckInFiles.map(item => item.record), habitRuleFiles.map(item => item.record));
    if (!plan.changes.length) return;
    setSavingHabitId("sleep-date-repair"); setErrorMessage(""); setStatusMessage("");
    let repaired = 0;
    try {
      for (const change of plan.changes) {
        if (adapterRef.current !== adapter) return;
        const item = habitCheckInFiles.find(item => item.record.id === change.id)!;
        const updated = correctLegacySleepHabitDate(item.record, new Date().toISOString());
        const result = await adapter.writeText({ path: item.path, text: serializeRecord(updated), expectedBlobSha: item.blobSha, message: `habit check-in: correct bedtime date ${item.record.id}` });
        if (adapterRef.current !== adapter) return;
        setHabitCheckInFiles(current => current.map(candidate => candidate.record.id === item.record.id ? { record: updated, path: result.path, blobSha: result.blobSha } : candidate));
        repaired++;
      }
      setStatusMessage(`已修正 ${repaired} 条早睡日期归属；手动记录和目标日期已有记录均已保留。`);
    } catch (error) { if (adapterRef.current === adapter) setErrorMessage(`已修正 ${repaired} 条，剩余记录未确认完成，请刷新后重试。${friendlyError(error)}`); }
    finally { if (adapterRef.current === adapter) setSavingHabitId(null); }
  }

  async function confirmSleepHabitSuggestion(item: SyncedHabit, rule: SyncedHabitRule, session: SyncedSleepSession) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || savingHabitId || habitOrder.pending || online === false) return false;
    setSavingHabitId(item.record.id); setErrorMessage(""); setStatusMessage("");
    const timestamp = new Date().toISOString();
    try {
      const evaluation = evaluateSleepHabitRule(rule.record, session.record);
      if (habitCheckInFiles.some((candidate) => candidate.record.deleted_at === null && candidate.record.data.habit_id === item.record.id && (candidate.record.data.local_date === evaluation.local_date || candidate.record.data.evidence_id === session.record.id))) throw new Error("HABIT_CHECK_IN_ALREADY_EXISTS");
      const id = `habit_check_in_${timestamp.replaceAll(/\D/g, "").slice(0, 17)}_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
      const data = createAutomaticHabitCheckInData({ habitId: item.record.id, localDate: evaluation.local_date, timezone: item.record.data.timezone, status: evaluation.status, valueJson: evaluation.value_json, evidenceType: "health_sleep_session", evidenceId: session.record.id, ruleId: rule.record.id, ruleVersion: rule.record.data.rule_version, evaluatedAt: timestamp, confirmedAt: timestamp });
      const record = createWorkspaceRecord({ entityType: "habit_check_in", id, ownerId: connection.ownerId, timestamp, data });
      const result = await adapter.writeText({ path: recordPath("habit_check_in", id), text: serializeRecord(record), message: `habit check-in: confirm sleep suggestion ${id}` });
      setHabitCheckInFiles((current) => [{ record, path: result.path, blobSha: result.blobSha }, ...current]);
      setStatusMessage(`${item.record.data.name}：${evaluation.explanation} 已由你确认写入。`);
      return true;
    } catch (error) {
      setErrorMessage(error instanceof Error && error.message === "HABIT_CHECK_IN_ALREADY_EXISTS"
        ? "该日期已经有打卡记录，请刷新后查看。"
        : friendlyError(error));
      return false;
    }
    finally { setSavingHabitId(null); }
  }

  async function listCaptureFiles(adapter: GitHubContentsAdapter) {
    try {
      return (await adapter.listDirectory("data/captures"))
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => left.path.localeCompare(right.path));
    } catch (error) {
      if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return [];
      throw error;
    }
  }

  async function listTaskFiles(adapter: GitHubContentsAdapter) {
    try {
      return (await adapter.listDirectory("data/tasks"))
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => left.path.localeCompare(right.path));
    } catch (error) {
      if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return [];
      throw error;
    }
  }

  async function listTimeEntryFiles(adapter: GitHubContentsAdapter) {
    try { return (await adapter.listDirectory("data/time-entries")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listJournalEntryFiles(adapter: GitHubContentsAdapter) {
    try { return (await adapter.listDirectory("data/journal-entries")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listJournalSegmentFiles(adapter: GitHubContentsAdapter) {
    try { return (await adapter.listDirectory("data/journal-segments")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listJournalRevisionFiles(adapter: GitHubContentsAdapter) {
    try { return (await adapter.listDirectory("data/journal-revisions")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listJournalImportCheckpointFiles(adapter: GitHubContentsAdapter) {
    try { return (await adapter.listDirectory("data/journal-import-checkpoints")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listObsidianDocumentFiles(adapter: GitHubContentsAdapter) {
    try { return (await adapter.listDirectory("data/obsidian-documents")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listSyncConflictFiles(adapter: GitHubContentsAdapter) {
    try { return (await adapter.listDirectory("data/sync-conflicts")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listLearningAreaFiles(adapter: GitHubContentsAdapter) {
    try { return (await adapter.listDirectory("data/learning-areas")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listLearningGoalFiles(adapter: GitHubContentsAdapter) {
    try { return (await adapter.listDirectory("data/learning-goals")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listLearningActivityFiles(adapter: GitHubContentsAdapter) {
    try { return (await adapter.listDirectory("data/learning-activities")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listLearningResourceFiles(adapter: GitHubContentsAdapter) {
    try { return (await adapter.listDirectory("data/learning-resources")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listHabitFiles(adapter: GitHubContentsAdapter) {
    try { return (await adapter.listDirectory("data/habits")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listHabitRuleFiles(adapter: GitHubContentsAdapter) {
    try { return (await adapter.listDirectory("data/habit-rules")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listHabitCheckInFiles(adapter: GitHubContentsAdapter) {
    try { return (await adapter.listDirectory("data/habit-check-ins")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listHealthStagingFiles(adapter: GitHubContentsAdapter) {
    try { return (await listCompleteHealthDirectory(adapter, "data/health-staging-records")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listHealthMetricFiles(adapter: GitHubContentsAdapter) {
    try { return (await listCompleteHealthDirectory(adapter, "data/health-metrics")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listSleepSessionFiles(adapter: GitHubContentsAdapter) {
    try { return (await listCompleteHealthDirectory(adapter, "data/sleep-sessions")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listCorosSyncConflictFiles(adapter: GitHubContentsAdapter) {
    try { return (await listCompleteHealthDirectory(adapter, "data/coros-sync-conflicts")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listWorkoutFiles(adapter: GitHubContentsAdapter) {
    try { return (await listCompleteHealthDirectory(adapter, "data/workouts")).filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => left.path.localeCompare(right.path)); }
    catch (error) { if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return []; throw error; }
  }

  async function listProjectFiles(adapter: GitHubContentsAdapter) {
    try {
      return (await adapter.listDirectory("data/projects"))
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => left.path.localeCompare(right.path));
    } catch (error) {
      if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return [];
      throw error;
    }
  }

  async function listProjectPhaseFiles(adapter: GitHubContentsAdapter) {
    try {
      return (await adapter.listDirectory("data/project-phases"))
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => left.path.localeCompare(right.path));
    } catch (error) {
      if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return [];
      throw error;
    }
  }

  async function listMilestoneFiles(adapter: GitHubContentsAdapter) {
    try {
      return (await adapter.listDirectory("data/milestones"))
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => left.path.localeCompare(right.path));
    } catch (error) {
      if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return [];
      throw error;
    }
  }

  async function listProjectNoteFiles(adapter: GitHubContentsAdapter) {
    try {
      return (await adapter.listDirectory("data/project-notes"))
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => left.path.localeCompare(right.path));
    } catch (error) {
      if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return [];
      throw error;
    }
  }

  async function listProjectFileReferenceFiles(adapter: GitHubContentsAdapter) {
    try {
      return (await adapter.listDirectory("data/project-file-references"))
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => left.path.localeCompare(right.path));
    } catch (error) {
      if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return [];
      throw error;
    }
  }

  async function listActivityEventFiles(adapter: GitHubContentsAdapter) {
    try {
      return (await adapter.listDirectory("data/activity-events"))
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => left.path.localeCompare(right.path));
    } catch (error) {
      if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return [];
      throw error;
    }
  }

  async function listCalendarEventFiles(adapter: GitHubContentsAdapter) {
    try {
      return (await adapter.listDirectory("data/calendar-events"))
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => left.path.localeCompare(right.path));
    } catch (error) {
      if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return [];
      throw error;
    }
  }

  async function listReportDraftFiles(adapter: GitHubContentsAdapter) {
    try {
      return (await adapter.listDirectory("data/report-drafts"))
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => left.path.localeCompare(right.path));
    } catch (error) {
      if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return [];
      throw error;
    }
  }

  async function downloadPortableExport() {
    const adapter = adapterRef.current;
    if (!adapter || !connection || exporting || online === false) return;
    setExporting(true);
    setExportResult(null);
    setErrorMessage("");
    setStatusMessage("");
    try {
      setExportProgress("正在读取 workspace.json…");
      const workspaceFile = await adapter.readText("workspace.json");
      let dashboardLayoutFile = null;
      try {
        dashboardLayoutFile = await adapter.readText(DASHBOARD_LAYOUT_PATH);
      } catch (error) {
        if (!(error instanceof GitHubDataError) || error.code !== "GITHUB_NOT_FOUND") throw error;
      }
      const candidates = await listCaptureFiles(adapter);
      const captureFiles = [];
      const batchSize = 6;
      for (let index = 0; index < candidates.length; index += batchSize) {
        setExportProgress(`正在读取 Capture ${Math.min(index + batchSize, candidates.length)} / ${candidates.length}…`);
        captureFiles.push(...await Promise.all(
          candidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path)),
        ));
      }
      const taskCandidates = await listTaskFiles(adapter);
      const taskFiles = [];
      for (let index = 0; index < taskCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 Task ${Math.min(index + batchSize, taskCandidates.length)} / ${taskCandidates.length}…`);
        taskFiles.push(...await Promise.all(
          taskCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path)),
        ));
      }
      const timeEntryCandidates = await listTimeEntryFiles(adapter);
      const timeEntryExportFiles = [];
      for (let index = 0; index < timeEntryCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 TimeEntry ${Math.min(index + batchSize, timeEntryCandidates.length)} / ${timeEntryCandidates.length}…`);
        timeEntryExportFiles.push(...await Promise.all(timeEntryCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      }
      const projectCandidates = await listProjectFiles(adapter);
      const projectFiles = [];
      for (let index = 0; index < projectCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 Project ${Math.min(index + batchSize, projectCandidates.length)} / ${projectCandidates.length}…`);
        projectFiles.push(...await Promise.all(
          projectCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path)),
        ));
      }
      const projectPhaseCandidates = await listProjectPhaseFiles(adapter);
      const projectPhaseFiles = [];
      for (let index = 0; index < projectPhaseCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 ProjectPhase ${Math.min(index + batchSize, projectPhaseCandidates.length)} / ${projectPhaseCandidates.length}…`);
        projectPhaseFiles.push(...await Promise.all(
          projectPhaseCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path)),
        ));
      }
      const milestoneCandidates = await listMilestoneFiles(adapter);
      const milestoneFiles = [];
      for (let index = 0; index < milestoneCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 Milestone ${Math.min(index + batchSize, milestoneCandidates.length)} / ${milestoneCandidates.length}…`);
        milestoneFiles.push(...await Promise.all(
          milestoneCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path)),
        ));
      }
      const projectNoteCandidates = await listProjectNoteFiles(adapter);
      const projectNoteFiles = [];
      for (let index = 0; index < projectNoteCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 ProjectNote ${Math.min(index + batchSize, projectNoteCandidates.length)} / ${projectNoteCandidates.length}…`);
        projectNoteFiles.push(...await Promise.all(
          projectNoteCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path)),
        ));
      }
      const activityEventCandidates = await listActivityEventFiles(adapter);
      const projectFileReferenceCandidates = await listProjectFileReferenceFiles(adapter);
      const projectFileReferenceExportFiles = [];
      for (let index = 0; index < projectFileReferenceCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 ProjectFileReference ${Math.min(index + batchSize, projectFileReferenceCandidates.length)} / ${projectFileReferenceCandidates.length}…`);
        projectFileReferenceExportFiles.push(...await Promise.all(
          projectFileReferenceCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path)),
        ));
      }
      const activityEventFiles = [];
      for (let index = 0; index < activityEventCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 ActivityEvent ${Math.min(index + batchSize, activityEventCandidates.length)} / ${activityEventCandidates.length}…`);
        activityEventFiles.push(...await Promise.all(
          activityEventCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path)),
        ));
      }
      const calendarEventCandidates = await listCalendarEventFiles(adapter);
      const calendarEventFiles = [];
      for (let index = 0; index < calendarEventCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 CalendarEvent ${Math.min(index + batchSize, calendarEventCandidates.length)} / ${calendarEventCandidates.length}…`);
        calendarEventFiles.push(...await Promise.all(
          calendarEventCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path)),
        ));
      }
      const reportDraftCandidates = await listReportDraftFiles(adapter);
      const reportDraftExportFiles = [];
      for (let index = 0; index < reportDraftCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 ReportDraft ${Math.min(index + batchSize, reportDraftCandidates.length)} / ${reportDraftCandidates.length}…`);
        reportDraftExportFiles.push(...await Promise.all(
          reportDraftCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path)),
        ));
      }
      const journalEntryCandidates = await listJournalEntryFiles(adapter);
      const journalEntryExportFiles = [];
      for (let index = 0; index < journalEntryCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 JournalEntry ${Math.min(index + batchSize, journalEntryCandidates.length)} / ${journalEntryCandidates.length}…`);
        journalEntryExportFiles.push(...await Promise.all(journalEntryCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      }
      const journalSegmentCandidates = await listJournalSegmentFiles(adapter);
      const journalSegmentExportFiles = [];
      for (let index = 0; index < journalSegmentCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 JournalSegment ${Math.min(index + batchSize, journalSegmentCandidates.length)} / ${journalSegmentCandidates.length}…`);
        journalSegmentExportFiles.push(...await Promise.all(journalSegmentCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      }
      const journalRevisionCandidates = await listJournalRevisionFiles(adapter);
      const journalRevisionExportFiles = [];
      for (let index = 0; index < journalRevisionCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 JournalRevision ${Math.min(index + batchSize, journalRevisionCandidates.length)} / ${journalRevisionCandidates.length}…`);
        journalRevisionExportFiles.push(...await Promise.all(journalRevisionCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      }
      const journalImportCheckpointCandidates = await listJournalImportCheckpointFiles(adapter);
      const journalImportCheckpointExportFiles = [];
      for (let index = 0; index < journalImportCheckpointCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 JournalImportCheckpoint ${Math.min(index + batchSize, journalImportCheckpointCandidates.length)} / ${journalImportCheckpointCandidates.length}…`);
        journalImportCheckpointExportFiles.push(...await Promise.all(journalImportCheckpointCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      }
      const obsidianDocumentCandidates = await listObsidianDocumentFiles(adapter);
      const obsidianDocumentExportFiles = [];
      for (let index = 0; index < obsidianDocumentCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 ObsidianDocument ${Math.min(index + batchSize, obsidianDocumentCandidates.length)} / ${obsidianDocumentCandidates.length}…`);
        obsidianDocumentExportFiles.push(...await Promise.all(obsidianDocumentCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      }
      const syncConflictCandidates = await listSyncConflictFiles(adapter);
      const syncConflictExportFiles = [];
      for (let index = 0; index < syncConflictCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 SyncConflict ${Math.min(index + batchSize, syncConflictCandidates.length)} / ${syncConflictCandidates.length}…`);
        syncConflictExportFiles.push(...await Promise.all(syncConflictCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      }
      const learningAreaCandidates = await listLearningAreaFiles(adapter);
      const learningAreaExportFiles = [];
      for (let index = 0; index < learningAreaCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 LearningArea ${Math.min(index + batchSize, learningAreaCandidates.length)} / ${learningAreaCandidates.length}…`);
        learningAreaExportFiles.push(...await Promise.all(learningAreaCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      }
      const learningGoalCandidates = await listLearningGoalFiles(adapter);
      const learningGoalExportFiles = [];
      for (let index = 0; index < learningGoalCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 LearningGoal ${Math.min(index + batchSize, learningGoalCandidates.length)} / ${learningGoalCandidates.length}…`);
        learningGoalExportFiles.push(...await Promise.all(learningGoalCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      }
      const learningActivityCandidates = await listLearningActivityFiles(adapter);
      const learningActivityExportFiles = [];
      for (let index = 0; index < learningActivityCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 LearningActivity ${Math.min(index + batchSize, learningActivityCandidates.length)} / ${learningActivityCandidates.length}…`);
        learningActivityExportFiles.push(...await Promise.all(learningActivityCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      }
      const learningResourceCandidates = await listLearningResourceFiles(adapter);
      const learningResourceExportFiles = [];
      for (let index = 0; index < learningResourceCandidates.length; index += batchSize) {
        setExportProgress(`正在读取 LearningResource ${Math.min(index + batchSize, learningResourceCandidates.length)} / ${learningResourceCandidates.length}…`);
        learningResourceExportFiles.push(...await Promise.all(learningResourceCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      }
      const habitCandidates = await listHabitFiles(adapter);
      const habitExportFiles = [];
      for (let index = 0; index < habitCandidates.length; index += batchSize) habitExportFiles.push(...await Promise.all(habitCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      const habitRuleCandidates = await listHabitRuleFiles(adapter);
      const habitRuleExportFiles = [];
      for (let index = 0; index < habitRuleCandidates.length; index += batchSize) habitRuleExportFiles.push(...await Promise.all(habitRuleCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      const habitCheckInCandidates = await listHabitCheckInFiles(adapter);
      const habitCheckInExportFiles = [];
      for (let index = 0; index < habitCheckInCandidates.length; index += batchSize) habitCheckInExportFiles.push(...await Promise.all(habitCheckInCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      const healthStagingCandidates = await listHealthStagingFiles(adapter);
      const healthStagingExportFiles = [];
      for (let index = 0; index < healthStagingCandidates.length; index += batchSize) healthStagingExportFiles.push(...await Promise.all(healthStagingCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      const healthMetricCandidates = await listHealthMetricFiles(adapter);
      const healthMetricExportFiles = [];
      for (let index = 0; index < healthMetricCandidates.length; index += batchSize) healthMetricExportFiles.push(...await Promise.all(healthMetricCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      const sleepSessionCandidates = await listSleepSessionFiles(adapter);
      const sleepSessionExportFiles = [];
      for (let index = 0; index < sleepSessionCandidates.length; index += batchSize) sleepSessionExportFiles.push(...await Promise.all(sleepSessionCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));
      const workoutCandidates = await listWorkoutFiles(adapter);
      const workoutExportFiles = [];
      for (let index = 0; index < workoutCandidates.length; index += batchSize) workoutExportFiles.push(...await Promise.all(workoutCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));

      const workoutNoteCandidates = await listCompleteHealthDirectory(adapter, "data/workout-notes");
      const workoutNoteExportFiles = await adapter.readBlobTexts(workoutNoteCandidates.filter(item => item.type === "file" && item.name.endsWith(".json")));

      const corosSyncConflictCandidates = await listCorosSyncConflictFiles(adapter);
      const corosSyncConflictExportFiles = [];
      for (let index = 0; index < corosSyncConflictCandidates.length; index += batchSize) corosSyncConflictExportFiles.push(...await Promise.all(corosSyncConflictCandidates.slice(index, index + batchSize).map((item) => adapter.readText(item.path))));

      const travelVisitExportFiles = [];
      for (const file of await readTravelVisits(adapter, connection.ownerId)) travelVisitExportFiles.push(await adapter.readText(file.path));

      const noticeExportFiles = [];
      for (const file of await readNotices(adapter, connection.ownerId)) noticeExportFiles.push(await adapter.readText(file.path));

      const trainingPlanExportFiles = [];
      for (const file of await readTrainingPlans(adapter, connection.ownerId)) {
        const remote = await adapter.readText(file.path);
        if (remote.blobSha !== file.blobSha) throw new Error("TRAINING_PLAN_SNAPSHOT_CHANGED");
        trainingPlanExportFiles.push(remote);
      }

      setExportProgress("正在生成 SHA-256 manifest…");
      const generatedAt = new Date().toISOString();
      const portableExport = await buildPortableWorkspaceExport({
        repository: connection.repository,
        branch: "main",
        workspaceFile,
        captureFiles,
        dashboardLayoutFile,
        taskFiles,
        timeEntryFiles: timeEntryExportFiles,
        projectFiles,
        projectPhaseFiles,
        milestoneFiles,
        projectNoteFiles,
        projectFileReferenceFiles: projectFileReferenceExportFiles,
        activityEventFiles,
        calendarEventFiles,
        reportDraftFiles: reportDraftExportFiles,
        journalEntryFiles: journalEntryExportFiles,
        journalSegmentFiles: journalSegmentExportFiles,
        journalRevisionFiles: journalRevisionExportFiles,
        journalImportCheckpointFiles: journalImportCheckpointExportFiles,
        obsidianDocumentFiles: obsidianDocumentExportFiles,
        syncConflictFiles: syncConflictExportFiles,
        learningAreaFiles: learningAreaExportFiles,
        learningGoalFiles: learningGoalExportFiles,
        learningActivityFiles: learningActivityExportFiles,
        learningResourceFiles: learningResourceExportFiles,
        habitFiles: habitExportFiles,
        habitRuleFiles: habitRuleExportFiles,
        habitCheckInFiles: habitCheckInExportFiles,
        healthStagingFiles: healthStagingExportFiles,
        healthMetricFiles: healthMetricExportFiles,
        sleepSessionFiles: sleepSessionExportFiles,
        workoutFiles: workoutExportFiles,
        workoutNoteFiles: workoutNoteExportFiles,
        corosSyncConflictFiles: corosSyncConflictExportFiles,
        travelVisitFiles: travelVisitExportFiles,
        noticeFiles: noticeExportFiles,
        trainingPlanFiles: trainingPlanExportFiles,
        generatedAt,
      });
      const inspection = await inspectPortableWorkspaceExport(portableExport);
      const migrationInspection = inspection.valid
        ? await dryRunPortableWorkspaceMigrations(portableExport)
        : null;
      const compactTime = generatedAt.replaceAll(/\D/g, "").slice(0, 14);
      const fileName = `personal-workspace-export-${compactTime}.json`;
      const blob = new Blob([serializePortableWorkspaceExport(portableExport)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setExportResult({
        fileName,
        valid: inspection.valid,
        files: inspection.counts.files,
        notices: inspection.counts.notices,
        trainingPlans: inspection.counts.trainingPlans,
        captures: inspection.counts.captures,
        dashboardLayouts: inspection.counts.dashboardLayouts,
        tasks: inspection.counts.tasks,
        timeEntries: inspection.counts.timeEntries,
        projects: inspection.counts.projects,
        projectPhases: inspection.counts.projectPhases,
        milestones: inspection.counts.milestones,
        projectNotes: inspection.counts.projectNotes,
        projectFileReferences: inspection.counts.projectFileReferences,
        activityEvents: inspection.counts.activityEvents,
        calendarEvents: inspection.counts.calendarEvents,
        reportDrafts: inspection.counts.reportDrafts,
        journalEntries: inspection.counts.journalEntries,
        journalSegments: inspection.counts.journalSegments,
        journalRevisions: inspection.counts.journalRevisions,
        journalImportCheckpoints: inspection.counts.journalImportCheckpoints,
        obsidianDocuments: inspection.counts.obsidianDocuments,
        syncConflicts: inspection.counts.syncConflicts,
        learningAreas: inspection.counts.learningAreas,
        learningGoals: inspection.counts.learningGoals,
        learningActivities: inspection.counts.learningActivities,
        learningResources: inspection.counts.learningResources,
        habits: inspection.counts.habits,
        habitRules: inspection.counts.habitRules,
        habitCheckIns: inspection.counts.habitCheckIns,
        healthStagingRecords: inspection.counts.healthStagingRecords,
        healthMetrics: inspection.counts.healthMetrics,
        sleepSessions: inspection.counts.sleepSessions,
        errors: inspection.errors,
        warnings: inspection.warnings,
      });
      setRestoreResult({
        fileName,
        valid: inspection.valid,
        files: inspection.counts.files,
        notices: inspection.counts.notices,
        trainingPlans: inspection.counts.trainingPlans,
        captures: inspection.counts.captures,
        dashboardLayouts: inspection.counts.dashboardLayouts,
        tasks: inspection.counts.tasks,
        timeEntries: inspection.counts.timeEntries,
        projects: inspection.counts.projects,
        projectPhases: inspection.counts.projectPhases,
        milestones: inspection.counts.milestones,
        projectNotes: inspection.counts.projectNotes,
        projectFileReferences: inspection.counts.projectFileReferences,
        activityEvents: inspection.counts.activityEvents,
        calendarEvents: inspection.counts.calendarEvents,
        reportDrafts: inspection.counts.reportDrafts,
        journalEntries: inspection.counts.journalEntries,
        journalSegments: inspection.counts.journalSegments,
        journalRevisions: inspection.counts.journalRevisions,
        journalImportCheckpoints: inspection.counts.journalImportCheckpoints,
        obsidianDocuments: inspection.counts.obsidianDocuments,
        syncConflicts: inspection.counts.syncConflicts,
        learningAreas: inspection.counts.learningAreas,
        learningGoals: inspection.counts.learningGoals,
        learningActivities: inspection.counts.learningActivities,
        learningResources: inspection.counts.learningResources,
        habits: inspection.counts.habits,
        habitRules: inspection.counts.habitRules,
        habitCheckIns: inspection.counts.habitCheckIns,
        healthStagingRecords: inspection.counts.healthStagingRecords,
        healthMetrics: inspection.counts.healthMetrics,
        sleepSessions: inspection.counts.sleepSessions,
        errors: inspection.errors,
        warnings: inspection.warnings,
      });
      setRestorePackage(inspection.valid ? portableExport : null);
      setMigrationDryRun(migrationInspection);
      resetRestoreTarget();
      setStatusMessage(inspection.valid
        ? "开放 JSON 导出已下载，并已通过恢复预检。"
        : "导出已下载，但预检发现异常；请先保留文件并查看下方诊断。");
    } catch (error) {
      setErrorMessage(error instanceof GitHubDataError ? friendlyError(error) : "无法生成导出，请稍后重试。");
    } finally {
      setExporting(false);
      setExportProgress("");
    }
  }

  async function preflightRestore(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || checkingRestore) return;
    setCheckingRestore(true);
    setRestoreResult(null);
    setMigrationDryRun(null);
    setRestorePackage(null);
    setRestorePlan(null);
    setRestoreConfirmation("");
    setRestoreCommitSha(null);
    restoreAdapterRef.current = null;
    try {
      if (file.size > 50 * 1024 * 1024) {
        setRestoreResult({
          fileName: file.name,
          valid: false,
          files: 0,
          captures: 0,
          dashboardLayouts: 0,
          tasks: 0,
          timeEntries: 0,
          projects: 0,
          projectPhases: 0,
          milestones: 0,
          projectNotes: 0,
          projectFileReferences: 0,
          activityEvents: 0,
          calendarEvents: 0,
          reportDrafts: 0,
          journalEntries: 0,
          journalSegments: 0,
          journalRevisions: 0,
          journalImportCheckpoints: 0,
          obsidianDocuments: 0,
          syncConflicts: 0,
          learningAreas: 0,
          learningGoals: 0,
          learningActivities: 0,
          learningResources: 0,
          habits: 0,
          habitRules: 0,
          habitCheckIns: 0,
          healthStagingRecords: 0,
          healthMetrics: 0,
          sleepSessions: 0,
          errors: [{ code: "EXPORT_TOO_LARGE", message: "当前预检仅接受 50 MB 以内的 JSON 文件。" }],
          warnings: [],
        });
        return;
      }
      const parsed = JSON.parse(await file.text()) as unknown;
      const inspection = await inspectPortableWorkspaceExport(parsed);
      setRestoreResult({
        fileName: file.name,
        valid: inspection.valid,
        files: inspection.counts.files,
        notices: inspection.counts.notices,
        trainingPlans: inspection.counts.trainingPlans,
        captures: inspection.counts.captures,
        dashboardLayouts: inspection.counts.dashboardLayouts,
        tasks: inspection.counts.tasks,
        timeEntries: inspection.counts.timeEntries,
        projects: inspection.counts.projects,
        projectPhases: inspection.counts.projectPhases,
        milestones: inspection.counts.milestones,
        projectNotes: inspection.counts.projectNotes,
        projectFileReferences: inspection.counts.projectFileReferences,
        activityEvents: inspection.counts.activityEvents,
        calendarEvents: inspection.counts.calendarEvents,
        reportDrafts: inspection.counts.reportDrafts,
        journalEntries: inspection.counts.journalEntries,
        journalSegments: inspection.counts.journalSegments,
        journalRevisions: inspection.counts.journalRevisions,
        journalImportCheckpoints: inspection.counts.journalImportCheckpoints,
        obsidianDocuments: inspection.counts.obsidianDocuments,
        syncConflicts: inspection.counts.syncConflicts,
        learningAreas: inspection.counts.learningAreas,
        learningGoals: inspection.counts.learningGoals,
        learningActivities: inspection.counts.learningActivities,
        learningResources: inspection.counts.learningResources,
        habits: inspection.counts.habits,
        habitRules: inspection.counts.habitRules,
        habitCheckIns: inspection.counts.habitCheckIns,
        healthStagingRecords: inspection.counts.healthStagingRecords,
        healthMetrics: inspection.counts.healthMetrics,
        sleepSessions: inspection.counts.sleepSessions,
        errors: inspection.errors,
        warnings: inspection.warnings,
      });
      if (inspection.valid) {
        setRestorePackage(parsed);
        setMigrationDryRun(await dryRunPortableWorkspaceMigrations(parsed));
      }
    } catch {
      setRestoreResult({
        fileName: file.name,
        valid: false,
        files: 0,
        captures: 0,
        dashboardLayouts: 0,
        tasks: 0,
        timeEntries: 0,
        projects: 0,
        projectPhases: 0,
        milestones: 0,
        projectNotes: 0,
        projectFileReferences: 0,
        activityEvents: 0,
        calendarEvents: 0,
        reportDrafts: 0,
        journalEntries: 0,
        journalSegments: 0,
        journalRevisions: 0,
        journalImportCheckpoints: 0,
        obsidianDocuments: 0,
        syncConflicts: 0,
        learningAreas: 0,
        learningGoals: 0,
        learningActivities: 0,
        learningResources: 0,
        habits: 0,
        habitRules: 0,
        habitCheckIns: 0,
        healthStagingRecords: 0,
        healthMetrics: 0,
        sleepSessions: 0,
        errors: [{ code: "INVALID_JSON", message: "文件不是有效的 JSON，未执行任何恢复操作。" }],
        warnings: [],
      });
    } finally {
      setCheckingRestore(false);
    }
  }

  function resetRestoreTarget() {
    restoreAdapterRef.current = null;
    setRestorePlan(null);
    setRestoreConfirmation("");
    setRestoreCommitSha(null);
  }

  async function checkRestoreTarget() {
    const canonicalAdapter = adapterRef.current;
    const targetOwner = restoreTargetOwner.trim();
    const targetRepository = restoreTargetRepository.trim();
    if (
      !canonicalAdapter
      || !connection
      || !restorePackage
      || !restoreResult?.valid
      || !targetOwner
      || !targetRepository
      || checkingRestoreTarget
      || online === false
    ) return;

    setCheckingRestoreTarget(true);
    setErrorMessage("");
    setStatusMessage("");
    resetRestoreTarget();
    try {
      const verifier = canonicalAdapter.forRepository(targetOwner, targetRepository);
      const repositoryStatus = await verifier.verifyPrivateRepository();
      const targetAdapter = canonicalAdapter.forRepository(
        targetOwner,
        targetRepository,
        repositoryStatus.defaultBranch,
      );
      const [branch, rootEntries] = await Promise.all([
        targetAdapter.readBranchSnapshot(),
        targetAdapter.listDirectory(""),
      ]);
      const plan = await createPortableRestorePlan(restorePackage, {
        repository: repositoryStatus,
        branch,
        rootEntries,
      });
      setRestorePlan(plan);
      if (plan.ready) {
        restoreAdapterRef.current = targetAdapter;
        setStatusMessage("恢复目标检查通过。只有再次输入完整仓库名后，原子恢复按钮才会启用。");
      }
    } catch (error) {
      setErrorMessage(error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND"
        ? "找不到恢复目标，或目标尚未用 README 初始化默认分支，或 GitHub App 尚未获得该仓库权限。"
        : friendlyError(error));
    } finally {
      setCheckingRestoreTarget(false);
    }
  }

  async function executePortableRestore() {
    const targetAdapter = restoreAdapterRef.current;
    if (
      !targetAdapter
      || !restorePackage
      || !restorePlan?.ready
      || restoreConfirmation !== restorePlan.targetRepository
      || restoring
      || online === false
    ) return;

    setRestoring(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const repositoryStatus = await targetAdapter.verifyPrivateRepository();
      const [branch, rootEntries] = await Promise.all([
        targetAdapter.readBranchSnapshot(),
        targetAdapter.listDirectory(""),
      ]);
      const freshPlan = await createPortableRestorePlan(restorePackage, {
        repository: repositoryStatus,
        branch,
        rootEntries,
      });
      setRestorePlan(freshPlan);
      if (!freshPlan.ready) {
        restoreAdapterRef.current = null;
        setRestoreConfirmation("");
        setErrorMessage("恢复目标已不再满足安全条件，未写入任何文件。请检查诊断后重新开始。");
        return;
      }
      if (freshPlan.expectedHeadCommitSha !== restorePlan.expectedHeadCommitSha) {
        restoreAdapterRef.current = null;
        setRestoreConfirmation("");
        setErrorMessage("恢复目标在确认期间发生了变化，未写入任何文件。请重新检查目标。");
        return;
      }
      const result = await targetAdapter.writeAtomicFiles({
        files: freshPlan.files,
        message: `restore: import ${freshPlan.counts.files} workspace files`,
        expectedHeadCommitSha: freshPlan.expectedHeadCommitSha,
        baseTreeSha: freshPlan.baseTreeSha,
      });
      setRestoreCommitSha(result.commitSha);
      setRestoreConfirmation("");
      restoreAdapterRef.current = null;
      setStatusMessage(`恢复完成：${freshPlan.counts.files} 个文件已通过单个 Git commit 写入隔离仓库。`);
    } catch (error) {
      setErrorMessage(error instanceof GitHubDataError && error.code === "GITHUB_SYNC_CONFLICT"
        ? "恢复目标在写入期间发生了变化，GitHub 已拒绝提交；没有发生静默覆盖。"
        : friendlyError(error));
    } finally {
      setRestoring(false);
    }
  }

  return (
    <main className="preview-shell">
      <AuthSection
        online={online}
        connection={connection}
        todayDate={currentTaskDate}
        settingsOpen={activeWorkspaceTab === "data"}
        connectionMethod={connectionMethod}
        authAvailability={authAvailability}
        owner={owner}
        repository={repository}
        token={token}
        connecting={connecting}
        confirmingRevokeAll={confirmingRevokeAll}
        revokingAll={revokingAll}
        errorMessage={errorMessage}
        statusMessage={statusMessage}
        onOwnerChange={setOwner}
        onRepositoryChange={setRepository}
        onTokenChange={setToken}
        onConnect={connect}
        onDisconnect={disconnect}
        onConfirmingRevokeAllChange={setConfirmingRevokeAll}
        onRevokeAll={revokeAllSessions}
      />

      <section className="capture-bar" aria-labelledby="quick-capture-title">
        <CaptureComposer draft={captureDraft} fields={captureFields} suggestion={captureSuggestion} saving={saving || Boolean(savingCaptureId)} connected={Boolean(connection)} online={online} storageFailed={captureStorageFailed} onChange={updateCaptureDraft} onSave={saveCapture} onClear={clearCaptureDraft} />
        {savedCapture ? <p className="capture-hint" role="status">已保存到{savedCapture.label ?? "随手记"}。<button className="view-button" type="button" onClick={() => selectWorkspaceTab(savedCapture.tab ?? "overview")}>打开{savedCapture.label ?? "随手记"}</button></p> : null}
      </section>

      <div id="workspace-navigation-anchor" />
      <WorkspaceTabNavigation activeTab={activeWorkspaceTab} onSelect={tab => {
        if (tab === "travel") setTravelNationalMapRequest(request => request + 1);
        selectWorkspaceTab(tab);
      }} />

      <WorkspaceTabPanel tab="journal" activeTab={activeWorkspaceTab} mounted={workspaceTabReady && (activeWorkspaceTab === "journal" || visitedWorkspaceTabs.has("journal"))} key={connection ? `journal:${connection.ownerId}:${connection.repository}` : "journal:disconnected"}>
      <JournalSection
        connection={connection}
        adapter={adapterRef.current}
        online={online}
        todayDate={currentTaskDate}
        journalEntryFiles={journalEntryFiles}
        journalEntryCatalog={journalEntryCatalog}
        catalogReady={journalCatalogReady}
        loadedMonths={journalLoadedMonths}
        loadError={journalLoadError}
        loading={loadingJournalEntries}
        saving={savingJournalEntry}
        savingId={savingJournalEntryId}
        onCreate={saveJournalEntry}
        onPaste={savePastedJournalEntries}
        onEdit={saveJournalEntryEdit}
        onRefresh={(month) => { void loadJournalEntries(adapterRef.current, month); }}
        onBrowseMonth={(month) => { void loadJournalMonth(month); }}
        onBrowseRecent={() => { void loadRecentJournalEntries(); }}
      />
      </WorkspaceTabPanel>


      <WorkspaceTabPanel tab="overview" activeTab={activeWorkspaceTab} mounted={workspaceTabReady && (activeWorkspaceTab === "overview" || visitedWorkspaceTabs.has("overview"))} key={connection ? `overview:${connection.ownerId}:${connection.repository}` : "overview:disconnected"}>
      <div className="overview-columns">
      <DashboardSection
        connection={connection}
        online={online}
        dashboardLayout={dashboardLayout}
        dashboardBlobSha={dashboardBlobSha}
        dashboardDirty={dashboardDirty}
        editingDashboard={editingDashboard}
        loadingDashboard={loadingDashboard}
        savingDashboard={savingDashboard}
        visibleWidgets={visibleDashboardWidgets}
        hiddenWidgets={hiddenDashboardWidgets}
        todayTasks={todayTaskFiles}
        calendarEvents={calendarEventFiles}
        loadingTasks={loadingTasks}
        loadingCalendarEvents={loadingCalendarEvents}
        habits={habitOrder.items}
        habitCheckIns={habitCheckInFiles}
        loadingHabits={loadingHabits}
        habitError={habitLoadError}
        onRefreshHabits={() => { if (!habitOrder.pending) void loadHabitDomain(); }}
        onOpenHabits={() => selectWorkspaceTab("habits")}
        todayHealth={todayHealth}
        todayHealthDate={todayHealthDate}
        todayHealthError={todayHealthError}
        loadingTodayHealth={loadingTodayHealth}
        onRefreshHealth={() => void loadTodayHealth(adapterRef.current, true)}
        onOpenHealth={() => selectWorkspaceTab("health")}
        savingTaskId={savingTaskId}
        savingCalendarEvent={savingCalendarEvent}
        savingCalendarEventId={savingCalendarEventId}
        currentTaskDate={currentTaskDate}
        onToggleEditing={() => setEditingDashboard((current) => !current)}
        onRefresh={() => loadDashboardLayout(adapterRef.current, connection?.ownerId)}
        onSaveLayout={saveDashboardLayout}
        onWidgetChange={changeDashboardWidget}
        onWidgetResize={resizeDashboardWidget}
        onReset={resetDashboardToDefault}
        onCompleteTask={(item) => updateTaskLifecycle(item, "complete")}
        onCalendarCompletionChange={updateCalendarEventCompletion}
      />

      <CaptureInboxSection
        key={connection?.repository ?? "disconnected"}
        connection={connection}
        online={online}
        captureView={captureView}
        inboxCaptures={captureModules.inbox.overview}
        archivedCaptures={captureModules.archived.overview}
        trashedCaptures={captureModules.trash.overview}
        visibleCaptures={visibleCaptureModule.overview}
        loadingCaptures={loadingCaptures}
        savingCaptureId={savingCaptureId}
        onEdit={editCapture}
        onOpenDestination={selectWorkspaceTab}
        onViewChange={setCaptureView}
        onRefresh={() => loadRecentCaptures()}
        onLifecycleChange={updateCaptureLifecycle}
      />
      </div>
      </WorkspaceTabPanel>


      <WorkspaceTabPanel tab="ideas" activeTab={activeWorkspaceTab} mounted={workspaceTabReady && (activeWorkspaceTab === "ideas" || visitedWorkspaceTabs.has("ideas"))} key={connection ? `ideas:${connection.ownerId}:${connection.repository}` : "ideas:disconnected"}>
        <CaptureInboxSection module="ideas" ideaComposer={{ text: ideaDraft.text, categoryChoice: ideaDraft.ideaCategory ?? "auto", onCategoryChange: (ideaCategory) => updateIdeaDraft({ ideaCategory }), onChange: (text) => updateIdeaDraft({ text }), onSave: () => saveCapture(ideaDraft.text), onClear: () => clearIdeaDraft(),
          saving: saving || Boolean(savingCaptureId), connected: Boolean(connection), online, storageFailed: ideaStorageFailed }} connection={connection} online={online} captureView={captureView}
          inboxCaptures={captureModules.inbox.ideas}
          archivedCaptures={captureModules.archived.ideas}
          trashedCaptures={captureModules.trash.ideas}
          visibleCaptures={visibleCaptureModule.ideas}
          loadingCaptures={loadingCaptures} savingCaptureId={savingCaptureId} onEdit={editCapture}
          onOpenDestination={selectWorkspaceTab} onViewChange={setCaptureView} onRefresh={() => loadRecentCaptures()} onLifecycleChange={updateCaptureLifecycle} />
      </WorkspaceTabPanel>

      <WorkspaceTabPanel tab="calendar" activeTab={activeWorkspaceTab} mounted={workspaceTabReady && (activeWorkspaceTab === "calendar" || visitedWorkspaceTabs.has("calendar"))} key={connection ? `calendar:${connection.ownerId}:${connection.repository}` : "calendar:disconnected"}>
      <CalendarSection
        key={connection?.timezone ?? "disconnected"}
        connection={connection}
        online={online}
        todayDate={currentTaskDate}
        eventFiles={calendarEventFiles}
        taskFiles={taskFiles}
        projectFiles={projectFiles}
        loadingProjects={loadingProjects}
        navigation={calendarNavigation}
        onOpenProject={(projectId) => {
          const project = projectFiles.find((item) => item.record.id === projectId);
          if (!project) return;
          setProjectView(project.record.deleted_at ? "trash" : project.record.data.status === "completed" ? "completed" : project.record.data.status === "cancelled" ? "cancelled" : project.record.data.status === "archived" ? "archived" : "current");
          setProjectFocusRequest({ projectId }); selectWorkspaceTab("projects");
        }}
        loading={loadingCalendarEvents}
        saving={savingCalendarEvent}
        savingEventId={savingCalendarEventId}
        reminders={calendarReminders}
        onCreate={saveCalendarEvent}
        onEdit={saveCalendarEventEdit}
        onLifecycleChange={updateCalendarEventLifecycle}
        onDeletionChange={updateCalendarEventDeletion}
        onCompletionChange={updateCalendarEventCompletion}
        onRefresh={() => Promise.all([loadCalendarEvents(), loadProjects(), loadTasks()])}
      />
      </WorkspaceTabPanel>


      <WorkspaceTabPanel tab="projects" activeTab={activeWorkspaceTab} mounted={workspaceTabReady && (activeWorkspaceTab === "projects" || visitedWorkspaceTabs.has("projects"))} key={connection ? `projects:${connection.ownerId}:${connection.repository}` : "projects:disconnected"}>
      <ProjectsSection
        connection={connection}
        online={online}
        projectName={projectName}
        projectTargetDate={projectTargetDate}
        projectFiles={projectFiles}
        projectPhaseFiles={projectPhaseFiles}
        milestoneFiles={milestoneFiles}
        projectNoteFiles={projectNoteFiles}
        projectFileReferenceFiles={projectFileReferenceFiles}
        activityEventFiles={activityEventFiles}
        currentProjectFiles={currentProjectFiles}
        completedProjectFiles={completedProjectFiles}
        cancelledProjectFiles={cancelledProjectFiles}
        archivedProjectFiles={archivedProjectFiles}
        trashedProjectFiles={trashedProjectFiles}
        visibleProjectFiles={visibleProjectFiles}
        projectView={projectView}
        taskFiles={taskFiles}
        calendarEventFiles={calendarEventFiles}
        loadingCalendarEvents={loadingCalendarEvents}
        savingCalendarEvent={savingCalendarEvent || savingCalendarEventId !== null || loadingCalendarEvents}
        reminders={calendarReminders}
        onCreateNoteReminder={saveCalendarEvent}
        focusRequest={projectFocusRequest}
        onOpenCalendar={(projectId, date) => { setCalendarNavigation({ projectId, date }); selectWorkspaceTab("calendar"); }}
        onOpenReport={(projectId) => { setReportProjectId(projectId); selectWorkspaceTab("reports"); }}
        loadingProjects={loadingProjects}
        loadingTasks={loadingTasks}
        onOpenTasks={(projectId) => { setTaskProjectId(currentProjectFiles.some((item) => item.record.id === projectId) ? projectId : ""); selectWorkspaceTab("tasks"); }}
        loadingProjectPhases={loadingProjectPhases}
        loadingMilestones={loadingMilestones}
        loadingProjectNotes={loadingProjectNotes}
        loadingProjectFileReferences={loadingProjectFileReferences}
        loadingActivityEvents={loadingActivityEvents}
        savingProject={savingProject}
        savingProjectId={savingProjectId}
        savingProjectPhaseProjectId={savingProjectPhaseProjectId}
        savingMilestoneProjectId={savingMilestoneProjectId}
        savingMilestoneId={savingMilestoneId}
        savingProjectNoteProjectId={savingProjectNoteProjectId}
        savingProjectNoteId={savingProjectNoteId}
        savingProjectFileReferenceProjectId={savingProjectFileReferenceProjectId}
        currentDate={currentTaskDate}
        onProjectNameChange={setProjectName}
        onProjectTargetDateChange={setProjectTargetDate}
        onCreateProject={saveProject}
        onProjectViewChange={setProjectView}
        onLifecycleChange={updateProjectLifecycle}
        onDeletionChange={updateProjectDeletion}
        onEditProject={saveProjectEdit}
        onCreatePhase={saveProjectPhase}
        onSetCurrentPhase={setCurrentProjectPhase}
        onCreateMilestone={saveMilestone}
        onMilestoneLifecycle={updateMilestoneLifecycle}
        onCreateProjectNote={saveProjectNote}
        onEditProjectNote={saveProjectNoteEdit}
        onCreateProjectFileReference={saveProjectFileReference}
        onRefresh={() => Promise.all([loadProjects(), loadTasks(), loadCalendarEvents(), loadProjectPhases(), loadMilestones(), loadProjectNotes(), loadProjectFileReferences(), loadActivityEvents()])}
      />
      </WorkspaceTabPanel>


      <WorkspaceTabPanel tab="tasks" activeTab={activeWorkspaceTab} mounted={workspaceTabReady && (activeWorkspaceTab === "tasks" || visitedWorkspaceTabs.has("tasks"))} key={connection ? `tasks:${connection.ownerId}:${connection.repository}` : "tasks:disconnected"}>
      <TasksSection
        connection={connection}
        online={online}
        taskTitle={taskTitle}
        taskCategory={taskCategory}
        taskPriority={taskPriority}
        taskProjectId={taskProjectId}
        taskDueDate={taskDueDate}
        taskView={taskView}
        taskFiles={taskFiles}
        projectFiles={projectFiles}
        selectableProjectFiles={currentProjectFiles}
        openTaskFiles={openTaskFiles}
        completedTaskFiles={completedTaskFiles}
        cancelledTaskFiles={cancelledTaskFiles}
        archivedTaskFiles={archivedTaskFiles}
        trashedTaskFiles={trashedTaskFiles}
        visibleTaskFiles={visibleTaskFiles}
        currentTaskDate={currentTaskDate}
        loadingTasks={loadingTasks}
        savingTask={savingTask}
        savingTaskId={savingTaskId}
        onTaskTitleChange={setTaskTitle}
        onTaskCategoryChange={setTaskCategory}
        onTaskPriorityChange={setTaskPriority}
        onTaskProjectIdChange={setTaskProjectId}
        onTaskDueDateChange={setTaskDueDate}
        onTaskViewChange={setTaskView}
        onCreateTask={saveTask}
        onRefresh={() => loadTasks()}
        onLifecycleChange={updateTaskLifecycle}
        onDeletionChange={updateTaskDeletion}
        onEditTask={saveTaskEdit}
        onCreateSubtask={saveSubtask}
      />


      </WorkspaceTabPanel>


      <WorkspaceTabPanel tab="learning" activeTab={activeWorkspaceTab} mounted={workspaceTabReady && (activeWorkspaceTab === "learning" || visitedWorkspaceTabs.has("learning"))} key={connection ? `learning:${connection.ownerId}:${connection.repository}` : "learning:disconnected"}>
      <LearningSection
        todayDate={currentTaskDate}
        connection={connection}
        online={online}
        areaItems={learningAreaFiles}
        goalItems={learningGoalFiles}
        activityItems={learningActivityFiles}
        resourceItems={learningResourceFiles}
        loading={loadingLearningAreas}
        savingArea={savingLearningArea}
        savingAreaId={savingLearningAreaId}
        savingGoal={savingLearningGoal}
        savingGoalId={savingLearningGoalId}
        savingActivity={savingLearningActivity}
        savingActivityId={savingLearningActivityId}
        savingResource={savingLearningResource}
        savingResourceId={savingLearningResourceId}
        onCreateArea={saveLearningArea}
        onEditArea={saveLearningAreaEdit}
        onAreaStatusChange={updateLearningAreaStatus}
        onAreaDeletionChange={updateLearningAreaDeletion}
        onCreateGoal={saveLearningGoal}
        onEditGoal={saveLearningGoalEdit}
        onGoalStatusChange={updateLearningGoalStatus}
        onGoalDeletionChange={updateLearningGoalDeletion}
        onCreateActivity={saveLearningActivity}
        onEditActivity={saveLearningActivityEdit}
        onActivityDeletionChange={updateLearningActivityDeletion}
        onCreateResource={saveLearningResource}
        onEditResource={saveLearningResourceEdit}
        onResourceStatusChange={updateLearningResourceStatus}
        onResourceDeletionChange={updateLearningResourceDeletion}
        onRefresh={() => loadLearningAreas()}
      />
      </WorkspaceTabPanel>


      <WorkspaceTabPanel tab="habits" activeTab={activeWorkspaceTab} mounted={workspaceTabReady && (activeWorkspaceTab === "habits" || visitedWorkspaceTabs.has("habits"))} key={connection ? `habits:${connection.ownerId}:${connection.repository}` : "habits:disconnected"}>
      <HabitsSection
        connection={connection}
        online={online}
        todayDate={currentTaskDate}
        habits={habitOrder.items}
        rules={habitRuleFiles}
        checkIns={habitCheckInFiles}
        sleepSessions={habitSleep.sessions}
        sleepLoading={habitSleep.loading}
        sleepError={habitSleep.error}
        loading={loadingHabits}
        saving={savingHabit}
        savingId={savingHabitId}
        onCreate={saveHabit}
        onMove={moveHabitItem}
        onRename={renameHabitItem}
        orderStatus={habitOrder.status}
        orderError={habitOrder.error}
        onRetryOrder={habitOrder.retry}
        onDiscardOrder={habitOrder.discard}
        onStatusChange={updateHabitStatus}
        onDeletionChange={updateHabitDeletion}
        onCheckIn={saveManualHabitCheckIn}
        onConfirmSleepSuggestion={confirmSleepHabitSuggestion}
        onRepairSleepDates={repairSleepHabitDates}
        onRefresh={() => { if (!habitOrder.pending) { void loadHabitDomain(); void refreshHabitSleep(); } }}
      />
      </WorkspaceTabPanel>


      <WorkspaceTabPanel tab="health" activeTab={activeWorkspaceTab} mounted={workspaceTabReady && (activeWorkspaceTab === "health" || visitedWorkspaceTabs.has("health"))} key={connection ? `health:${connection.ownerId}:${connection.repository}` : "health:disconnected"}>
      <HealthRecordsSection
        adapter={adapterRef.current}
        ownerId={connection?.ownerId ?? ""}
        online={online}
        connectionMethod={connectionMethod}
        connected={connection !== null}
        timezone={connection?.timezone ?? "Asia/Shanghai"}
        loading={loadingHealth}
        loaded={healthLoaded}
        error={healthLoadError}
        unverifiedWorkoutCount={healthUnverifiedWorkoutCount}
        sleepSessions={sleepSessionFiles}
        workouts={workoutFiles}
        archive={healthArchive}
        loadTrailHistory={loadTrailHistory}
        onMonthChange={(month) => void loadHealthMonth(month)}
        staging={healthStagingFiles}
        onRefresh={() => void loadHealthDomain()}
      />
      <CorosConnectionSection connectionMethod={connectionMethod} onClearHealthCache={clearHealthCache} cacheBusy={loadingHealth} />
      </WorkspaceTabPanel>


      <WorkspaceTabPanel tab="training" activeTab={activeWorkspaceTab} mounted={workspaceTabReady && (activeWorkspaceTab === "training" || visitedWorkspaceTabs.has("training"))} key={connection ? `training:${connection.ownerId}:${connection.repository}` : "training:disconnected"}>
        <TrainingPlansSection connection={connection} online={online} files={training.files} loading={training.loading} ready={training.ready} saving={training.saving} error={training.error} onRefresh={() => void training.load()} onSave={training.save} onDelete={training.remove} onRestore={training.restore} />
      </WorkspaceTabPanel>
      <WorkspaceTabPanel tab="notices" activeTab={activeWorkspaceTab} mounted={workspaceTabReady && (activeWorkspaceTab === "notices" || visitedWorkspaceTabs.has("notices"))} key={connection ? `notices:${connection.ownerId}:${connection.repository}` : "notices:disconnected"}>
        <NoticesSection connection={connection} online={online} files={notices.files} loading={notices.loading} ready={notices.ready} saving={notices.saving} error={notices.error} onRefresh={() => void notices.load()} onSave={notices.save} onDelete={notices.remove} onRestore={notices.restore} />
      </WorkspaceTabPanel>
      <WorkspaceTabPanel tab="travel" activeTab={activeWorkspaceTab} mounted={workspaceTabReady && (activeWorkspaceTab === "travel" || visitedWorkspaceTabs.has("travel"))} key={connection ? `travel:${connection.ownerId}:${connection.repository}` : "travel:disconnected"}>
        <TravelSection nationalMapRequest={travelNationalMapRequest} connection={connection} online={online} files={travel.files} loading={travel.loading} ready={travel.ready} saving={travel.saving} error={travel.error} onRefresh={() => void travel.load()} onSave={travel.save} onDelete={travel.remove} onRestore={travel.restore} />
      </WorkspaceTabPanel>

      <WorkspaceTabPanel tab="reports" activeTab={activeWorkspaceTab} mounted={workspaceTabReady && (activeWorkspaceTab === "reports" || visitedWorkspaceTabs.has("reports"))} key={connection ? `reports:${connection.ownerId}:${connection.repository}` : "reports:disconnected"}>
      <ReportsSection
        connection={connection}
        projectId={reportProjectId}
        onProjectIdChange={setReportProjectId}
        todayDate={currentTaskDate}
        taskFiles={taskFiles}
        projectFiles={projectFiles}
        milestoneFiles={milestoneFiles}
        calendarEventFiles={calendarEventFiles}
        activityEventFiles={activityEventFiles}
        timeEntryFiles={timeEntryFiles}
        reportDraftFiles={reportDraftFiles}
        loading={loadingTasks || loadingTimeEntries || loadingProjects || loadingMilestones || loadingCalendarEvents || loadingActivityEvents || loadingReportDrafts}
        savingDraft={savingReportDraft}
        onRefresh={() => void Promise.all([loadTasks(), loadTimeEntries(), loadProjects(), loadMilestones(), loadCalendarEvents(), loadActivityEvents(), loadReportDrafts()])}
        onSaveDraft={saveReportDraft}
      />
      </WorkspaceTabPanel>


      <WorkspaceTabPanel tab="data" activeTab={activeWorkspaceTab} mounted={workspaceTabReady && (activeWorkspaceTab === "data" || visitedWorkspaceTabs.has("data"))} key={connection ? `data:${connection.ownerId}:${connection.repository}` : "data:disconnected"}>
      <div className="settings-heading">
        <div><h2 id="settings-title">设置</h2><p>备份与恢复、运行状态。</p></div>
        <button className="secondary-button" type="button" onClick={() => selectWorkspaceTab("overview")}>返回概览</button>
      </div>
      <PortabilitySection
        connection={connection}
        online={online}
        exporting={exporting}
        exportProgress={exportProgress}
        checkingRestore={checkingRestore}
        checkingRestoreTarget={checkingRestoreTarget}
        restoring={restoring}
        exportResult={exportResult}
        restoreResult={restoreResult}
        migrationDryRun={migrationDryRun}
        restoreTargetOwner={restoreTargetOwner}
        restoreTargetRepository={restoreTargetRepository}
        restorePlan={restorePlan}
        restoreConfirmation={restoreConfirmation}
        restoreCommitSha={restoreCommitSha}
        onExport={downloadPortableExport}
        onPreflight={preflightRestore}
        onTargetOwnerChange={setRestoreTargetOwner}
        onTargetRepositoryChange={setRestoreTargetRepository}
        onResetTarget={resetRestoreTarget}
        onCheckTarget={checkRestoreTarget}
        onConfirmationChange={setRestoreConfirmation}
        onRestore={executePortableRestore}
      />
      <ReadinessSection readiness={readiness} connectionMethod={connectionMethod} />
      </WorkspaceTabPanel>


      <footer className="page-footer">
        <span>Nexus</span>
        <span>GitHub live sync · Phase 1C</span>
      </footer>
    </main>
  );
}

function selectSyncedProjects(
  projectFiles: SyncedProject[],
  select: (records: SyncedProject["record"][]) => SyncedProject["record"][],
) {
  const byId = new Map(projectFiles.map((item) => [item.record.id, item]));
  return select(projectFiles.map((item) => item.record))
    .map((record) => byId.get(record.id))
    .filter((item): item is SyncedProject => Boolean(item));
}
