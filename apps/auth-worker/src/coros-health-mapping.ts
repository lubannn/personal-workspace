import type { HealthMetricCandidate } from "../../../src/lib/github-data/health-staging-records";
import { corosResultText, type CorosSyncDateRange } from "./coros-sync-mapping";
import type { CorosReadResult } from "./coros-read-client";
import { dateOnly, todayInTimezone } from "./coros-sync-state";

export type CorosHealthMetricItem = { sourceId: string; candidate: HealthMetricCandidate; dayComplete?: boolean; measurementTimeKind: "observed_at" };
type Context = CorosSyncDateRange & { observedAt: string };
function fail(): never { throw new Error("COROS_SYNC_HEALTH_FORMAT_UNSUPPORTED"); }
function context(options: Context) {
  if (options.timezone !== "Asia/Shanghai" || !dateOnly(options.startDate) || !dateOnly(options.endDate)
    || options.endDate < options.startDate || !Number.isFinite(Date.parse(options.observedAt))) fail();
}
function date(value: string, options: Context) {
  const local = /^\d{8}$/.test(value) ? `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6)}` : value;
  if (!dateOnly(local) || local < options.startDate || local > options.endDate) fail();
  return local;
}
const numeric = (value: string) => { const n = Number(value.replaceAll(",", "")); if (!Number.isFinite(n) || n < 0) fail(); return n; };
function item(local_date: string, metric_type: string, value: number, unit: string, options: Context, instant = false): CorosHealthMetricItem {
  return { sourceId: `health:${local_date}:${metric_type}:${instant ? "instant" : "daily"}`, measurementTimeKind: "observed_at",
    candidate: { metric_type, value, unit, local_date, timezone: options.timezone, measured_at: options.observedAt, aggregation_period: instant ? "instant" : "daily" } };
}

/** Common daily envelope. Header-wide current HR and baseline never belong to individual dates. */
function dailySections(result: CorosReadResult, options: Context) {
  context(options); const text = corosResultText(result);
  const sections = text.split(/\n\n--- (\d{8}) ---\n/u); if (sections.length < 3 || sections.length % 2 === 0) fail();
  const dated = "Daily Health Data — " + options.startDate.replaceAll("-", "") + " to " + options.endDate.replaceAll("-", "");
  if (sections[0] !== dated && !/^Daily Health Data — Last \d+ days(?: \| Resting HR(?: \(current\))?: .+ \| HRV Baseline: .+\nNote: sleep entries are dated by their wake-up day\.)?$/u.test(sections[0])) fail();
  const rows = new Map<string, string>();
  for (let i = 1; i < sections.length; i += 2) {
    const local = date(sections[i], options); if (rows.has(local)) fail();
    rows.set(local, sections[i + 1]);
  }
  return rows;
}

export function mapCorosDailyHealth(result: CorosReadResult, options: Context): CorosHealthMetricItem[] {
  const items: CorosHealthMetricItem[] = [];
  for (const [local, body] of dailySections(result, options)) {
    const line = body.split("\n")[0];
    const fields = /^Steps: ([\d,]+) \| Calories: ([\d,.]+) kcal \| Exercise: ((?:[\d.]+ min)|(?:\d+h \d+min))$/u.exec(line); if (!fields) fail();
    const hours = /^(\d+)h (\d+)min$/u.exec(fields[3]);
    if (hours && Number(hours[2]) >= 60) fail();
    const exercise = hours ? numeric(hours[1]) * 60 + numeric(hours[2]) : numeric(fields[3].slice(0, -4));
    if (exercise > 1440) fail();
    // Relative daily responses can contain unverified zero-only rows. Three zero
    // aggregates provide no evidence of device sampling; preserve them as holes.
    // Individual reported zeros remain usable when another aggregate is positive.
    if (numeric(fields[1]) === 0 && numeric(fields[2]) === 0 && exercise === 0) continue;
    items.push(item(local, "steps", numeric(fields[1]), "steps", options), item(local, "exercise_minutes", exercise, "min", options),
      // COROS Daily Features / Updating Your Calorie Goal: daily calories are
      // active calories from movement and exercise, excluding resting metabolism.
      // https://support.coros.com/hc/en-us/articles/8155758635028-Updating-Your-Calorie-Goal
      item(local, "active_calories", numeric(fields[2]), "kcal", options));
  }
  return items;
}

export function mapCorosRestingHeartRate(result: CorosReadResult, options: Context, missing?: string[]): CorosHealthMetricItem[] {
  context(options); const text = corosResultText(result);
  if (text.startsWith("Daily Health Data — ")) {
    return [...dailySections(result, options)].flatMap(([local, body]) => {
      const rows = body.split("\n").filter(line => line.startsWith("Test RHR:"));
      if (rows.length !== 1) fail();
      if (rows[0] === "Test RHR: No data") { missing?.push(local); return []; }
      const match = /^Test RHR: (\d+(?:\.\d+)?) bpm$/u.exec(rows[0]); if (!match) fail();
      return [item(local, "resting_heart_rate", numeric(match[1]), "bpm", options)];
    });
  }
  if (!/^Resting Heart Rate — Last \d+ days\n=+\n/u.test(text)) fail();
  const body = text.replace(/^Resting Heart Rate — Last \d+ days\n=+\n+/u, ""); const seen = new Set<string>();
  return body.split("\n").flatMap(line => {
    const match = /^(\d{4}-\d{2}-\d{2}): (([\d.]+) bpm|No data)$/u.exec(line); if (!match) fail();
    const local = date(match[1], options); if (seen.has(local)) fail(); seen.add(local);
    if (match[2] === "No data") { missing?.push(local); return []; }
    return [item(local, "resting_heart_rate", numeric(match[3]), "bpm", options)];
  });
}

/** Preserve official assessment; never derive averages or ranges from the time series. */
export function mapCorosSleepHrv(result: CorosReadResult, options: Context): CorosHealthMetricItem[] {
  return parseCorosSleepHrvAssessment(result, options).items;
}

/** Explicit missing-day assessments prove a checked date without creating a metric. */
export function parseCorosSleepHrvAssessment(result: CorosReadResult, options: Context): { items: CorosHealthMetricItem[]; noDataDates: string[] } {
  context(options); const text = corosResultText(result);
  if (!/^Sleep HRV — .+\n=+\n/u.test(text)) fail();
  const assessment = /HRV Assessment — Last \d+ days\n=+\n+([\s\S]*?)\n\n(?:Sleep HRV Time Series — Last \d+ days\n|No sleep HRV time series data found in the last \d+ days\.$)/u.exec(text)?.[1];
  if (!assessment) fail(); const sections = assessment.trim().split(/\n+(?=\d{4}-\d{2}-\d{2}:\n)/u); const seen = new Set<string>(); const items: CorosHealthMetricItem[] = []; const noDataDates: string[] = [];
  for (const section of sections) {
    const missing = /^(\d{4}-\d{2}-\d{2}):\n  No data$/u.exec(section);
    if (missing) {
      const local = date(missing[1], options); if (seen.has(local)) fail(); seen.add(local);
      noDataDates.push(local); continue;
    }
    // Early official assessments may contain only an average. Optional range,
    // baseline and evaluation belong to that day; time-series points never fill them.
    const match = /^(\d{4}-\d{2}-\d{2}):\n  HRV Avg: ([\d.]+) ms(?: — [^\n]+)?(?:\n  Normal Range: ([\d.]+) - ([\d.]+) ms)?(?:\n  Baseline: ([\d.]+) ms)?$/u.exec(section); if (!match) fail();
    const local = date(match[1], options); if (seen.has(local) || (match[3] !== undefined && numeric(match[3]) > numeric(match[4]))) fail(); seen.add(local);
    items.push(item(local, "sleep_hrv_avg", numeric(match[2]), "ms", options));
    if (match[3] !== undefined) items.push(item(local, "sleep_hrv_normal_range_low", numeric(match[3]), "ms", options));
    if (match[5] !== undefined) items.push(item(local, "sleep_hrv_baseline", numeric(match[5]), "ms", options));
  }
  // Verified missing-day layout omits the time-series heading entirely.
  // This alternative is evidence of dated No data only, never numeric values.
  if (!text.includes("Sleep HRV Time Series — Last ") && items.length) fail();
  return { items, noDataDates };
}

/** Only dated EvoLab rows can be assigned to earlier days. */
export function mapCorosRecovery(result: CorosReadResult, options: Context): CorosHealthMetricItem[] {
  context(options); const text = corosResultText(result);
  if (text.startsWith("Recovery — ")) {
    const [header, ...lines] = text.split("\n");
    if (header !== "Recovery — " + options.startDate + " to " + options.endDate || !lines.length) fail();
    const seen = new Set<string>();
    return lines.flatMap(line => {
      const row = /^(\d{4}-\d{2}-\d{2}): (?:(\d+(?:\.\d+)?) %|No data)$/u.exec(line); if (!row) fail();
      const local = date(row[1], options); if (seen.has(local)) fail(); seen.add(local);
      if (row[2] === undefined) return [];
      const value = numeric(row[2]); if (value > 100) fail();
      return [item(local, "recovery_percentage", value, "%", options)];
    });
  }
  const match = /^Recovery Status\n=+\n+Recovery: ([\d.]+)%\nLevel: [^\n]+\nEstimated Full Recovery: [^\n]+$/u.exec(text); if (!match || numeric(match[1]) > 100) fail();
  const local = todayInTimezone(new Date(options.observedAt), options.timezone);
  return [item(local, "recovery_percentage", numeric(match[1]), "%", options, true)];
}
