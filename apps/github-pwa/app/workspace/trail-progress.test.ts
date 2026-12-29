import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createAutomaticHealthMetricData } from "../../../../src/lib/github-data/health-metrics";
import { createWorkspaceRecord } from "../../../../src/lib/github-data/protocol";
import { createAutomaticWorkoutData, type WorkoutRecord } from "../../../../src/lib/github-data/workouts";
import { buildTrailHistory, comparablePairs, parseTrailSummaries, similarDays, trailClock, trailPace, trailTotals, type TrailDay } from "./trail-progress";
import { TrailDashboard } from "./trail-progress-panel";

const owner = "test_owner";
const timezone = "Asia/Shanghai";
const date = "2025-09-01";
const timestamp = "2025-08-31T22:00:00Z";
const source = { kind: "coros_mcp" as const, source_id: "test", source_sha256: "d".repeat(64), mapping_version: 1 as const, retrieved_at: timestamp };

function workout(id: string, code?: number, km = 5, moving: number | null = 1800, hr: number | null = 121): WorkoutRecord {
  return createWorkspaceRecord({ entityType: "workout", id, timestamp, ownerId: owner,
    data: createAutomaticWorkoutData({ activity_type: code === 102 ? "run" : "hike", start_at: timestamp,
      end_at: "2025-08-31T23:00:00Z", timezone, duration_seconds: 3600,
      distance: km * 1000, distance_unit: "m", training_load: null,
      metrics_json: { elapsed_seconds: 3600, moving_seconds: moving, calories: null,
        average_heart_rate_bpm: hr, maximum_heart_rate_bpm: null, average_cadence_rpm: null,
        average_power_watts: null, trackpoints: 0, coros_sport_type: code } }, source) });
}

function gain(value: number, dayComplete = true) {
  return { path: "gain", blobSha: "test", record: createWorkspaceRecord({ entityType: "health_metric", id: "gain", timestamp, ownerId: owner,
    data: createAutomaticHealthMetricData({ metric_type: "elevation_gain", value, unit: "m", aggregation_period: "daily",
      measured_at: timestamp, timezone, local_date: date }, source, dayComplete) }) };
}

const day: TrailDay = { date, sport: "trail", count: 1, km: 10, gain: 400, seconds: 6300, pace: 630, heartRate: 144, usesElapsed: false };

describe("COROS trail and hiking progress", () => {
  it("uses local start day, includes only the selected sport codes, and aggregates distinct sessions once", () => {
    const hike = workout("hike", 104), legacy = workout("file", undefined, 4, 3600, 139);
    const records = [hike, hike, legacy, { ...workout("removed", 104), deleted_at: timestamp },
      { ...workout("someone", 104), owner_id: "other" }];
    const result = buildTrailHistory(records, [gain(500)], new Set(records.map(r => r.id)), owner, timezone, date);
    expect(result.days).toHaveLength(1);
    expect(result.days[0]).toMatchObject({ date, count: 2, sport: "hike", seconds: 5400, pace: 600, km: 9, gain: 500, heartRate: 133 });
    expect(trailTotals(result.days)).toMatchObject({ count: 2, gain: { value: 500, count: 1 } });
    expect(buildTrailHistory(records, [], new Set(["hike"]), owner, timezone, "2025-08-31").days).toEqual([]);
    const other = [100, 105, 900, 902].map(n => workout(String(n), n));
    expect(buildTrailHistory(other, [], new Set(other.map(r => r.id)), owner, timezone, date).days).toEqual([]);
  });

  it("keeps daily elevation out of mixed-sport days and uses only verified per-session summaries", () => {
    const rows = [workout("run", 102), workout("hike", 104), workout("ball", 1000)];
    const ids = new Set(["run", "hike"]);
    const daily = buildTrailHistory(rows, [gain(480)], ids, owner, timezone, date);
    expect(daily.days.map(row => [row.sport, row.gain])).toEqual([["trail", null], ["hike", null]]);
    const verified = buildTrailHistory(rows, [gain(480)], ids, owner, timezone, date,
      new Map([["hike", { distance_m: 6500, elevation_gain_m: 270 }]]));
    expect(verified.days[1]).toMatchObject({ km: 6.5, gain: 270, summaryGain: true, summaryDistance: true });
    expect(rows[1].data.distance).toBe(5000);
    expect(verified.days[0].gain).toBeNull();
    expect(buildTrailHistory(rows, [gain(480)], new Set(["hike"]), owner, timezone, date).excluded).toBe(1);
  });

  it("keeps missing, disputed and partial measurements distinct from a genuine zero", () => {
    const result = (metrics: ReturnType<typeof gain>[]) => buildTrailHistory([workout("a", 102, 0, null, null)], metrics,
      new Set(["a"]), owner, timezone, date).days[0];
    expect(result([])).toMatchObject({ gain: null, usesElapsed: true, seconds: 3600, km: null, pace: null, heartRate: null });
    expect(result([gain(0)]).gain).toBe(0);
    expect(result([gain(50), gain(30)]).gain).toBeNull();
    expect(result([gain(50, false)]).gain).toBeNull();
    expect(trailTotals([result([])]).km.value).toBeNull();
    expect(trailTotals([result([gain(0)])]).gain.value).toBe(0);
  });

  it("uses a summary only for the recorded owner and unchanged workout version", () => {
    const hash = "b".repeat(40);
    const input = { schema_version: 1, owner_id: owner, source: "coros_activity_summary",
      records: [{ workout_id: "a", workout_blob_sha: hash, distance_m: 18000 }] };
    const parse = (data = input, sha = hash, id = owner) => parseTrailSummaries(JSON.stringify(data), id, new Map([["a", sha]]));
    expect(parse().get("a")?.distance_m).toBe(18000);
    expect(parse(input, "c".repeat(40)).size).toBe(0);
    expect(() => parse(input, hash, "other")).toThrow();
    expect(() => parse({ ...input, records: [...input.records, ...input.records] })).toThrow();
    expect(() => parse({ ...input, records: [{ ...input.records[0], distance_m: -1 }] })).toThrow();
  });

  it("matches by distance, climbing and timing basis, without selecting for faster performances", () => {
    const second = { ...day, date: "2025-09-09", km: 12, gain: 500, pace: 740 };
    const third = { ...day, date: "2025-09-12", km: 22, gain: 500, pace: 500 };
    expect(comparablePairs([day, second, third])).toEqual([[day, second]]);
    expect(similarDays(day, { ...second, km: 12.01 })).toBe(false);
    expect(similarDays(day, { ...second, gain: 501 })).toBe(false);
    expect(similarDays(day, { ...second, gain: null })).toBe(false);
    expect(similarDays(day, { ...second, usesElapsed: true })).toBe(false);
    expect(similarDays(day, { ...second, sport: "hike" })).toBe(false);
    expect(trailClock(3605)).toBe("1:00:05");
    expect(trailPace(3605)).toBe("60:05");
  });

  it("shows pace with effort, sparse data and range-specific empty states without invented trends", () => {
    const render = (days: TrailDay[]) => renderToStaticMarkup(createElement(TrailDashboard, {
      history: { days, excluded: 0 }, sport: "trail", today: "2025-12-31", onOpenMonth: () => {},
    }));
    expect(render([])).toContain("暂无越野跑记录");
    expect(render([day])).toContain("再有一个运动日");
    const html = render([day, { ...day, date: "2025-10-01", pace: 535, heartRate: 150 }]);
    expect(html).toContain("每公里快 1 分 35 秒");
    expect(html).toContain("平均心率高 6 次/分");
    expect(html).not.toMatch(/NaN|Infinity/);
    const missing = render([{ ...day, pace: null }, { ...day, date: "2025-10-01", gain: null, pace: null }]);
    expect(missing).toContain("暂无配速数据");
    expect(missing).not.toContain("每公里快");
  });
});
