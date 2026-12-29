import { type GitHubContentsAdapter, type GitHubDirectoryItem, type GitHubStoredFile } from "../../../../src/lib/github-data/github-contents";
import { COROS_SYNC_INDEX_PATH, corosSyncIndexEntry, parseCorosSyncIndexRecord, type CorosSyncIndexEntry } from "../../../../src/lib/github-data/coros-sync-index";
import { parseSleepSessionRecord } from "../../../../src/lib/github-data/sleep-sessions";
import { isWorkoutLinkedToStaging, parseWorkoutRecord } from "../../../../src/lib/github-data/workouts";
import { parseHealthStagingRecord } from "../../../../src/lib/github-data/health-staging-records";
import { parseHealthMetricRecord } from "../../../../src/lib/github-data/health-metrics";
import { recordPath } from "../../../../src/lib/github-data/protocol";
import { EncryptedHealthBlobCache, type HealthBlobCache } from "../../../../src/lib/github-data/health-blob-cache";
import { healthLocalParts } from "./health-records";
import { healthBaselineRange } from "./health-status";
import { buildTrailHistory, parseTrailSummaries, TRAIL_SUMMARY_PATH, trailSport, workoutDate, type TrailHistory } from "./trail-progress";
import type { SyncedHealthMetric, SyncedHealthStagingRecord, SyncedSleepSession, SyncedWorkout } from "./page-model";

export type HealthArchiveSnapshot = {
  catalogVersion?: number;
  months: string[]; loadedMonths: string[]; month: string;
  sleepSessions: SyncedSleepSession[]; workouts: SyncedWorkout[]; staging: SyncedHealthStagingRecord[];
  latestSleep: string | null; latestWorkout: string | null; latestReady: boolean; unverifiedWorkoutCount: number;
  healthMetrics?: SyncedHealthMetric[];
};
type Canonical = SyncedSleepSession | SyncedWorkout;
type DateHint = { path: string; blob_sha: string; kind: "sleep" | "workout"; date: string; deleted: boolean };
function metricDate(path: string): string | null {
  const match = /^data\/health-metrics\/coros_metric_(\d{4})(\d{2})(\d{2})_[a-z0-9_-]+_(?:daily|instant)\.json$/u.exec(path);
  if (!match) return null;
  const value = `${match[1]}-${match[2]}-${match[3]}`;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value ? value : null;
}
type Reader = Pick<GitHubContentsAdapter, "listHealthArchive" | "readBlobTexts"> & Partial<Pick<GitHubContentsAdapter, "healthArchiveMetadataCacheKey">>;

/** Authenticate fresh metadata first; reuse encrypted local bodies by SHA and read months on demand. */
export class HealthArchiveReader {
  private catalog = new Map<string, GitHubDirectoryItem>();
  private dates = new Map<string, DateHint>();
  private entries = new Map<string, Canonical>();
  private sources = new Map<string, SyncedHealthStagingRecord>();
  private metrics = new Map<string, SyncedHealthMetric>();
  private metricDates = new Map<string, string>();
  private index?: { sha: string; entries: CorosSyncIndexEntry[] };
  private catalogReady = false;
  private catalogRequest?: Promise<void>;
  private completedMonths = new Set<string>();
  private month = "";
  private latestReady = false;
  private readonly lifetime = new AbortController();
  private catalogVersion = 0;
  private trailHistory?: { owner: string; today: string; data: TrailHistory };
  private readonly bodyCache?: HealthBlobCache;
  private readonly prefetched = new Map<string, { version: number; promise: Promise<void> }>();

  constructor(private readonly adapter: Reader, private readonly timezone = "Asia/Shanghai", cache?: HealthBlobCache) {
    const scope = adapter.healthArchiveMetadataCacheKey?.("records");
    this.bodyCache = cache ?? (scope ? new EncryptedHealthBlobCache(scope) : undefined);
  }

  async clearLocalCache() { this.trailHistory = undefined; await this.bodyCache?.clear(); }

  isPrefetching(month: string) { return this.prefetched.get(month)?.version === this.catalogVersion; }

  async prefetchNeighbors(month: string, signal?: AbortSignal) {
    const months = this.months();
    const index = months.indexOf(month);
    if (index < 0) return;
    const version = this.catalogVersion;
    for (const neighbor of [months[index - 1], months[index + 1]]) {
      signal?.throwIfAborted(); this.lifetime.signal.throwIfAborted();
      if (version !== this.catalogVersion) return;
      if (!neighbor || this.completedMonths.has(neighbor)) continue;
      const task = { version, promise: this.loadMonth(neighbor, signal) };
      this.prefetched.set(neighbor, task);
      try { await task.promise; }
      finally { if (this.prefetched.get(neighbor) === task) this.prefetched.delete(neighbor); }
      if (version !== this.catalogVersion) return;
    }
  }

  private async readFiles(files: readonly GitHubDirectoryItem[], signal = this.lifetime.signal): Promise<GitHubStoredFile[]> {
    if (!files.length) return [];
    const activeSignal = AbortSignal.any([signal, this.lifetime.signal]);
    activeSignal.throwIfAborted();
    const cached = await this.bodyCache?.read(files) ?? [];
    activeSignal.throwIfAborted();
    const requested = new Map(files.map(file => [file.path, file]));
    const byPath = new Map(cached.filter(file => {
      const item = requested.get(file.path);
      return item?.blobSha === file.blobSha && item.sizeBytes === file.sizeBytes;
    }).map(file => [file.path, file]));
    const missing = files.filter(file => !byPath.has(file.path));
    if (missing.length) {
      // Let the adapter schedule bounded parallel GraphQL batches across the
      // entire requested range, rather than awaiting one 40-file batch at a time.
      const maxBatchFiles = missing.reduce((sum, file) => sum + file.sizeBytes, 0) <= 1024 * 1024 ? 40 : 25;
      const fresh = await this.adapter.readBlobTexts(missing, () => !activeSignal.aborted, activeSignal, { maxBatchFiles });
      activeSignal.throwIfAborted();
      if (fresh.length !== missing.length) throw new Error("HEALTH_ARCHIVE_INCOMPLETE_BATCH");
      const remaining = new Map(missing.map(file => [file.path, file]));
      for (const file of fresh) {
        const expected = remaining.get(file.path);
        if (expected?.blobSha !== file.blobSha || expected.sizeBytes !== file.sizeBytes) throw new Error("HEALTH_ARCHIVE_INCOMPLETE_BATCH");
        remaining.delete(file.path); byPath.set(file.path, file);
      }
      if (remaining.size) throw new Error("HEALTH_ARCHIVE_INCOMPLETE_BATCH");
      // Persistence is optional and ordered by the cache; rendering must not
      // wait for encryption, disk writes and eviction. clear() still waits for it.
      void this.bodyCache?.remember(fresh).catch(() => undefined);
      activeSignal.throwIfAborted();
    }
    return files.map(file => byPath.get(file.path)!);
  }

  dispose() { this.lifetime.abort(); }

  snapshot(): HealthArchiveSnapshot {
    const entries = [...this.entries.values()].filter(item => this.catalog.get(item.path)?.blobSha === item.blobSha);
    const staging = [...this.sources.values()].filter(item => this.catalog.get(item.path)?.blobSha === item.blobSha);
    const sourceById = new Map(staging.map(item => [item.record.id, item.record]));
    const sleepSessions = entries.filter((item): item is SyncedSleepSession => item.record.entity_type === "sleep_session");
    const candidates = entries.filter((item): item is SyncedWorkout => item.record.entity_type === "workout");
    const workouts = candidates.filter(item => item.record.data.workout_version === 2 || Boolean(sourceById.get(item.record.data.staging_record_id) && isWorkoutLinkedToStaging(item.record, sourceById.get(item.record.data.staging_record_id)!)));
    // A body may arrive before its evidence during prefetch or a cancelled read.
    // Only report a failed check once evidence was loaded, or is absent remotely.
    const unverifiedWorkoutCount = candidates.filter(item => {
      const data = item.record.data;
      if (item.record.deleted_at !== null || workouts.includes(item) || data.workout_version !== 1) return false;
      return sourceById.has(data.staging_record_id) || !this.catalog.has(recordPath("health_staging_record", data.staging_record_id));
    }).length;
    const latest = (items: Canonical[]) => items.filter(item => item.record.deleted_at === null)
      .map(item => this.date(this.dates.get(item.path)!)).sort().at(-1) ?? null;
    return {
      catalogVersion: this.catalogVersion, months: this.months(), loadedMonths: [...this.completedMonths], month: this.month,
      sleepSessions, workouts, staging, latestSleep: latest(sleepSessions), latestWorkout: latest(workouts), latestReady: this.latestReady,
      healthMetrics: [...this.metrics.values()].filter(item => this.catalog.get(item.path)?.blobSha === item.blobSha && item.record.deleted_at === null
        && !(item.record.data.health_metric_version === 2 && item.record.data.revision_of)),
      unverifiedWorkoutCount,
    };
  }

  async load(requestedMonth?: string, options: { refresh?: boolean; signal?: AbortSignal; onCatalog?: (snapshot: HealthArchiveSnapshot) => void; onProgress?: (snapshot: HealthArchiveSnapshot) => void } = {}) {
    const { signal } = options;
    signal?.throwIfAborted();
    if (requestedMonth && !/^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth)) throw new Error("INVALID_HEALTH_MONTH");
    if (!this.catalogReady || options.refresh || this.catalogRequest) {
      // Share the inventory request when navigation supersedes the initial load.
      if (!this.catalogRequest) this.catalogRequest = this.refreshCatalog().finally(() => { this.catalogRequest = undefined; });
      await this.catalogRequest;
    }
    signal?.throwIfAborted();
    const months = this.months();
    this.month = requestedMonth && months.includes(requestedMonth) ? requestedMonth : months.at(-1) ?? "";
    options.onCatalog?.(this.snapshot());
    const month = this.month;
    const prefetched = this.prefetched.get(month);
    if (prefetched?.version === this.catalogVersion) {
      try { await this.awaitPrefetch(prefetched.promise, signal); }
      catch (error) {
        signal?.throwIfAborted(); this.lifetime.signal.throwIfAborted();
        if (!(error instanceof Error && error.name === "AbortError")) throw error;
      }
    }
    signal?.throwIfAborted();
    await this.loadMonth(month, signal);
    options.onProgress?.(this.snapshot());
    // The newest workout may be in another month. Verify it rather than treating an index hint as a record.
    if (!this.latestReady) {
      for (const kind of ["sleep", "workout"] as const) {
        const ordered = [...this.dates.values()].filter(entry => entry.kind === kind && !entry.deleted)
          .sort((a, b) => this.date(b).localeCompare(this.date(a)));
        for (const entry of ordered) {
          await this.loadEntries([entry], signal);
          const snapshot = this.snapshot();
          const valid = kind === "sleep" ? snapshot.sleepSessions : snapshot.workouts;
          if (valid.some(item => item.path === entry.path)) break;
        }
      }
      this.latestReady = true;
    }
    signal?.throwIfAborted();
    return this.snapshot();
  }

  /** Read only the recent canonical records; keep the health tab's selected month unchanged. */
  async loadRecent(today: string, options: { refresh?: boolean; signal?: AbortSignal } = {}) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || !Number.isFinite(Date.parse(`${today}T00:00:00Z`))
      || new Date(`${today}T00:00:00Z`).toISOString().slice(0, 10) !== today) throw new Error("INVALID_HEALTH_DATE");
    options.signal?.throwIfAborted();
    if (!this.catalogReady || options.refresh || this.catalogRequest) {
      if (!this.catalogRequest) this.catalogRequest = this.refreshCatalog().finally(() => { this.catalogRequest = undefined; });
      await this.catalogRequest;
    }
    options.signal?.throwIfAborted();
    const version = this.catalogVersion;
    const from = new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86400_000).toISOString().slice(0, 10);
    await this.loadEntries([...this.dates.values()].filter(entry => !entry.deleted && entry.date >= from && entry.date <= today), options.signal);
    options.signal?.throwIfAborted(); this.lifetime.signal.throwIfAborted();
    if (version !== this.catalogVersion) throw new DOMException("Health catalog changed.", "AbortError");
    return this.snapshot();
  }

  /** Share authenticated inventory and encrypted blobs, but don't publish partial
   * months or unrelated history into the calendar, ratings or overview. */
  async loadTrailHistory(owner: string, signal: AbortSignal): Promise<TrailHistory> {
    if (this.catalogRequest) await this.catalogRequest;
    if (!this.catalogReady || !owner) throw new Error("HEALTH_CATALOG_NOT_READY");
    const version = this.catalogVersion;
    const assertCurrent = () => {
      signal.throwIfAborted(); this.lifetime.signal.throwIfAborted();
      if (version !== this.catalogVersion) throw new DOMException("Health catalog changed.", "AbortError");
    };
    assertCurrent();
    const today = workoutDate(new Date().toISOString(), this.timezone);
    const saved = this.trailHistory;
    if (saved?.owner === owner && saved.today === today) return saved.data;

    const workouts: SyncedWorkout["record"][] = [];
    const missing: GitHubDirectoryItem[] = [];
    for (const hint of this.dates.values()) {
      if (hint.kind !== "workout" || hint.deleted) continue;
      const existing = this.entries.get(hint.path);
      if (existing?.record.entity_type === "workout" && existing.blobSha === hint.blob_sha) workouts.push((existing as SyncedWorkout).record);
      else missing.push(this.catalog.get(hint.path)!);
    }
    for (const file of await this.readFiles(missing, signal)) {
      const record = parseWorkoutRecord(file.text);
      if (recordPath("workout", record.id) !== file.path) throw new Error("HEALTH_RECORD_INVALID");
      workouts.push(record);
    }
    assertCurrent();
    const dates = new Set<string>();
    const sources = new Map<string, SyncedHealthStagingRecord["record"]>();
    const needed = new Map<string, GitHubDirectoryItem>();
    for (const record of workouts) {
      if (record.owner_id !== owner || record.deleted_at || !trailSport(record.data)) continue;
      dates.add(workoutDate(record.data.start_at, this.timezone));
      if (record.data.workout_version !== 1) continue;
      const path = recordPath("health_staging_record", record.data.staging_record_id);
      const item = this.catalog.get(path);
      if (!item) continue;
      const current = this.sources.get(path);
      if (current?.blobSha === item.blobSha) sources.set(current.record.id, current.record);
      else needed.set(path, item);
    }
    const metrics: SyncedHealthMetric[] = [];
    const summaryFile = this.catalog.get(TRAIL_SUMMARY_PATH);
    if (summaryFile) needed.set(summaryFile.path, summaryFile);
    let summaries: ReturnType<typeof parseTrailSummaries> | undefined;
    for (const [path, date] of this.metricDates) {
      if (!dates.has(date)) continue;
      const current = this.metrics.get(path);
      if (current?.record.data.metric_type === "elevation_gain") metrics.push(current);
      else if (!current && path.endsWith("_elevation_gain_daily.json")) needed.set(path, this.catalog.get(path)!);
    }
    for (const file of await this.readFiles([...needed.values()], signal)) {
      if (file.path === TRAIL_SUMMARY_PATH) {
        const versions = new Map(workouts.map(row => [row.id, this.catalog.get(recordPath("workout", row.id))!.blobSha]));
        summaries = parseTrailSummaries(file.text, owner, versions);
      } else if (file.path.startsWith("data/health-staging-records/")) {
        const record = parseHealthStagingRecord(file.text);
        if (recordPath(record.entity_type, record.id) !== file.path) throw new Error("HEALTH_RECORD_INVALID");
        sources.set(record.id, record);
      } else {
        const record = parseHealthMetricRecord(file.text);
        if (recordPath(record.entity_type, record.id) !== file.path || record.data.local_date !== metricDate(file.path))
          throw new Error("HEALTH_RECORD_INVALID");
        metrics.push({ record, path: file.path, blobSha: file.blobSha });
      }
    }
    assertCurrent();
    const verified = new Set(workouts.filter(record => {
      if (record.data.workout_version === 2) return true;
      const source = sources.get(record.data.staging_record_id);
      return source && isWorkoutLinkedToStaging(record, source);
    }).map(record => record.id));
    const data = buildTrailHistory(workouts, metrics, verified, owner, this.timezone, today, summaries);
    this.trailHistory = { owner, today, data };
    return data;
  }

  private date(entry: DateHint) { return entry.date; }

  private hint(entry: CorosSyncIndexEntry, timezone = this.timezone): DateHint {
    return { path: entry.path, blob_sha: entry.blob_sha, kind: entry.kind, deleted: entry.deleted_at !== null,
      date: entry.kind === "sleep" ? entry.source ? entry.latest_date : healthLocalParts(entry.end_at, timezone).date
        : healthLocalParts(entry.start_at, this.timezone).date };
  }

  private cachedHints(): DateHint[] {
    const key = this.adapter.healthArchiveMetadataCacheKey?.(this.timezone);
    if (!key) return [];
    try {
      const value = JSON.parse(localStorage.getItem(key) ?? "null");
      if (value?.version !== 1 || !Array.isArray(value.records) || value.count !== value.records.length) return [];
      const paths = new Set<string>();
      for (const entry of value.records) {
        if (!entry || Object.keys(entry).sort().join(",") !== "blob_sha,date,deleted,kind,path"
          || !["sleep", "workout"].includes(entry.kind) || typeof entry.path !== "string"
          || !new RegExp(`^data/${entry.kind === "sleep" ? "sleep-sessions" : "workouts"}/[a-zA-Z0-9_-]+\\.json$`).test(entry.path)
          || paths.has(entry.path) || !/^[a-f0-9]{40}$/.test(entry.blob_sha)
          || typeof entry.deleted !== "boolean" || typeof entry.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)
          || !Number.isFinite(Date.parse(`${entry.date}T00:00:00Z`)) || new Date(`${entry.date}T00:00:00Z`).toISOString().slice(0, 10) !== entry.date) return [];
        paths.add(entry.path);
      }
      return value.records;
    } catch { return []; }
  }

  private months() {
    const dates = [...this.dates.values()].filter(entry => !entry.deleted).map(entry => this.date(entry).slice(0, 7));
    dates.push(...[...this.metricDates.values()].map(date => date.slice(0, 7)));
    dates.sort();
    if (!dates.length) return [];
    const result: string[] = [];
    const cursor = new Date(`${dates[0]}-01T00:00:00Z`);
    while (cursor.toISOString().slice(0, 7) <= dates.at(-1)!) {
      result.push(cursor.toISOString().slice(0, 7)); cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    return result;
  }

  private async refreshCatalog() {
    const files = await this.adapter.listHealthArchive();
    this.lifetime.signal.throwIfAborted();
    const catalog = new Map(files.filter(file => file.type === "file" && file.name.endsWith(".json")).map(file => [file.path, file]));
    // New metric filenames carry date-only hints, so cold month views never need all historical bodies.
    // Legacy names have no trustworthy date hint; parse those once, then reuse authenticated SHAs.
    const metricDates = new Map(files.flatMap(file => { const date = metricDate(file.path); return date ? [[file.path, date] as const] : []; }));
    const metricFiles = files.filter(file => file.type === "file" && /^data\/health-metrics\/[^/]+\.json$/.test(file.path)
      && !file.name.startsWith("coros_metric_revision_") && !metricDates.has(file.path)
      && this.metrics.get(file.path)?.blobSha !== file.blobSha);
    if (metricFiles.length) {
      const batch = metricFiles;
      const read = await this.readFiles(batch);
      for (const file of read) {
        try {
          const record = parseHealthMetricRecord(file.text);
          if (recordPath(record.entity_type, record.id) !== file.path) throw new Error();
          this.metrics.set(file.path, { record, path: file.path, blobSha: file.blobSha });
        } catch { throw new Error("HEALTH_RECORD_INVALID"); }
      }
    }
    const canonical = files.filter(file => file.type === "file" && /^data\/(sleep-sessions|workouts)\/[^/]+\.json$/.test(file.path));
    // Persist date/SHA metadata only, like journal filenames. Fresh authenticated
    // directory SHAs must match before reuse; no scores, durations, bodies or tokens are stored.
    const dates = new Map([...this.cachedHints(), ...this.dates.values()]
      .filter(entry => catalog.get(entry.path)?.blobSha === entry.blob_sha).map(entry => [entry.path, entry]));
    const indexedFile = catalog.get(COROS_SYNC_INDEX_PATH);
    let index = this.index;
    if (!dates.size && canonical.length && indexedFile) {
      if (index?.sha !== indexedFile.blobSha) {
        const [file] = await this.adapter.readBlobTexts([indexedFile], () => !this.lifetime.signal.aborted, this.lifetime.signal);
        if (!file || file.blobSha !== indexedFile.blobSha) throw new Error("HEALTH_ARCHIVE_INCOMPLETE_BATCH");
        try { index = { sha: file.blobSha, entries: parseCorosSyncIndexRecord(file.text).data.records }; }
        catch { index = undefined; }
      }
      for (const entry of index?.entries ?? []) {
        // Legacy manual sleep index entries omit timezone. Read these few bodies
        // once to get the correct local wake month, even across time zones.
        if (entry.kind === "sleep" && !entry.source) continue;
        if (catalog.get(entry.path)?.blobSha === entry.blob_sha) dates.set(entry.path, this.hint(entry));
      }
    }
    // A new/manual/changed record can precede index maintenance. Read only those SHA mismatches.
    const unknown = canonical.filter(file => !dates.has(file.path));
    if (unknown.length) {
      const batch = unknown;
      const read = await this.readFiles(batch);
      for (const file of read) {
        if (!batch.some(item => item.path === file.path && item.blobSha === file.blobSha)) throw new Error("HEALTH_ARCHIVE_INCOMPLETE_BATCH");
        const entry = this.parseCanonical(file);
        this.entries.set(file.path, entry);
        dates.set(file.path, this.hint(corosSyncIndexEntry(entry.record, file.blobSha), entry.record.data.timezone));
      }
      if (read.length !== batch.length) throw new Error("HEALTH_ARCHIVE_INCOMPLETE_BATCH");
    }
    const changedMonths = new Set<string>();
    for (const [path, entry] of this.dates) if (catalog.get(path)?.blobSha !== entry.blob_sha) changedMonths.add(this.date(entry).slice(0, 7));
    for (const [path, entry] of dates) if (this.dates.get(path)?.blob_sha !== entry.blob_sha) changedMonths.add(this.date(entry).slice(0, 7));
    const sourceChanged = [...this.entries.values()].some(item => {
      const data = item.record.data;
      if (!("staging_record_id" in data) || typeof data.staging_record_id !== "string") return false;
      const path = recordPath("health_staging_record", data.staging_record_id);
      return catalog.get(path)?.blobSha !== this.catalog.get(path)?.blobSha;
    });
    const metricsChanged = [...catalog.values()].some(file => metricDates.has(file.path) && this.catalog.get(file.path)?.blobSha !== file.blobSha)
      || [...this.metricDates.keys()].some(path => !catalog.has(path));
    if (sourceChanged || metricsChanged) this.completedMonths.clear();
    else for (const month of changedMonths) this.completedMonths.delete(month);
    this.latestReady = this.catalogReady && !sourceChanged && changedMonths.size === 0;
    // A sleep-only refresh should not decrypt and parse every workout again.
    if (this.trailHistory) {
      const affectsTrail = (path: string) => path.startsWith("data/workouts/") || path.startsWith("data/health-staging-records/")
        || path === TRAIL_SUMMARY_PATH || (path.startsWith("data/health-metrics/") &&
          (path.endsWith("_elevation_gain_daily.json") || !metricDate(path)));
      for (const path of new Set([...this.catalog.keys(), ...catalog.keys()])) {
        if (this.catalog.get(path)?.blobSha !== catalog.get(path)?.blobSha && affectsTrail(path)) {
          this.trailHistory = undefined;
          break;
        }
      }
    }
    this.catalog = catalog; this.dates = dates; this.index = index; this.catalogReady = true; this.catalogVersion += 1;
    const cacheKey = this.adapter.healthArchiveMetadataCacheKey?.(this.timezone);
    if (cacheKey) try { localStorage.setItem(cacheKey, JSON.stringify({ version: 1, count: dates.size, records: [...dates.values()] })); } catch { /* Metadata caching is optional. */ }
    for (const [path, entry] of this.entries) if (catalog.get(path)?.blobSha !== entry.blobSha) this.entries.delete(path);
    for (const [path, entry] of this.sources) if (catalog.get(path)?.blobSha !== entry.blobSha) this.sources.delete(path);
    for (const [path, entry] of this.metrics) if (catalog.get(path)?.blobSha !== entry.blobSha) this.metrics.delete(path);
    for (const [path, entry] of this.metrics) {
      if (entry.record.deleted_at === null && !(entry.record.data.health_metric_version === 2 && entry.record.data.revision_of)) metricDates.set(path, entry.record.data.local_date);
      else metricDates.delete(path);
    }
    this.metricDates = metricDates;
    for (const [path, date] of metricDates) if (catalog.get(path)?.blobSha !== this.metrics.get(path)?.blobSha) this.completedMonths.delete(date.slice(0, 7));
  }

  private async awaitPrefetch(promise: Promise<void>, signal?: AbortSignal) {
    if (!signal) return promise;
    signal.throwIfAborted();
    let aborted!: () => void;
    try {
      await Promise.race([promise, new Promise<never>((_, reject) => {
        aborted = () => reject(signal.reason);
        signal.addEventListener("abort", aborted, { once: true });
      })]);
    } finally { signal.removeEventListener("abort", aborted); }
  }

  private async loadMonth(month: string, signal?: AbortSignal) {
    const version = this.catalogVersion;
    const today = healthLocalParts(new Date().toISOString(), "Asia/Shanghai").date;
    const baseline = healthBaselineRange(month, today);
    const metricMonths = this.months().filter(value => value >= baseline.start.slice(0, 7) && value <= baseline.end.slice(0, 7));
    const entries = [...this.dates.values()].filter(entry => !entry.deleted && this.date(entry).startsWith(`${month}-`));
    // Both visible records and their complete rating reference load together.
    // The adapter limits shared network concurrency across these two reads.
    const controller = new AbortController();
    const activeSignal = AbortSignal.any([controller.signal, this.lifetime.signal, ...(signal ? [signal] : [])]);
    try {
      await Promise.all([this.loadMetricMonths(new Set([...metricMonths, month]), activeSignal), this.loadEntries(entries, activeSignal)]);
    } catch (error) { controller.abort(); throw error; }
    activeSignal.throwIfAborted();
    if (version !== this.catalogVersion) throw new DOMException("Health catalog changed.", "AbortError");
    if (month) this.completedMonths.add(month);
  }

  private async loadMetricMonths(months: Set<string>, signal?: AbortSignal) {
    const files = [...this.catalog.values()].filter(file => months.has(this.metricDates.get(file.path)?.slice(0, 7) ?? "")
      && this.metrics.get(file.path)?.blobSha !== file.blobSha);
    if (!files.length) return;
    for (const file of await this.readFiles(files, signal)) {
      if (this.catalog.get(file.path)?.blobSha !== file.blobSha) throw new DOMException("Health catalog changed.", "AbortError");
      try {
        const record = parseHealthMetricRecord(file.text);
        if (recordPath(record.entity_type, record.id) !== file.path || record.data.local_date !== this.metricDates.get(file.path)) throw new Error();
        this.metrics.set(file.path, { record, path: file.path, blobSha: file.blobSha });
        if (record.deleted_at !== null) this.metricDates.delete(file.path);
      } catch { throw new Error("HEALTH_RECORD_INVALID"); }
    }
  }

  private parseCanonical(file: { text: string; path: string; blobSha: string }): Canonical {
    try {
      const record = file.path.startsWith("data/sleep-sessions/") ? parseSleepSessionRecord(file.text) : parseWorkoutRecord(file.text);
      if (recordPath(record.entity_type, record.id) !== file.path) throw new Error();
      return { record, path: file.path, blobSha: file.blobSha } as Canonical;
    } catch { throw new Error("HEALTH_RECORD_INVALID"); }
  }

  private async loadEntries(entries: DateHint[], signal?: AbortSignal) {
    signal?.throwIfAborted();
    const missing = entries.filter(entry => this.entries.get(entry.path)?.blobSha !== entry.blob_sha).map(entry => this.catalog.get(entry.path)!);
    if (missing.length) {
      const batch = missing;
      const files = await this.readFiles(batch, signal);
      signal?.throwIfAborted();
      if (files.length !== batch.length) throw new Error("HEALTH_ARCHIVE_INCOMPLETE_BATCH");
      for (const file of files) {
        if (!batch.some(item => item.path === file.path && item.blobSha === file.blobSha)) throw new Error("HEALTH_ARCHIVE_INCOMPLETE_BATCH");
        if (this.catalog.get(file.path)?.blobSha !== file.blobSha) throw new DOMException("Health catalog changed.", "AbortError");
        this.entries.set(file.path, this.parseCanonical(file));
      }
    }
    const sources = entries.flatMap(entry => {
      const item = this.entries.get(entry.path)!;
      const data = item.record.data;
      if (!("staging_record_id" in data) || typeof data.staging_record_id !== "string") return [];
      const path = recordPath("health_staging_record", data.staging_record_id);
      const file = this.catalog.get(path);
      return file && this.sources.get(path)?.blobSha !== file.blobSha ? [file] : [];
    });
    const unique = [...new Map(sources.map(file => [file.path, file])).values()];
    if (unique.length) {
      const files = await this.readFiles(unique, signal);
      signal?.throwIfAborted();
      if (files.length !== unique.length) throw new Error("HEALTH_ARCHIVE_INCOMPLETE_BATCH");
      for (const file of files) {
        if (!unique.some(item => item.path === file.path && item.blobSha === file.blobSha)) throw new Error("HEALTH_ARCHIVE_INCOMPLETE_BATCH");
        try {
          const record = parseHealthStagingRecord(file.text);
          if (recordPath(record.entity_type, record.id) !== file.path) throw new Error();
          if (this.catalog.get(file.path)?.blobSha !== file.blobSha) throw new DOMException("Health catalog changed.", "AbortError");
          this.sources.set(file.path, { record, path: file.path, blobSha: file.blobSha });
        } catch { throw new Error("HEALTH_RECORD_INVALID"); }
      }
    }
  }
}
