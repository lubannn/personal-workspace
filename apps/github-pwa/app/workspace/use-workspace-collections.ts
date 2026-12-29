"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";

import { GitHubContentsAdapter, GitHubDataError, type GitHubDirectoryItem } from "../../../../src/lib/github-data/github-contents";
import {
  DASHBOARD_LAYOUT_PATH,
  createDefaultDashboardLayout,
  parseDashboardLayout,
  type DashboardLayout,
} from "../../../../src/lib/github-data/dashboard-layout";
import { parseTaskRecord } from "../../../../src/lib/github-data/tasks";
import { parseTimeEntryRecord } from "../../../../src/lib/github-data/time-entries";
import { parseProjectRecord } from "../../../../src/lib/github-data/projects";
import { parseProjectPhaseRecord } from "../../../../src/lib/github-data/project-phases";
import { parseMilestoneRecord } from "../../../../src/lib/github-data/milestones";
import { parseProjectNoteRecord } from "../../../../src/lib/github-data/project-notes";
import { parseProjectFileReferenceRecord } from "../../../../src/lib/github-data/project-file-references";
import { parseActivityEventRecord } from "../../../../src/lib/github-data/activity-events";
import { parseCalendarEventRecord } from "../../../../src/lib/github-data/calendar-events";
import { parseReportDraftRecord } from "../../../../src/lib/github-data/report-drafts";
import { JournalArchiveReader } from "../../../../src/lib/github-data/journal-archive-reader";
import { parseJournalSegmentRecord } from "../../../../src/lib/github-data/journal-segments";
import { parseJournalRevisionRecord } from "../../../../src/lib/github-data/journal-revisions";
import { parseJournalImportCheckpointRecord } from "../../../../src/lib/github-data/journal-import-checkpoints";
import { parseObsidianDocumentRecord } from "../../../../src/lib/github-data/obsidian-documents";
import { parseSyncConflictRecord } from "../../../../src/lib/github-data/sync-conflicts";
import { parseLearningAreaRecord } from "../../../../src/lib/github-data/learning-areas";
import { parseLearningGoalRecord } from "../../../../src/lib/github-data/learning-goals";
import { parseLearningActivityRecord } from "../../../../src/lib/github-data/learning-activities";
import { parseLearningResourceRecord } from "../../../../src/lib/github-data/learning-resources";
import { parseHabitRecord } from "../../../../src/lib/github-data/habits";
import { parseHabitRuleRecord } from "../../../../src/lib/github-data/habit-rules";
import { parseHabitCheckInRecord } from "../../../../src/lib/github-data/habit-check-ins";
import { parseCaptureRecord } from "../../../../src/lib/github-data/workspace";
import { localDateInTimezone } from "./page-model";
import { HealthArchiveReader, type HealthArchiveSnapshot } from "./health-archive-reader";
import { friendlyError, type SyncedActivityEvent, type SyncedCalendarEvent, type SyncedCapture, type SyncedHabit, type SyncedHabitCheckIn, type SyncedHabitRule, type SyncedHealthMetric, type SyncedHealthStagingRecord, type SyncedJournalEntry, type SyncedJournalImportCheckpoint, type SyncedJournalRevision, type SyncedJournalSegment, type SyncedLearningActivity, type SyncedLearningArea, type SyncedLearningGoal, type SyncedLearningResource, type SyncedMilestone, type SyncedObsidianDocument, type SyncedProject, type SyncedProjectFileReference, type SyncedProjectNote, type SyncedProjectPhase, type SyncedReportDraft, type SyncedSleepSession, type SyncedSyncConflict, type SyncedTask, type SyncedTimeEntry, type SyncedWorkout } from "./page-model";

type Options = {
  adapterRef: MutableRefObject<GitHubContentsAdapter | null>;
  setErrorMessage: (message: string) => void;
  setDashboardClean: () => void;
  timezone?: string;
  healthVisible?: boolean;
};

export function useWorkspaceCollections({ adapterRef, setErrorMessage, setDashboardClean, timezone = "Asia/Shanghai", healthVisible = true }: Options) {
  const [captureFiles, setCaptureFiles] = useState<SyncedCapture[]>([]);
  const [taskFiles, setTaskFiles] = useState<SyncedTask[]>([]);
  const [timeEntryFiles, setTimeEntryFiles] = useState<SyncedTimeEntry[]>([]);
  const [projectFiles, setProjectFiles] = useState<SyncedProject[]>([]);
  const [projectPhaseFiles, setProjectPhaseFiles] = useState<SyncedProjectPhase[]>([]);
  const [milestoneFiles, setMilestoneFiles] = useState<SyncedMilestone[]>([]);
  const [projectNoteFiles, setProjectNoteFiles] = useState<SyncedProjectNote[]>([]);
  const [projectFileReferenceFiles, setProjectFileReferenceFiles] = useState<SyncedProjectFileReference[]>([]);
  const [activityEventFiles, setActivityEventFiles] = useState<SyncedActivityEvent[]>([]);
  const [calendarEventFiles, setCalendarEventFiles] = useState<SyncedCalendarEvent[]>([]);
  const [reportDraftFiles, setReportDraftFiles] = useState<SyncedReportDraft[]>([]);
  const [journalEntryFiles, setJournalEntryFiles] = useState<SyncedJournalEntry[]>([]);
  const [journalEntryCatalog, setJournalEntryCatalog] = useState<GitHubDirectoryItem[]>([]);
  const [journalCatalogReady, setJournalCatalogReady] = useState(false);
  const [journalLoadedMonths, setJournalLoadedMonths] = useState<string[]>([]);
  const [journalLoadError, setJournalLoadError] = useState("");
  const journalReaderRef = useRef<{ adapter: GitHubContentsAdapter; reader: JournalArchiveReader } | null>(null);
  const journalRequestRef = useRef<{ controller: AbortController; adapter: GitHubContentsAdapter; month?: string } | null>(null);
  const [journalSegmentFiles, setJournalSegmentFiles] = useState<SyncedJournalSegment[]>([]);
  const [journalRevisionFiles, setJournalRevisionFiles] = useState<SyncedJournalRevision[]>([]);
  const [journalImportCheckpointFiles, setJournalImportCheckpointFiles] = useState<SyncedJournalImportCheckpoint[]>([]);
  const [obsidianDocumentFiles, setObsidianDocumentFiles] = useState<SyncedObsidianDocument[]>([]);
  const [syncConflictFiles, setSyncConflictFiles] = useState<SyncedSyncConflict[]>([]);
  const [learningAreaFiles, setLearningAreaFiles] = useState<SyncedLearningArea[]>([]);
  const [learningGoalFiles, setLearningGoalFiles] = useState<SyncedLearningGoal[]>([]);
  const [learningActivityFiles, setLearningActivityFiles] = useState<SyncedLearningActivity[]>([]);
  const [learningResourceFiles, setLearningResourceFiles] = useState<SyncedLearningResource[]>([]);
  const [habitFiles, setHabitFiles] = useState<SyncedHabit[]>([]);
  const [habitRuleFiles, setHabitRuleFiles] = useState<SyncedHabitRule[]>([]);
  const [habitCheckInFiles, setHabitCheckInFiles] = useState<SyncedHabitCheckIn[]>([]);
  const [healthStagingFiles, setHealthStagingFiles] = useState<SyncedHealthStagingRecord[]>([]);
  const [healthMetricFiles, setHealthMetricFiles] = useState<SyncedHealthMetric[]>([]);
  const [sleepSessionFiles, setSleepSessionFiles] = useState<SyncedSleepSession[]>([]);
  const [workoutFiles, setWorkoutFiles] = useState<SyncedWorkout[]>([]);
  const [healthLoaded, setHealthLoaded] = useState(false);
  const [healthLoadError, setHealthLoadError] = useState("");
  const [healthUnverifiedWorkoutCount, setHealthUnverifiedWorkoutCount] = useState(0);
  const healthLoadRequestRef = useRef(0);
  const healthReaderRef = useRef<{ adapter: GitHubContentsAdapter; reader: HealthArchiveReader; timezone: string } | null>(null);
  const healthRequestRef = useRef<{ controller: AbortController; promise: Promise<boolean>; month?: string; recentDate?: string; refresh: boolean } | null>(null);
  const healthMonthRef = useRef("");
  const healthRefreshQueuedRef = useRef<Promise<boolean> | null>(null);
  const todayHealthRefreshQueuedRef = useRef<Promise<boolean> | null>(null);
  const healthPrefetchRef = useRef<{ controller: AbortController; timer: ReturnType<typeof setTimeout> } | null>(null);
  const healthVisibleRef = useRef(healthVisible);
  useEffect(() => {
    healthVisibleRef.current = healthVisible;
    if (!healthVisible && healthPrefetchRef.current) {
      clearTimeout(healthPrefetchRef.current.timer);
      healthPrefetchRef.current.controller.abort();
      healthPrefetchRef.current = null;
    }
    return () => {
      if (healthPrefetchRef.current) {
        clearTimeout(healthPrefetchRef.current.timer);
        healthPrefetchRef.current.controller.abort();
        healthPrefetchRef.current = null;
      }
    };
  }, [healthVisible]);
  const [todayHealth, setTodayHealth] = useState<HealthArchiveSnapshot | null>(null);
  const [todayHealthDate, setTodayHealthDate] = useState("");
  const [todayHealthError, setTodayHealthError] = useState("");
  const [loadingTodayHealth, setLoadingTodayHealth] = useState(false);
  const [healthArchive, setHealthArchive] = useState<HealthArchiveSnapshot | null>(null);
  const [dashboardLayout, setDashboardLayout] = useState<DashboardLayout | null>(null);
  const [dashboardBlobSha, setDashboardBlobSha] = useState<string | null>(null);
  const [loadingCaptures, setLoadingCaptures] = useState(false);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [loadingTimeEntries, setLoadingTimeEntries] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [loadingProjectPhases, setLoadingProjectPhases] = useState(false);
  const [loadingMilestones, setLoadingMilestones] = useState(false);
  const [loadingProjectNotes, setLoadingProjectNotes] = useState(false);
  const [loadingProjectFileReferences, setLoadingProjectFileReferences] = useState(false);
  const [loadingActivityEvents, setLoadingActivityEvents] = useState(false);
  const [loadingCalendarEvents, setLoadingCalendarEvents] = useState(false);
  const [loadingReportDrafts, setLoadingReportDrafts] = useState(false);
  const [loadingJournalEntries, setLoadingJournalEntries] = useState(false);
  const [loadingJournalSegments, setLoadingJournalSegments] = useState(false);
  const [loadingJournalRevisions, setLoadingJournalRevisions] = useState(false);
  const [loadingJournalImportCheckpoints, setLoadingJournalImportCheckpoints] = useState(false);
  const [loadingObsidianDocuments, setLoadingObsidianDocuments] = useState(false);
  const [loadingSyncConflicts, setLoadingSyncConflicts] = useState(false);
  const [loadingLearningAreas, setLoadingLearningAreas] = useState(false);
  const [loadingHabits, setLoadingHabits] = useState(false);
  const [habitLoadError, setHabitLoadError] = useState("");
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [loadingDashboard, setLoadingDashboard] = useState(false);

  const loadRecentCaptures = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingCaptures(true);
    setErrorMessage("");
    try {
      let items;
      try {
        items = await adapter.listDirectory("data/captures");
      } catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") {
          setCaptureFiles([]);
          return;
        }
        throw error;
      }
      const candidates = items
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedCapture[] = [];
      const batchSize = 6;
      for (let index = 0; index < candidates.length; index += batchSize) {
        records.push(...(await Promise.all(candidates.slice(index, index + batchSize).map(async (item) => {
          try {
            const file = await adapter.readText(item.path);
            return { record: parseCaptureRecord(file.text), path: file.path, blobSha: file.blobSha };
          } catch {
            return null;
          }
        }))).filter((item): item is SyncedCapture => item !== null));
      }
      setCaptureFiles(records);
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setLoadingCaptures(false);
    }
  }, [adapterRef, setErrorMessage]);

  const loadTasks = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingTasks(true);
    setErrorMessage("");
    try {
      let items;
      try {
        items = await adapter.listDirectory("data/tasks");
      } catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") {
          setTaskFiles([]);
          return;
        }
        throw error;
      }
      const candidates = items
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedTask[] = [];
      const batchSize = 6;
      for (let index = 0; index < candidates.length; index += batchSize) {
        records.push(...(await Promise.all(candidates.slice(index, index + batchSize).map(async (item) => {
          try {
            const file = await adapter.readText(item.path);
            return { record: parseTaskRecord(file.text), path: file.path, blobSha: file.blobSha };
          } catch {
            return null;
          }
        }))).filter((item): item is SyncedTask => item !== null));
      }
      setTaskFiles(records);
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setLoadingTasks(false);
    }
  }, [adapterRef, setErrorMessage]);

  const loadTimeEntries = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingTimeEntries(true);
    setErrorMessage("");
    try {
      let items;
      try { items = await adapter.listDirectory("data/time-entries"); }
      catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") { setTimeEntryFiles([]); return; }
        throw error;
      }
      const candidates = items.filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedTimeEntry[] = [];
      for (let index = 0; index < candidates.length; index += 6) {
        records.push(...(await Promise.all(candidates.slice(index, index + 6).map(async (item) => {
          try { const file = await adapter.readText(item.path); return { record: parseTimeEntryRecord(file.text), path: file.path, blobSha: file.blobSha }; }
          catch { return null; }
        }))).filter((item): item is SyncedTimeEntry => item !== null));
      }
      setTimeEntryFiles(records);
    } catch (error) { setErrorMessage(friendlyError(error)); }
    finally { setLoadingTimeEntries(false); }
  }, [adapterRef, setErrorMessage]);

  const loadProjects = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingProjects(true);
    setErrorMessage("");
    try {
      let items;
      try {
        items = await adapter.listDirectory("data/projects");
      } catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") {
          setProjectFiles([]);
          return;
        }
        throw error;
      }
      const candidates = items
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedProject[] = [];
      const batchSize = 6;
      for (let index = 0; index < candidates.length; index += batchSize) {
        records.push(...(await Promise.all(candidates.slice(index, index + batchSize).map(async (item) => {
          try {
            const file = await adapter.readText(item.path);
            return { record: parseProjectRecord(file.text), path: file.path, blobSha: file.blobSha };
          } catch {
            return null;
          }
        }))).filter((item): item is SyncedProject => item !== null));
      }
      setProjectFiles(records);
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setLoadingProjects(false);
    }
  }, [adapterRef, setErrorMessage]);

  const loadProjectPhases = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingProjectPhases(true);
    setErrorMessage("");
    try {
      let items;
      try {
        items = await adapter.listDirectory("data/project-phases");
      } catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") {
          setProjectPhaseFiles([]);
          return;
        }
        throw error;
      }
      const candidates = items
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedProjectPhase[] = [];
      const batchSize = 6;
      for (let index = 0; index < candidates.length; index += batchSize) {
        records.push(...(await Promise.all(candidates.slice(index, index + batchSize).map(async (item) => {
          try {
            const file = await adapter.readText(item.path);
            return { record: parseProjectPhaseRecord(file.text), path: file.path, blobSha: file.blobSha };
          } catch {
            return null;
          }
        }))).filter((item): item is SyncedProjectPhase => item !== null));
      }
      setProjectPhaseFiles(records);
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setLoadingProjectPhases(false);
    }
  }, [adapterRef, setErrorMessage]);

  const loadMilestones = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingMilestones(true);
    setErrorMessage("");
    try {
      let items;
      try {
        items = await adapter.listDirectory("data/milestones");
      } catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") {
          setMilestoneFiles([]);
          return;
        }
        throw error;
      }
      const candidates = items
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedMilestone[] = [];
      const batchSize = 6;
      for (let index = 0; index < candidates.length; index += batchSize) {
        records.push(...(await Promise.all(candidates.slice(index, index + batchSize).map(async (item) => {
          try {
            const file = await adapter.readText(item.path);
            return { record: parseMilestoneRecord(file.text), path: file.path, blobSha: file.blobSha };
          } catch {
            return null;
          }
        }))).filter((item): item is SyncedMilestone => item !== null));
      }
      setMilestoneFiles(records);
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setLoadingMilestones(false);
    }
  }, [adapterRef, setErrorMessage]);

  const loadProjectNotes = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingProjectNotes(true);
    setErrorMessage("");
    try {
      let items;
      try {
        items = await adapter.listDirectory("data/project-notes");
      } catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") {
          setProjectNoteFiles([]);
          return;
        }
        throw error;
      }
      const candidates = items
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedProjectNote[] = [];
      const batchSize = 6;
      for (let index = 0; index < candidates.length; index += batchSize) {
        records.push(...(await Promise.all(candidates.slice(index, index + batchSize).map(async (item) => {
          try {
            const file = await adapter.readText(item.path);
            return { record: parseProjectNoteRecord(file.text), path: file.path, blobSha: file.blobSha };
          } catch {
            return null;
          }
        }))).filter((item): item is SyncedProjectNote => item !== null));
      }
      setProjectNoteFiles(records);
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setLoadingProjectNotes(false);
    }
  }, [adapterRef, setErrorMessage]);

  const loadActivityEvents = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingActivityEvents(true);
    setErrorMessage("");
    try {
      let items;
      try {
        items = await adapter.listDirectory("data/activity-events");
      } catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") {
          setActivityEventFiles([]);
          return;
        }
        throw error;
      }
      const candidates = items
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedActivityEvent[] = [];
      const batchSize = 6;
      for (let index = 0; index < candidates.length; index += batchSize) {
        records.push(...(await Promise.all(candidates.slice(index, index + batchSize).map(async (item) => {
          try {
            const file = await adapter.readText(item.path);
            return { record: parseActivityEventRecord(file.text), path: file.path, blobSha: file.blobSha };
          } catch {
            return null;
          }
        }))).filter((item): item is SyncedActivityEvent => item !== null));
      }
      setActivityEventFiles(records);
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setLoadingActivityEvents(false);
    }
  }, [adapterRef, setErrorMessage]);

  const loadCalendarEvents = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingCalendarEvents(true);
    setErrorMessage("");
    try {
      let items;
      try {
        items = await adapter.listDirectory("data/calendar-events");
      } catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") {
          setCalendarEventFiles([]);
          return;
        }
        throw error;
      }
      const candidates = items
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedCalendarEvent[] = [];
      const batchSize = 6;
      for (let index = 0; index < candidates.length; index += batchSize) {
        records.push(...(await Promise.all(candidates.slice(index, index + batchSize).map(async (item) => {
          try {
            const file = await adapter.readText(item.path);
            return { record: parseCalendarEventRecord(file.text), path: file.path, blobSha: file.blobSha };
          } catch {
            return null;
          }
        }))).filter((item): item is SyncedCalendarEvent => item !== null));
      }
      setCalendarEventFiles(records);
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setLoadingCalendarEvents(false);
    }
  }, [adapterRef, setErrorMessage]);

  const loadReportDrafts = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingReportDrafts(true);
    setErrorMessage("");
    try {
      let items;
      try {
        items = await adapter.listDirectory("data/report-drafts");
      } catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") {
          setReportDraftFiles([]);
          return;
        }
        throw error;
      }
      const candidates = items
        .filter((item) => item.type === "file" && item.name.endsWith(".json"))
        .sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedReportDraft[] = [];
      const batchSize = 6;
      for (let index = 0; index < candidates.length; index += batchSize) {
        records.push(...(await Promise.all(candidates.slice(index, index + batchSize).map(async (item) => {
          try {
            const file = await adapter.readText(item.path);
            return { record: parseReportDraftRecord(file.text), path: file.path, blobSha: file.blobSha };
          } catch {
            return null;
          }
        }))).filter((item): item is SyncedReportDraft => item !== null));
      }
      setReportDraftFiles(records);
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setLoadingReportDrafts(false);
    }
  }, [adapterRef, setErrorMessage]);

  const loadJournalView = useCallback(async (adapter: GitHubContentsAdapter | null, month?: string, refresh = false) => {
    if (!adapter) return;
    const previous = journalRequestRef.current;
    if (!refresh && previous?.adapter === adapter && previous.month === month) return;
    previous?.controller.abort();
    if (journalReaderRef.current?.adapter !== adapter) {
      journalReaderRef.current = { adapter, reader: new JournalArchiveReader(adapter) };
      setJournalCatalogReady(false);
      setJournalEntryCatalog([]);
      setJournalEntryFiles([]);
      setJournalLoadedMonths([]);
    }
    const { reader } = journalReaderRef.current;
    const request = { controller: new AbortController(), adapter, month };
    const { signal } = request.controller;
    journalRequestRef.current = request;
    const cached = Boolean(month && reader.isMonthLoaded(month));
    setLoadingJournalEntries(!cached || refresh);
    setJournalLoadError("");
    setErrorMessage("");
    let catalogReceived = false;
    try {
      // Rapid arrow clicks should fetch the final selected month, not every
      // intermediate month. Cached months remain immediate.
      if (month && !cached && !refresh) await waitForJournalRead(signal);
      const read = () => reader.load(month, {
        refresh: refresh && !catalogReceived, signal,
        onCatalog: (catalogSnapshot) => {
          if (signal.aborted || adapterRef.current !== adapter || journalRequestRef.current !== request) return;
          catalogReceived = true;
          // Counts and calendar dates only need the catalog, not diary bodies.
          setJournalEntryCatalog(catalogSnapshot.catalog);
          setJournalCatalogReady(catalogSnapshot.catalogReady);
          setJournalEntryFiles(catalogSnapshot.entries);
          setJournalLoadedMonths(catalogSnapshot.loadedMonths);
        },
        onProgress: (progress) => {
          if (signal.aborted || adapterRef.current !== adapter || journalRequestRef.current !== request) return;
          setJournalEntryFiles(progress.entries);
        },
      });
      const snapshot = await read().catch(async (error: unknown) => {
        // Retry a broken transfer once, reusing the verified catalog and completed batches.
        if (!(error instanceof GitHubDataError && error.code === "GITHUB_TRANSPORT_ERROR")) throw error;
        await waitForJournalRead(signal, 500);
        if (adapterRef.current !== adapter || journalRequestRef.current !== request) throw error;
        return read();
      });
      if (signal.aborted || adapterRef.current !== adapter || journalRequestRef.current !== request) return;
      setJournalEntryCatalog(snapshot.catalog);
      setJournalCatalogReady(snapshot.catalogReady);
      setJournalEntryFiles(snapshot.entries);
      setJournalLoadedMonths(snapshot.loadedMonths);
    } catch (error) {
      if (signal.aborted || adapterRef.current !== adapter || journalRequestRef.current !== request) return;
      const stage = catalogReceived ? "日记正文" : "日记目录";
      const message = error instanceof GitHubDataError && error.code === "GITHUB_TRANSPORT_ERROR"
        ? `${stage}读取中断，已自动重试一次。请点击「从 GitHub 刷新」重试。`
        : error instanceof GitHubDataError || error instanceof SyntaxError
          ? friendlyError(error)
          : `${stage}无法加载，请点击「从 GitHub 刷新」重试。`;
      setJournalLoadError(message); setErrorMessage(message);
      // Tell WorkspaceModuleLoader to drop this failed load on tab re-entry.
      return false;
    } finally {
      if (journalRequestRef.current === request) {
        journalRequestRef.current = null;
        setLoadingJournalEntries(false);
      }
    }
  }, [adapterRef, setErrorMessage]);

  const loadJournalEntries = useCallback((adapter = adapterRef.current, month?: string) => loadJournalView(adapter, month, true), [adapterRef, loadJournalView]);
  const loadJournalMonth = useCallback((month: string, adapter = adapterRef.current) => loadJournalView(adapter, month), [adapterRef, loadJournalView]);
  const loadRecentJournalEntries = useCallback(() => loadJournalView(adapterRef.current), [adapterRef, loadJournalView]);

  function rememberJournalEntry(item: SyncedJournalEntry, adapter: GitHubContentsAdapter) {
    if (adapterRef.current !== adapter) return false;
    if (journalReaderRef.current?.adapter !== adapter) journalReaderRef.current = { adapter, reader: new JournalArchiveReader(adapter) };
    const { reader } = journalReaderRef.current;
    reader.remember(item);
    setJournalEntryCatalog(reader.snapshot().catalog);
    setJournalEntryFiles((entries) => [item, ...entries.filter((entry) => entry.path !== item.path)]);
    return true;
  }

  const loadJournalSegments = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingJournalSegments(true);
    setErrorMessage("");
    try {
      let items;
      try { items = await adapter.listDirectory("data/journal-segments"); }
      catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") { setJournalSegmentFiles([]); return; }
        throw error;
      }
      const candidates = items.filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedJournalSegment[] = [];
      for (let index = 0; index < candidates.length; index += 6) {
        records.push(...(await Promise.all(candidates.slice(index, index + 6).map(async (item) => {
          try { const file = await adapter.readText(item.path); return { record: parseJournalSegmentRecord(file.text), path: file.path, blobSha: file.blobSha }; }
          catch { return null; }
        }))).filter((item): item is SyncedJournalSegment => item !== null));
      }
      setJournalSegmentFiles(records);
    } catch (error) { setErrorMessage(friendlyError(error)); }
    finally { setLoadingJournalSegments(false); }
  }, [adapterRef, setErrorMessage]);

  const loadJournalRevisions = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingJournalRevisions(true);
    setErrorMessage("");
    try {
      let items;
      try { items = await adapter.listDirectory("data/journal-revisions"); }
      catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") { setJournalRevisionFiles([]); return; }
        throw error;
      }
      const candidates = items.filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedJournalRevision[] = [];
      for (let index = 0; index < candidates.length; index += 6) {
        records.push(...(await Promise.all(candidates.slice(index, index + 6).map(async (item) => {
          try { const file = await adapter.readText(item.path); return { record: parseJournalRevisionRecord(file.text), path: file.path, blobSha: file.blobSha }; }
          catch { return null; }
        }))).filter((item): item is SyncedJournalRevision => item !== null));
      }
      setJournalRevisionFiles(records);
    } catch (error) { setErrorMessage(friendlyError(error)); }
    finally { setLoadingJournalRevisions(false); }
  }, [adapterRef, setErrorMessage]);

  const loadJournalImportCheckpoints = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingJournalImportCheckpoints(true);
    setErrorMessage("");
    try {
      let items;
      try { items = await adapter.listDirectory("data/journal-import-checkpoints"); }
      catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") { setJournalImportCheckpointFiles([]); return; }
        throw error;
      }
      const candidates = items.filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedJournalImportCheckpoint[] = [];
      for (let index = 0; index < candidates.length; index += 6) {
        records.push(...(await Promise.all(candidates.slice(index, index + 6).map(async (item) => {
          try { const file = await adapter.readText(item.path); return { record: parseJournalImportCheckpointRecord(file.text), path: file.path, blobSha: file.blobSha }; }
          catch { return null; }
        }))).filter((item): item is SyncedJournalImportCheckpoint => item !== null));
      }
      setJournalImportCheckpointFiles(records);
    } catch (error) { setErrorMessage(friendlyError(error)); }
    finally { setLoadingJournalImportCheckpoints(false); }
  }, [adapterRef, setErrorMessage]);

  const loadObsidianDocuments = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingObsidianDocuments(true);
    setErrorMessage("");
    try {
      let items;
      try { items = await adapter.listDirectory("data/obsidian-documents"); }
      catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") { setObsidianDocumentFiles([]); return; }
        throw error;
      }
      const candidates = items.filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedObsidianDocument[] = [];
      for (let index = 0; index < candidates.length; index += 6) {
        records.push(...(await Promise.all(candidates.slice(index, index + 6).map(async (item) => {
          try { const file = await adapter.readText(item.path); return { record: parseObsidianDocumentRecord(file.text), path: file.path, blobSha: file.blobSha }; }
          catch { return null; }
        }))).filter((item): item is SyncedObsidianDocument => item !== null));
      }
      setObsidianDocumentFiles(records);
    } catch (error) { setErrorMessage(friendlyError(error)); }
    finally { setLoadingObsidianDocuments(false); }
  }, [adapterRef, setErrorMessage]);

  const loadSyncConflicts = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingSyncConflicts(true);
    setErrorMessage("");
    try {
      let items;
      try { items = await adapter.listDirectory("data/sync-conflicts"); }
      catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") { setSyncConflictFiles([]); return; }
        throw error;
      }
      const candidates = items.filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedSyncConflict[] = [];
      for (let index = 0; index < candidates.length; index += 6) {
        records.push(...(await Promise.all(candidates.slice(index, index + 6).map(async (item) => {
          try { const file = await adapter.readText(item.path); return { record: parseSyncConflictRecord(file.text), path: file.path, blobSha: file.blobSha }; }
          catch { return null; }
        }))).filter((item): item is SyncedSyncConflict => item !== null));
      }
      setSyncConflictFiles(records);
    } catch (error) { setErrorMessage(friendlyError(error)); }
    finally { setLoadingSyncConflicts(false); }
  }, [adapterRef, setErrorMessage]);

  const loadLearningAreas = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingLearningAreas(true);
    setErrorMessage("");
    async function loadDirectory<T>(directory: string, parse: (text: string) => T) {
      let items;
      try { items = await adapter!.listDirectory(directory); }
      catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return [];
        throw error;
      }
      const candidates = items.filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => right.name.localeCompare(left.name));
      const records: Array<{ record: T; path: string; blobSha: string }> = [];
      for (let index = 0; index < candidates.length; index += 6) {
        records.push(...(await Promise.all(candidates.slice(index, index + 6).map(async (item) => {
          try { const file = await adapter!.readText(item.path); return { record: parse(file.text), path: file.path, blobSha: file.blobSha }; }
          catch { return null; }
        }))).filter((item): item is { record: T; path: string; blobSha: string } => item !== null));
      }
      return records;
    }
    try {
      const [areas, goals, activities, resources] = await Promise.all([
        loadDirectory("data/learning-areas", parseLearningAreaRecord),
        loadDirectory("data/learning-goals", parseLearningGoalRecord),
        loadDirectory("data/learning-activities", parseLearningActivityRecord),
        loadDirectory("data/learning-resources", parseLearningResourceRecord),
      ]);
      setLearningAreaFiles(areas);
      setLearningGoalFiles(goals);
      setLearningActivityFiles(activities);
      setLearningResourceFiles(resources);
    } catch (error) { setErrorMessage(friendlyError(error)); }
    finally { setLoadingLearningAreas(false); }
  }, [adapterRef, setErrorMessage]);

  const loadHabitDomain = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter || adapter !== adapterRef.current) return false;
    setLoadingHabits(true);
    setHabitLoadError("");
    setErrorMessage("");
    async function loadDirectory<T>(directory: string, parse: (text: string) => T) {
      let items;
      try { items = await adapter!.listDirectory(directory); }
      catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") return [];
        throw error;
      }
      const candidates = items.filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => right.name.localeCompare(left.name));
      const records: Array<{ record: T; path: string; blobSha: string }> = [];
      for (let index = 0; index < candidates.length; index += 6) {
        records.push(...(await Promise.all(candidates.slice(index, index + 6).map(async (item) => {
          const file = await adapter!.readText(item.path);
          try { return { record: parse(file.text), path: file.path, blobSha: file.blobSha }; }
          catch { return null; }
        }))).filter((item): item is { record: T; path: string; blobSha: string } => item !== null));
      }
      return records;
    }
    try {
      const [habits, rules, checkIns] = await Promise.all([
        loadDirectory("data/habits", parseHabitRecord),
        loadDirectory("data/habit-rules", parseHabitRuleRecord),
        loadDirectory("data/habit-check-ins", parseHabitCheckInRecord),
      ]);
      if (adapterRef.current !== adapter) return false;
      setHabitFiles(habits);
      setHabitRuleFiles(rules);
      setHabitCheckInFiles(checkIns);
      return true;
    } catch (error) {
      if (adapterRef.current === adapter) { const message = friendlyError(error); setHabitLoadError(message); setErrorMessage(message); }
      return false;
    } finally { if (adapterRef.current === adapter) setLoadingHabits(false); }
  }, [adapterRef, setErrorMessage]);

  const loadHealthView = useCallback((adapter: GitHubContentsAdapter | null, month?: string, refresh = false, recentDate?: string): Promise<boolean> => {
    if (!adapter || adapter !== adapterRef.current) return Promise.resolve(false);
    if (healthPrefetchRef.current) {
      clearTimeout(healthPrefetchRef.current.timer);
      // Navigation adopts an in-flight neighbor read. Refresh/new connections
      // invalidate its catalog and must cancel it instead.
      if (refresh || healthReaderRef.current?.adapter !== adapter || healthReaderRef.current?.timezone !== timezone
        || (month && !healthReaderRef.current?.reader.isPrefetching(month))) {
        healthPrefetchRef.current.controller.abort(); healthPrefetchRef.current = null;
      }
    }
    if (healthReaderRef.current?.adapter !== adapter || healthReaderRef.current?.timezone !== timezone) {
      healthRequestRef.current?.controller.abort();
      healthReaderRef.current?.reader.dispose();
      healthRequestRef.current = null;
      healthRefreshQueuedRef.current = null;
      todayHealthRefreshQueuedRef.current = null;
      healthReaderRef.current = { adapter, reader: new HealthArchiveReader(adapter, timezone), timezone };
      healthMonthRef.current = "";
    }
    const pending = healthRequestRef.current;
    // Coalesce duplicate refresh notifications; never launch another full read in parallel.
    if (pending && pending.month === month && pending.recentDate === recentDate && pending.refresh === refresh) return pending.promise;
    pending?.controller.abort();
    const controller = new AbortController();
    const requestId = ++healthLoadRequestRef.current;
    const current = () => !controller.signal.aborted && healthLoadRequestRef.current === requestId && adapterRef.current === adapter;
    const reader = healthReaderRef.current.reader;
    const publish = (snapshot: HealthArchiveSnapshot) => {
      if (!current()) return;
      healthMonthRef.current = snapshot.month;
      setHealthArchive(snapshot);
      setHealthStagingFiles(snapshot.staging); setSleepSessionFiles(snapshot.sleepSessions); setWorkoutFiles(snapshot.workouts);
      setHealthUnverifiedWorkoutCount(snapshot.unverifiedWorkoutCount);
      setHealthLoaded(true);
    };
    setLoadingHealth(!recentDate); setLoadingTodayHealth(Boolean(recentDate));
    if (recentDate) setTodayHealthError("");
    else setHealthLoadError("");
    setErrorMessage("");
    const promise = (async () => {
      try {
        if (recentDate) {
          const snapshot = await reader.loadRecent(recentDate, { refresh, signal: controller.signal });
          if (current()) { setTodayHealth(snapshot); setTodayHealthDate(recentDate); }
          return current();
        }
        const snapshot = await reader.load(month, { refresh, signal: controller.signal, onCatalog: publish, onProgress: publish });
        publish(snapshot);
        if (current() && snapshot.month && healthVisibleRef.current) {
          healthPrefetchRef.current?.controller.abort();
          const prefetchController = new AbortController();
          const timer = setTimeout(() => {
            if (healthVisibleRef.current && document.visibilityState !== "hidden") {
              void reader.prefetchNeighbors(snapshot.month, prefetchController.signal).catch(() => { /* Optional prefetch never blocks the visible month. */ });
            }
          }, 1000);
          healthPrefetchRef.current = { controller: prefetchController, timer };
        }
        return current();
      } catch (error) {
        if (!current()) return false;
        const message = error instanceof Error && error.message === "HEALTH_RECORD_INVALID"
          ? "部分健康记录格式无效，读取未完成，请检查后重试。"
          : `健康记录读取未完成：${friendlyError(error)}`;
        if (recentDate) setTodayHealthError(message);
        else setHealthLoadError(message);
        setErrorMessage(message);
        return false;
      } finally {
        if (current()) { setLoadingHealth(false); setLoadingTodayHealth(false); healthRequestRef.current = null; }
      }
    })();
    healthRequestRef.current = { controller, promise, month, recentDate, refresh };
    return promise;
  }, [adapterRef, setErrorMessage, timezone]);

  const loadHealthDomain = useCallback((adapter = adapterRef.current): Promise<boolean> => {
    if (!adapter || adapter !== adapterRef.current) return Promise.resolve(false);
    const pending = healthReaderRef.current?.adapter === adapter && healthReaderRef.current?.timezone === timezone ? healthRequestRef.current : null;
    if (!pending) return loadHealthView(adapter, healthMonthRef.current || undefined, true);
    // A successful COROS write during a read still needs one subsequent catalog check.
    if (!healthRefreshQueuedRef.current) {
      const queued = pending.promise.then(() => adapter === adapterRef.current
        ? loadHealthView(adapter, healthMonthRef.current || undefined, true) : false);
      healthRefreshQueuedRef.current = queued;
      void queued.finally(() => { if (healthRefreshQueuedRef.current === queued) healthRefreshQueuedRef.current = null; });
    }
    return healthRefreshQueuedRef.current;
  }, [adapterRef, loadHealthView, timezone]);
  const loadTodayHealth = useCallback((adapter = adapterRef.current, refresh = false): Promise<boolean> => {
    if (!adapter || adapter !== adapterRef.current) return Promise.resolve(false);
    const date = localDateInTimezone(timezone), pending = healthRequestRef.current;
    if (!refresh || !pending || (pending.refresh && pending.recentDate === date)) return loadHealthView(adapter, undefined, refresh, date);
    // A sync finishing during a metadata read requires a fresh catalog after it,
    // rather than joining the older inventory or interrupting a new navigation.
    if (!todayHealthRefreshQueuedRef.current) {
      const queued = pending.promise.then(() => !pending.controller.signal.aborted && adapter === adapterRef.current
        ? loadHealthView(adapter, undefined, true, localDateInTimezone(timezone)) : false);
      todayHealthRefreshQueuedRef.current = queued;
      void queued.finally(() => { if (todayHealthRefreshQueuedRef.current === queued) todayHealthRefreshQueuedRef.current = null; });
    }
    return todayHealthRefreshQueuedRef.current;
  }, [adapterRef, loadHealthView, timezone]);
  const clearHealthCache = useCallback(async () => {
    if (healthPrefetchRef.current) { clearTimeout(healthPrefetchRef.current.timer); healthPrefetchRef.current.controller.abort(); healthPrefetchRef.current = null; }
    await healthReaderRef.current?.reader.clearLocalCache();
  }, []);
  const loadHealthMonth = useCallback((month: string) => loadHealthView(adapterRef.current, month), [adapterRef, loadHealthView]);
  const loadTrailHistory = useCallback(async (owner: string, signal: AbortSignal) => {
    const active = healthReaderRef.current;
    if (!active || adapterRef.current !== active.adapter) throw new Error("HEALTH_CATALOG_NOT_READY");
    return active.reader.loadTrailHistory(owner, signal);
  }, [adapterRef]);

  const loadProjectFileReferences = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter) return;
    setLoadingProjectFileReferences(true);
    setErrorMessage("");
    try {
      let items;
      try {
        items = await adapter.listDirectory("data/project-file-references");
      } catch (error) {
        if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") {
          setProjectFileReferenceFiles([]);
          return;
        }
        throw error;
      }
      const candidates = items.filter((item) => item.type === "file" && item.name.endsWith(".json")).sort((left, right) => right.name.localeCompare(left.name));
      const records: SyncedProjectFileReference[] = [];
      const batchSize = 6;
      for (let index = 0; index < candidates.length; index += batchSize) {
        records.push(...(await Promise.all(candidates.slice(index, index + batchSize).map(async (item) => {
          try {
            const file = await adapter.readText(item.path);
            return { record: parseProjectFileReferenceRecord(file.text), path: file.path, blobSha: file.blobSha };
          } catch {
            return null;
          }
        }))).filter((item): item is SyncedProjectFileReference => item !== null));
      }
      setProjectFileReferenceFiles(records);
    } catch (error) {
      setErrorMessage(friendlyError(error));
    } finally {
      setLoadingProjectFileReferences(false);
    }
  }, [adapterRef, setErrorMessage]);

  const loadDashboardLayout = useCallback(async (
    adapter = adapterRef.current,
    ownerId?: string,
  ) => {
    if (!adapter || !ownerId) return;
    setLoadingDashboard(true);
    setErrorMessage("");
    try {
      const file = await adapter.readText(DASHBOARD_LAYOUT_PATH);
      const layout = parseDashboardLayout(file.text);
      if (layout.owner_id !== ownerId) throw new Error("DASHBOARD_OWNER_MISMATCH");
      setDashboardLayout(layout);
      setDashboardBlobSha(file.blobSha);
      setDashboardClean();
    } catch (error) {
      if (error instanceof GitHubDataError && error.code === "GITHUB_NOT_FOUND") {
        setDashboardLayout(createDefaultDashboardLayout(ownerId));
        setDashboardBlobSha(null);
        setDashboardClean();
        return;
      }
      setErrorMessage(error instanceof Error && error.message === "DASHBOARD_OWNER_MISMATCH"
        ? "Dashboard 布局的 owner 与当前 workspace 不一致，已停止读取。"
        : friendlyError(error));
    } finally {
      setLoadingDashboard(false);
    }
  }, [adapterRef, setDashboardClean, setErrorMessage]);

  function clearCollections() {
    healthLoadRequestRef.current += 1;
    if (healthPrefetchRef.current) { clearTimeout(healthPrefetchRef.current.timer); healthPrefetchRef.current.controller.abort(); healthPrefetchRef.current = null; }
    healthRequestRef.current?.controller.abort();
    healthRequestRef.current = null;
    healthReaderRef.current?.reader.dispose();
    healthReaderRef.current = null;
    healthRefreshQueuedRef.current = null;
    todayHealthRefreshQueuedRef.current = null;
    healthMonthRef.current = "";
    setHealthArchive(null);
    setTodayHealth(null); setTodayHealthDate(""); setTodayHealthError(""); setLoadingTodayHealth(false);
    setLoadingHealth(false);
    setHealthLoaded(false);
    setHealthLoadError("");
    setHealthUnverifiedWorkoutCount(0);
    setCaptureFiles([]);
    setTaskFiles([]);
    setTimeEntryFiles([]);
    setProjectFiles([]);
    setProjectPhaseFiles([]);
    setMilestoneFiles([]);
    setProjectNoteFiles([]);
    setProjectFileReferenceFiles([]);
    setActivityEventFiles([]);
    setCalendarEventFiles([]);
    setReportDraftFiles([]);
    setJournalEntryFiles([]);
    setJournalEntryCatalog([]);
    setJournalCatalogReady(false);
    setJournalLoadedMonths([]);
    setJournalLoadError("");
    journalRequestRef.current?.controller.abort();
    journalRequestRef.current = null;
    journalReaderRef.current = null;
    setLoadingJournalEntries(false);
    setJournalSegmentFiles([]);
    setJournalRevisionFiles([]);
    setJournalImportCheckpointFiles([]);
    setObsidianDocumentFiles([]);
    setSyncConflictFiles([]);
    setLearningAreaFiles([]);
    setLearningGoalFiles([]);
    setLearningActivityFiles([]);
    setLearningResourceFiles([]);
    setHabitLoadError(""); setLoadingHabits(false);
    setHabitFiles([]);
    setHabitRuleFiles([]);
    setHabitCheckInFiles([]);
    setHealthStagingFiles([]);
    setHealthMetricFiles([]);
    setSleepSessionFiles([]);
    setWorkoutFiles([]);
    setDashboardLayout(null);
    setDashboardBlobSha(null);
  }

  return {
    captureFiles,
    setCaptureFiles,
    taskFiles,
    setTaskFiles,
    timeEntryFiles,
    setTimeEntryFiles,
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
    journalSegmentFiles,
    journalRevisionFiles,
    setJournalRevisionFiles,
    journalImportCheckpointFiles,
    obsidianDocumentFiles,
    syncConflictFiles,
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
    setHealthStagingFiles,
    healthMetricFiles,
    setHealthMetricFiles,
    sleepSessionFiles,
    setSleepSessionFiles,
    workoutFiles,
    setWorkoutFiles,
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
    loadingJournalSegments,
    loadingJournalRevisions,
    loadingJournalImportCheckpoints,
    loadingObsidianDocuments,
    loadingSyncConflicts,
    loadingLearningAreas,
    loadingHabits,
    habitLoadError,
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
    loadJournalSegments,
    loadJournalRevisions,
    loadJournalImportCheckpoints,
    loadObsidianDocuments,
    loadSyncConflicts,
    loadLearningAreas,
    loadHabitDomain,
    loadHealthDomain,
    loadHealthMonth,
    loadTrailHistory,
    loadTodayHealth,
    clearHealthCache,
    loadDashboardLayout,
    clearCollections,
  };
}

function waitForJournalRead(signal: AbortSignal, delay = 180) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, delay);
    signal.addEventListener("abort", abort, { once: true });
  });
}
