import { mapCorosDailyHealth, mapCorosRestingHeartRate } from "./coros-health-mapping";
import { corosResultText } from "./coros-sync-mapping";
import type { CorosReadResult, CorosReadTool } from "./coros-read-client";
import { historicalWindow, shiftDate, todayInTimezone, type DomainProgress, type SyncProgress, type SyncWindowFilter } from "./coros-sync-state";

export const COROS_BULK_HEALTH_SOURCES = ["dailyHealth", "restingHeartRate"] as const;
export type BulkHealthSource = typeof COROS_BULK_HEALTH_SOURCES[number];
export type BulkHealthSourceProgress = DomainProgress & { observedDates?: string[]; unconfirmedZeroDates?: string[];
  blockedCode?: "COROS_READ_RESULT_TOO_LARGE" | "COROS_SYNC_HEALTH_RANGE_UNCONFIRMED" };
export type BulkHealthProgress = Record<BulkHealthSource, BulkHealthSourceProgress>;
export type BulkHealthWindow = { domain: "health"; source: BulkHealthSource; recent: boolean; from: string; through: string };

export function initializeBulkHealthProgress(progress: SyncProgress): BulkHealthProgress {
  if (!progress.health) throw new Error("COROS_SYNC_STATE_INVALID");
  const domain = (): DomainProgress => ({ backfillNext: progress.startDate, backfillThrough: null, recentThrough: null,
    lastRecentAt: null, latestRecordDate: null, created: 0 });
  return progress.health.bulk ??= { dailyHealth: domain(), restingHeartRate: domain() };
}

/** Daily metrics have their own storage cursors, independent of the rating window. */
export function nextBulkHealthWindow(progress: SyncProgress, now: Date, filter: SyncWindowFilter = {}): BulkHealthWindow | null {
  if (!progress.request) return null;
  const bulk = initializeBulkHealthProgress(progress), through = progress.request.through;
  const available = COROS_BULK_HEALTH_SOURCES.filter(source => (!filter.source || source === filter.source) && !bulk[source].blockedCode && (!bulk[source].retryAfter || bulk[source].retryAfter! <= now.toISOString()))
    .sort((a, b) => Number(a === progress.health?.lastBulkAttemptSource) - Number(b === progress.health?.lastBulkAttemptSource));
  for (const source of available) {
    const d = bulk[source];
    if (filter.recent !== false && d.recentRequestSequence !== progress.request.sequence) return { domain: "health", source, recent: true,
      from: d.recentNext ?? [progress.startDate, shiftDate(through, -6)].sort()[1], through };
  }
  if (filter.recent === true) return null;
  const source = available.filter(source => historicalWindow(progress, bulk[source], now, 28))
    .sort((a, b) => bulk[a].backfillNext.localeCompare(bulk[b].backfillNext))[0];
  if (!source) return null;
  return { domain: "health", source, recent: false, ...historicalWindow(progress, bulk[source], now, 28)! };
}

export async function collectBulkHealthHistory(read: (name: CorosReadTool, args: Record<string, unknown>) => Promise<CorosReadResult>,
  window: BulkHealthWindow, progress: SyncProgress, assertActive: () => Promise<void>, now: Date) {
  const today = todayInTimezone(now, progress.timezone);
  if (window.from < progress.startDate || window.through < window.from || window.through > today) throw new Error("COROS_SYNC_INVALID_DATE");
  // Dated tools need only this slice. The transport retains days for older inventories.
  const days = Math.round((Date.parse(today) - Date.parse(window.from)) / 86400_000) + 1;
  const startDate = window.from.replaceAll("-", ""), endDate = window.through.replaceAll("-", "");
  const daily = (metrics: "steps" | "heartRate") => read("queryDailyHealthData", { startDate, endDate, metrics, days });
  const response = window.source === "dailyHealth" ? await daily("steps") : await read("queryRestingHeartRate", { days }).catch(error => {
    if (!(error instanceof Error) || error.message !== "COROS_READ_TOOL_UNAVAILABLE") throw error;
    return daily("heartRate");
  });
  await assertActive();
  const text = corosResultText(response);
  const dated = text.startsWith("Daily Health Data — " + startDate + " to " + endDate + "\n");
  const relative = /^(Daily Health Data|Resting Heart Rate) — Last (\d+) days(?: \||\n)/u.exec(text);
  if (!dated && (!relative || Number(relative[2]) !== days)) throw new Error("COROS_SYNC_HEALTH_RANGE_UNCONFIRMED");
  const observedAt = new Date().toISOString();
  const options = { startDate: window.from, endDate: dated ? window.through : today, timezone: progress.timezone, observedAt };
  const missing: string[] = [];
  const mapped = window.source === "dailyHealth" ? mapCorosDailyHealth(response, options) : mapCorosRestingHeartRate(response, options, missing);
  const items = mapped.filter(item => item.candidate.local_date <= window.through);
  const observedDates = [...new Set(items.map(item => item.candidate.local_date))].sort();
  const unconfirmedZeroDates = window.source === "dailyHealth" ? [...text.matchAll(/^--- (\d{8}) ---\nSteps: 0 \| Calories: 0(?:\.0+)? kcal \| Exercise: (?:0(?:\.0+)? min|0h 0+min)(?:\n|$)/gmu)]
    .map(match => match[1].replace(/^(\d{4})(\d{2})(\d{2})$/u, "$1-$2-$3"))
    .filter(date => date >= window.from && date <= window.through) : [];
  // Empty/sparse windows are checked intervals, never evidence of the account's
  // earliest possible date. The planner continues to the explicit scope end.
  const noDataDates = missing.filter(date => date <= window.through);
  return { items, through: window.through, observedAt, bulkSource: window.source, observedDates, unconfirmedZeroDates, noDataDates,
    limitations: ["日健康与静息心率按各自游标检查全部指定历史范围，90日仅用于评分参照；缺测不补值", "日健康三项均为零时无法证明设备有采样，保持缺测；已检查区间与有证据日期分别记录", "已检查区间不等于已证明账号最早日期；接口错误、响应过大或范围不符时保留游标"] };
}
