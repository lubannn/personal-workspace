import type { WorkoutData, WorkoutRecord } from "../../../../src/lib/github-data/workouts";
import { healthTimezoneFormatter } from "../../../../src/lib/github-data/health-timezone";
import { buildHealthStatusDays } from "./health-status";
import type { SyncedHealthMetric } from "./page-model";

export const TRAIL_SPORTS = { trail: "越野跑", hike: "徒步" } as const;
export type TrailSport = keyof typeof TRAIL_SPORTS;
export type TrailDay = {
  date: string; sport: TrailSport; count: number;
  km: number | null; gain: number | null; seconds: number; usesElapsed: boolean;
  pace: number | null; heartRate: number | null;
  summaryDistance?: boolean; summaryGain?: boolean;
};
export type TrailHistory = { days: TrailDay[]; excluded: number };

export const TRAIL_SUMMARY_PATH = "data/coros-sync-index/trail-summaries.json";
type ActivitySummary = { distance_m?: number; elevation_gain_m?: number };

/** Private, optional per-activity facts. Invalidate them as soon as the corresponding
 * workout changes. They never create a workout or change its canonical data. */
export function parseTrailSummaries(text: string, owner: string, versions: ReadonlyMap<string, string>) {
  const value = JSON.parse(text);
  if (value?.schema_version !== 1 || value.owner_id !== owner || value.source !== "coros_activity_summary"
    || !Array.isArray(value.records)) throw new Error("INVALID_TRAIL_SUMMARY");
  const results = new Map<string, ActivitySummary>();
  for (const row of value.records) {
    if (typeof row?.workout_id !== "string" || !/^[a-f0-9]{40}$/u.test(row.workout_blob_sha)
      || (row.distance_m === undefined && row.elevation_gain_m === undefined)
      || (row.distance_m !== undefined && (!Number.isFinite(row.distance_m) || row.distance_m <= 0))
      || (row.elevation_gain_m !== undefined && (!Number.isFinite(row.elevation_gain_m) || row.elevation_gain_m < 0))
      || results.has(row.workout_id)) throw new Error("INVALID_TRAIL_SUMMARY");
    if (versions.get(row.workout_id) === row.workout_blob_sha) results.set(row.workout_id, row);
  }
  return results;
}

export function trailSport(data: WorkoutData): TrailSport | null {
  const code = data.metrics_json.coros_sport_type;
  if (code === 102) return "trail";
  if (code === 104 || (code === undefined && data.activity_type === "hike")) return "hike";
  return null;
}

export function workoutDate(startAt: string, timezone: string) {
  const parts = healthTimezoneFormatter(timezone, true).formatToParts(new Date(startAt));
  const get = (part: string) => parts.find(entry => entry.type === part)!.value;
  return [get("year"), get("month"), get("day")].join("-");
}

// Only a repeated record ID is a duplicate. Multiple sessions, including short segments,
// are combined by local start date so a daily elevation measurement is used at most once.
export function buildTrailHistory(workouts: WorkoutRecord[], metrics: SyncedHealthMetric[], verified: ReadonlySet<string>,
  ownerId: string, timezone: string, today: string, summaries: ReadonlyMap<string, ActivitySummary> = new Map()): TrailHistory {
  const days: TrailDay[] = [];
  let excluded = 0;
  const activityDays = new Map<string, WorkoutRecord[]>();
  for (const record of new Map(workouts.map(item => [item.id, item])).values()) {
    if (record.deleted_at !== null || record.owner_id !== ownerId) continue;
    const date = workoutDate(record.data.start_at, timezone);
    if (date <= today) activityDays.set(date, [...(activityDays.get(date) ?? []), record]);
  }
  const daily = buildHealthStatusDays([], metrics.filter(({ record }) => record.owner_id === ownerId
    && record.data.timezone === timezone && record.data.metric_type === "elevation_gain"), today);
  const gains = new Map(daily.filter(day => !day.partialSignals?.includes("elevationGainMeters"))
    .map(day => [day.date, day.elevationGainMeters]));
  for (const [date, all] of activityDays) {
    for (const sport of Object.keys(TRAIL_SPORTS) as TrailSport[]) {
      const candidates = all.filter(row => trailSport(row.data) === sport);
      const matched = candidates.filter(row => verified.has(row.id));
      const rows = matched.map(row => row.data);
      excluded += candidates.length - rows.length;
      if (!rows.length) continue;
      const distances = matched.map(row => summaries.get(row.id)?.distance_m ?? row.data.distance);
      const km = distances.every(distance => distance !== null && distance > 0)
        ? distances.reduce<number>((sum, distance) => sum + distance!, 0) / 1000 : null;
      const usesElapsed = rows.some(row => !row.metrics_json.moving_seconds || row.metrics_json.moving_seconds > row.duration_seconds + 1);
      const times = rows.map(row => usesElapsed ? row.duration_seconds : row.metrics_json.moving_seconds!);
      const seconds = times.reduce((sum, duration) => sum + duration, 0);
      const heartRate = rows.every(row => (row.metrics_json.average_heart_rate_bpm ?? 0) > 0)
        ? Math.round(rows.reduce((sum, row, i) => sum + row.metrics_json.average_heart_rate_bpm! * times[i], 0) / seconds) : null;
      // Never apportion a daily total across sports. Individual summaries must cover every segment.
      const measured = matched.map(row => summaries.get(row.id)?.elevation_gain_m);
      const summaryGain = measured.every(value => value !== undefined);
      const gain = summaryGain ? measured.reduce((sum, value) => sum + value, 0)
        : all.length === rows.length ? gains.get(date) ?? null : null;
      const summaryDistance = matched.some(row => summaries.get(row.id)?.distance_m !== undefined);
      days.push({ date, sport, count: rows.length, km, gain, seconds, usesElapsed, heartRate, summaryDistance, summaryGain,
        pace: km ? Math.round(seconds / km) : null });
    }
  }
  return { days: days.sort((a, b) => a.date.localeCompare(b.date)), excluded };
}

export const DISTANCE_TOLERANCE = 0.2;
export const GAIN_TOLERANCE = 0.25;
export function similarDays(before: TrailDay, after: TrailDay) {
  return before.sport === after.sport && before.usesElapsed === after.usesElapsed
    && before.km !== null && after.km !== null && Math.min(before.km, after.km) >= 1
    && before.gain !== null && after.gain !== null
    && Math.abs(after.km - before.km) <= before.km * DISTANCE_TOLERANCE
    && Math.abs(after.gain - before.gain) <= before.gain * GAIN_TOLERANCE;
}

// Select the most recent comparable pair, independently of pace and heart rate.
export function comparablePairs(days: TrailDay[]) {
  const pairs: [TrailDay, TrailDay][] = [];
  for (let i = days.length - 1; i > 0; i--) {
    for (let j = i - 1; j >= 0; j--) {
      if (similarDays(days[j], days[i])) {
        pairs.push([days[j], days[i]]);
        break;
      }
    }
  }
  return pairs;
}

export function trailTotals(days: TrailDay[]) {
  const sum = (key: "gain" | "km") => {
    const measured = days.filter(day => day[key] !== null);
    return { value: measured.length ? measured.reduce((total, day) => total + day[key]!, 0) : null, count: measured.length };
  };
  return { count: days.reduce((s, d) => s + d.count, 0), km: sum("km"), gain: sum("gain"),
    longest: days.reduce<TrailDay | null>((best, day) => (day.km ?? 0) > (best?.km ?? 0) ? day : best, null),
    highest: days.reduce<TrailDay | null>((best, day) => day.gain !== null && day.gain > (best?.gain ?? -1) ? day : best, null) };
}

export function trailClock(seconds: number) {
  const rounded = Math.round(seconds);
  const hours = Math.floor(rounded / 3600);
  const mins = Math.floor(rounded / 60) % 60;
  return (hours ? hours + ":" + String(mins).padStart(2, "0") : String(mins)) + ":" + String(rounded % 60).padStart(2, "0");
}

export function trailPace(seconds: number) {
  const rounded = Math.round(seconds);
  return Math.floor(rounded / 60) + ":" + String(rounded % 60).padStart(2, "0");
}
