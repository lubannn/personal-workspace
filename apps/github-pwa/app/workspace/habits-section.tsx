"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, MoreHorizontal, Plus } from "lucide-react";

import { activeHabits, archivedHabits, trashedHabits, type HabitAutomationMode, type HabitFields, type HabitStatus, type HabitTrackingType } from "../../../../src/lib/github-data/habits";
import { recentHabitCheckInDates, type HabitCheckInStatus } from "../../../../src/lib/github-data/habit-check-ins";
import { planSleepHabitDateCorrections } from "../../../../src/lib/github-data/sleep-habit-date-corrections";
import { activeHabitRule } from "../../../../src/lib/github-data/habit-rules";
import { evaluateSleepHabitRule, type SleepHabitRuleFields, type SleepHabitRuleType } from "../../../../src/lib/github-data/sleep-habit-rules";
import { supportsManualSleepStatus } from "./habit-manual-status";
import { SleepHabitStatusDialog } from "./sleep-habit-status-dialog";
import { HabitYearHeatmap } from "./habit-year-heatmap";
import { healthLocalParts } from "./health-records";
import { habitDayStatuses, habitMonthDays, habitWeekday, shiftHabitMonth } from "./habit-calendar";
import type { HabitOrderSnapshot } from "../../../../src/lib/github-data/habit-order-sync";
import type { Connection, SyncedHabit, SyncedHabitCheckIn, SyncedHabitRule, SyncedSleepSession } from "./page-model";

type Props = {
  connection: Connection | null;
  online: boolean | null;
  todayDate: string;
  habits: SyncedHabit[];
  checkIns: SyncedHabitCheckIn[];
  rules: SyncedHabitRule[];
  sleepSessions: SyncedSleepSession[];
  sleepLoading?: boolean;
  sleepError?: string;
  loading: boolean;
  saving: boolean;
  savingId: string | null;
  onCreate: (fields: HabitFields, sleepRule?: SleepHabitRuleFields) => Promise<boolean>;
  orderStatus?: HabitOrderSnapshot["status"];
  orderError?: string;
  onRetryOrder?: () => void;
  onDiscardOrder?: () => void;
  onMove: (item: SyncedHabit, direction: "up" | "down") => Promise<void>;
  onRename: (item: SyncedHabit, name: string) => Promise<boolean>;
  onStatusChange: (item: SyncedHabit, status: HabitStatus) => void;
  onDeletionChange: (item: SyncedHabit, operation: "trash" | "restore") => void;
  onCheckIn: (item: SyncedHabit, date: string, status: HabitCheckInStatus) => Promise<boolean>;
  onConfirmSleepSuggestion: (item: SyncedHabit, rule: SyncedHabitRule, session: SyncedSleepSession) => Promise<boolean>;
  onRepairSleepDates?: () => Promise<void>;
  onRefresh: () => void;
};

const STATUS_LABELS = { completed: "已完成", missed: "未完成", skipped: "已跳过", unknown: "未打卡", none: "未打卡" };

export function HabitsSection({ connection, online, todayDate, habits, checkIns, rules, sleepSessions, sleepLoading = false, sleepError, loading, saving, savingId, orderStatus = "idle", orderError, onRetryOrder, onDiscardOrder, onCreate, onMove, onRename, onStatusChange, onDeletionChange, onCheckIn, onConfirmSleepSuggestion, onRepairSleepDates, onRefresh }: Props) {
  const [view, setView] = useState<"active" | "archived" | "trash">("active");
  const [period, setPeriod] = useState<"month" | "year">("month");
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [sorting, setSorting] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [rename, setRename] = useState<{ id: string; value: string; error?: string } | null>(null);
  const [statusSelection, setStatusSelection] = useState<{ habitId: string; date: string } | null>(null);
  const [name, setName] = useState("");
  const [trackingType, setTrackingType] = useState<HabitTrackingType>("boolean");
  const [targetValue, setTargetValue] = useState("1");
  const [targetUnit, setTargetUnit] = useState("");
  const [automationMode, setAutomationMode] = useState<HabitAutomationMode>("manual");
  const [sleepRuleType, setSleepRuleType] = useState<SleepHabitRuleType>("sleep_start_before");
  const [thresholdTime, setThresholdTime] = useState("23:30");
  const records = useMemo(() => habits.map((item) => item.record), [habits]);
  const byId = useMemo(() => new Map(habits.map((item) => [item.record.id, item])), [habits]);
  const active = useMemo(() => activeHabits(records).map((record) => byId.get(record.id)!), [byId, records]);
  const archived = useMemo(() => archivedHabits(records).map((record) => byId.get(record.id)!), [byId, records]);
  const trash = useMemo(() => trashedHabits(records).map((record) => byId.get(record.id)!), [byId, records]);
  const visible = view === "active" ? active : view === "archived" ? archived : trash;
  const month = selectedMonth ?? todayDate.slice(0, 7);
  const year = month.slice(0, 4);
  const recentDates = recentHabitCheckInDates(todayDate);
  const relativeDates = new Map(recentDates.map((date, index) => [date, ["前天", "昨天", "今天"][index]!]));
  const days = [...(month === todayDate.slice(0, 7) ? recentDates.filter((date) => !date.startsWith(`${month}-`)) : []), ...habitMonthDays(month)];
  const monthly = useMemo(() => new Map(visible.map((item) => [item.record.id, habitDayStatuses(checkIns.map(entry => entry.record), item.record.id)])), [visible, checkIns]);
  const sleepStatusIds = useMemo(() => new Set(visible.filter(item => supportsManualSleepStatus(item.record, rules.map(rule => rule.record))).map(item => item.record.id)), [visible, rules]);
  const selectedHabit = statusSelection ? byId.get(statusSelection.habitId) : null;
  const dateCorrections = useMemo(() => planSleepHabitDateCorrections(checkIns.map(item => item.record), rules.map(item => item.record)), [checkIns, rules]);
  const assisted = active.some(item => item.record.data.status === "active" && item.record.data.automation_mode === "rule_assisted");
  const latestSleepDate = sleepSessions.filter(item => item.record.deleted_at === null && item.record.data.session_type === "main_sleep")
    .map(item => healthLocalParts(item.record.data.end_at, connection?.timezone ?? "Asia/Shanghai").date)
    .sort().at(-1);
  const orderPending = orderStatus === "pending" || orderStatus === "saving" || orderStatus === "error";
  const sortDisabled = !connection || saving || savingId !== null || loading || online === false;
  const busy = saving || savingId !== null || orderPending;
  const disabled = !connection || busy || loading || online === false;
  const sleepSuggestions = useMemo(() => {
    const candidates: Array<{ habit: SyncedHabit; rule: SyncedHabitRule; session: SyncedSleepSession; explanation: string; localDate: string; status: "completed" | "missed" }> = [];
    for (const habit of active) {
      if (habit.record.data.status !== "active" || habit.record.data.automation_mode !== "rule_assisted") continue;
      const habitRules = rules.filter((rule) => rule.record.data.habit_id === habit.record.id);
      for (const session of sleepSessions) {
        for (const rule of habitRules) {
          try {
            const evaluation = evaluateSleepHabitRule(rule.record, session.record);
            const hasCheckIn = checkIns.some((item) => item.record.deleted_at === null && item.record.data.habit_id === habit.record.id && (item.record.data.local_date === evaluation.local_date || item.record.data.evidence_id === session.record.id));
            const selectedRule = activeHabitRule(habitRules.map((item) => item.record), habit.record.id, evaluation.local_date);
            if (!hasCheckIn && selectedRule?.id === rule.record.id) candidates.push({ habit, rule, session, explanation: evaluation.explanation, localDate: evaluation.local_date, status: evaluation.status });
          } catch { /* Ineligible sessions and inactive rules do not create suggestions. */ }
        }
      }
    }
    const seenHabitDates = new Set<string>();
    return candidates
      .sort((left, right) => right.localDate.localeCompare(left.localDate)
        || right.session.record.updated_at.localeCompare(left.session.record.updated_at)
        || right.session.record.id.localeCompare(left.session.record.id))
      .filter((candidate) => {
        const key = `${candidate.habit.record.id}:${candidate.localDate}`;
        if (seenHabitDates.has(key)) return false;
        seenHabitDates.add(key);
        return true;
      })
      .slice(0, 8);
  }, [active, checkIns, rules, sleepSessions]);

  function selectDay(item: SyncedHabit, date: string, status: HabitCheckInStatus | "none") {
    if (disabled || item.record.data.status !== "active" || item.record.deleted_at !== null || !relativeDates.has(date)) return;
    if (sleepStatusIds.has(item.record.id)) setStatusSelection({ habitId: item.record.id, date });
    else void onCheckIn(item, date, status === "completed" ? "unknown" : "completed");
  }

  function changePeriod(next: "month" | "year") {
    setPeriod(next); setSorting(false); setMenuId(null); setRename(null);
  }

  function movePeriod(offset: number) {
    setSelectedMonth(shiftHabitMonth(month, offset * (period === "year" ? 12 : 1)));
    setMenuId(null); setRename(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = trackingType === "boolean" ? 1 : Number(targetValue);
    if (disabled || !todayDate || !name.trim() || !Number.isFinite(value) || value <= 0 || (trackingType !== "boolean" && !targetUnit.trim())) return;
    if (automationMode === "rule_assisted" && (!thresholdTime || trackingType !== "boolean")) return;
    const saved = await onCreate({
      name,
      description_markdown: "",
      schedule_json: { frequency: "daily", weekdays: [] },
      timezone: connection?.timezone ?? "Asia/Shanghai",
      tracking_type: trackingType,
      target_json: { value, unit: trackingType === "boolean" ? null : targetUnit },
      automation_mode: automationMode,
      start_date: todayDate,
      end_date: null,
    }, automationMode === "rule_assisted" ? { rule_type: sleepRuleType, threshold_local_time: thresholdTime } : undefined);
    if (saved) { setName(""); setTrackingType("boolean"); setTargetValue("1"); setTargetUnit(""); setCreating(false); setAutomationMode("manual"); }
  }

  function switchView(next: typeof view) {
    setView(next); setCreating(false); setSorting(false); setMenuId(null); setRename(null);
  }

  async function submitRename(event: FormEvent<HTMLFormElement>, item: SyncedHabit) {
    event.preventDefault();
    if (disabled || rename?.id !== item.record.id || !rename.value.trim()) return;
    const saved = await onRename(item, rename.value.trim());
    setRename((current) => current?.id === item.record.id ? saved ? null : { ...current, error: "保存失败，输入的名称已保留，请重试。" } : current);
    if (saved) setMenuId(null);
  }

  return <section className="habit-card" aria-labelledby="habits-title">
    <div className="card-heading">
      <div><h2 id="habits-title">习惯</h2><p className="habit-subtitle">{period === "year" ? "每格代表一天 · 查看全年的每日打卡情况" : "点击前天、昨天或今天的格子打卡"}</p></div>
      <div className="habit-header-actions">
        <button className="secondary-button" type="button" onClick={onRefresh} disabled={!connection || loading || busy}>{loading ? "刷新中…" : "刷新"}</button>
        {view === "active" ? <button className="primary-button" type="button" onClick={() => { setCreating(!creating); setMenuId(null); }} disabled={disabled}><Plus size={14} aria-hidden="true" />{creating ? "收起" : "新增习惯"}</button> : null}
      </div>
    </div>
    <div className="habit-toolbar" role="group" aria-label="习惯筛选与日期，窄屏可左右滑动" tabIndex={0}>
      <div className="habit-view-actions" aria-label="习惯视图">
        <button className={`view-button ${view === "active" ? "active" : ""}`} type="button" aria-pressed={view === "active"} onClick={() => switchView("active")} disabled={busy}>进行中 {active.length}</button>
        <button className={`view-button ${view === "archived" ? "active" : ""}`} type="button" aria-pressed={view === "archived"} onClick={() => switchView("archived")} disabled={busy}>已归档 {archived.length}</button>
        <button className={`view-button ${view === "trash" ? "active" : ""}`} type="button" aria-pressed={view === "trash"} onClick={() => switchView("trash")} disabled={busy}>回收站 {trash.length}</button>
      </div>
      <div className="habit-period-switch" role="group" aria-label="打卡时间视图">
        <button type="button" aria-pressed={period === "month"} onClick={() => changePeriod("month")}>按月</button>
        <button type="button" aria-pressed={period === "year"} onClick={() => changePeriod("year")}>按年</button>
      </div>
      {view === "active" && period === "month" ? <button className="text-button" type="button" aria-pressed={sorting} onClick={() => { setSorting(!sorting); setMenuId(null); }} disabled={sortDisabled || active.length < 2}>{sorting ? "完成排序" : "调整顺序"}</button> : null}
      <div className="habit-period-nav" aria-label={period === "year" ? "切换年份" : "切换月份"}>
        <button type="button" className="habit-icon-button" aria-label={period === "year" ? "上一年" : "上个月"} disabled={!month || (period === "year" ? Number(year) <= 1 : month <= "0001-01")} onClick={() => movePeriod(-1)}><ChevronLeft size={16} /></button>
        <strong aria-live="polite">{period === "year" ? `${year} 年` : month ? `${year} 年 ${Number(month.slice(5, 7))} 月` : "每日打卡"}</strong>
        <button type="button" className="habit-icon-button" aria-label={period === "year" ? "下一年" : "下个月"} disabled={!month || (period === "year" ? Number(year) >= 9999 : month >= "9999-12")} onClick={() => movePeriod(1)}><ChevronRight size={16} /></button>
        <button type="button" className="text-button" onClick={() => setSelectedMonth(null)} disabled={period === "year" ? year === todayDate.slice(0, 4) : month === todayDate.slice(0, 7)}>{period === "year" ? "回到今年" : "回到本月"}</button>
      </div>
    </div>
    {view === "active" && creating ? <form className="habit-create-form" onSubmit={submit}>
      <label>事项名称<input autoFocus value={name} maxLength={200} onChange={(event) => setName(event.target.value)} placeholder="例如：阅读、运动、早睡" disabled={disabled} /></label>
      <label>打卡方式<select value={trackingType} onChange={(event) => setTrackingType(event.target.value as HabitTrackingType)} disabled={disabled}><option value="boolean">完成 / 未完成</option><option value="count">次数</option><option value="duration">时长</option><option value="threshold">阈值</option></select></label>
      {trackingType !== "boolean" ? <><label>目标值<input type="number" min="0.01" step="0.01" value={targetValue} onChange={(event) => setTargetValue(event.target.value)} disabled={disabled} /></label><label>单位<input value={targetUnit} maxLength={64} onChange={(event) => setTargetUnit(event.target.value)} placeholder="分钟 / 页 / 次" disabled={disabled} /></label></> : null}
      <label>记录方式<select value={automationMode} onChange={(event) => setAutomationMode(event.target.value as HabitAutomationMode)} disabled={!connection || busy}><option value="manual">仅手工打卡</option><option value="rule_assisted">已确认睡眠辅助</option></select></label>
      {automationMode === "rule_assisted" ? <><label>睡眠规则<select value={sleepRuleType} onChange={(event) => { const next = event.target.value as SleepHabitRuleType; setSleepRuleType(next); setThresholdTime(next === "sleep_start_before" ? "23:30" : "07:00"); }} disabled={!connection || busy}><option value="sleep_start_before">早于此时间入睡</option><option value="wake_before">不晚于此时间起床</option></select></label><label>时间阈值<input type="time" value={thresholdTime} onChange={(event) => setThresholdTime(event.target.value)} disabled={!connection || busy} /></label></> : null}
      {automationMode === "rule_assisted" ? <p className="habit-form-note">{sleepRuleType === "sleep_start_before" ? `入睡须早于 ${thresholdTime}；次日 09:00 前入睡归前一晚，凌晨入睡仍判为晚于截止时间。` : "按起床当天的本地时间判断。"} 根据夜间睡眠记录生成判定，确认后才打卡。此方式仅支持完成 / 未完成。</p> : null}
      <button className="primary-button" type="submit" disabled={disabled || !todayDate || !name.trim() || (trackingType !== "boolean" && (!targetUnit.trim() || !Number.isFinite(Number(targetValue)) || Number(targetValue) <= 0)) || (automationMode === "rule_assisted" && (!thresholdTime || trackingType !== "boolean"))}>{saving ? "保存中…" : "添加"}</button>
    </form> : null}
    {!connection ? <p className="empty-note">连接后显示你的习惯。</p> : loading && habits.length === 0 ? <p className="empty-note">正在读取习惯…</p> : visible.length === 0 ? <p className="empty-note">{view === "active" ? "添加一个习惯，开始每日打卡。" : view === "archived" ? "还没有已归档的习惯。" : "回收站是空的。"}</p> : <>
      {period === "year" ? <HabitYearHeatmap year={year} todayDate={todayDate} habits={visible} statuses={monthly} editable={view === "active"} disabled={disabled} onCheckIn={onCheckIn} statusPickerIds={sleepStatusIds} onSelectStatus={(item, date) => setStatusSelection({ habitId: item.record.id, date })} /> : <div className="habit-table-scroll" role="region" aria-label="习惯与每日打卡，最近三天可修改，窄屏可左右滚动" tabIndex={0}>
        <table className="habit-table" style={{ minWidth: 220 + days.length * 27 }}>
          <thead><tr>
            <th scope="col" className="habit-name-cell">事项名称</th>
            {days.map((date) => <th key={date} scope="col" className="habit-date-cell" data-today={date === todayDate} data-editable={relativeDates.has(date)} data-previous-month={!date.startsWith(`${month}-`)}>
              <span className="habit-weekday" lang="en">{habitWeekday(date)}</span>
              <time dateTime={date} aria-label={date}>{date.startsWith(`${month}-`) ? Number(date.slice(-2)) : `${Number(date.slice(5, 7))}/${Number(date.slice(-2))}`}</time>
              {relativeDates.has(date) ? <small className="habit-date-label">{relativeDates.get(date)}</small> : null}
            </th>)}
            <th scope="col" className="habit-actions-cell"><span className="habit-sr-only">操作</span></th>
          </tr></thead>
          <tbody>{visible.map((item, index) => <tr key={item.record.id}>
            <th scope="row" className="habit-name-cell"><div className="habit-name-content">
              {sorting ? <div className="habit-sort-actions"><button type="button" className="habit-icon-button" aria-label={`上移${item.record.data.name}`} title="上移" disabled={sortDisabled || index === 0} onClick={() => void onMove(item, "up")}><ArrowUp size={14} aria-hidden="true" /></button><button type="button" className="habit-icon-button" aria-label={`下移${item.record.data.name}`} title="下移" disabled={sortDisabled || index === visible.length - 1} onClick={() => void onMove(item, "down")}><ArrowDown size={14} aria-hidden="true" /></button></div> : null}
              <strong title={item.record.data.name}>{item.record.data.name}</strong>{item.record.data.status === "paused" && view === "active" ? <small>暂停</small> : null}
            </div></th>
            {days.map((date) => {
              const status = monthly.get(item.record.id)?.get(date) ?? "none";
              const label = `${item.record.data.name} · ${date} · ${STATUS_LABELS[status]}`;
              const isToday = date === todayDate;
              const editable = relativeDates.has(date);
              const content = status === "completed" ? <Check size={12} aria-hidden="true" /> : status === "skipped" ? "−" : status === "missed" ? "×" : null;
              return <td key={date} className="habit-date-cell" data-today={isToday} data-editable={editable}>{editable && view === "active" ? <button type="button" className="habit-day" data-status={status} aria-label={`${label}，${sleepStatusIds.has(item.record.id) ? "修改打卡状态" : status === "completed" ? "撤销打卡" : "打卡"}`} aria-haspopup={sleepStatusIds.has(item.record.id) ? "dialog" : undefined} aria-pressed={status === "completed"} title={label} disabled={disabled || (item.record.data.end_date !== null && date > item.record.data.end_date) || item.record.data.status === "paused"} onClick={() => selectDay(item, date, status)}>{content}</button> : <span className="habit-day" data-status={status} data-future={date > todayDate} role="img" aria-label={label} title={label}>{content}</span>}</td>;
            })}
            <td className="habit-actions-cell"><button type="button" className="habit-icon-button" aria-label={`管理${item.record.data.name}`} aria-expanded={menuId === item.record.id} aria-controls={`habit-menu-${item.record.id}`} title="管理习惯" disabled={disabled} onClick={() => { setMenuId(menuId === item.record.id ? null : item.record.id); setRename(null); }}><MoreHorizontal size={16} aria-hidden="true" /></button></td>
          </tr>)}</tbody>
        </table>
      </div>
      }
      {visible.filter((item) => item.record.id === menuId).map((item) => <div key={item.record.id} id={`habit-menu-${item.record.id}`} className="habit-manage-bar" aria-label={`管理${item.record.data.name}`}>
        {rename?.id === item.record.id ? <form className="habit-rename-form" aria-label={`修改${item.record.data.name}的名称`} onSubmit={(event) => void submitRename(event, item)}>
          <label>事项名称<input autoFocus value={rename.value} maxLength={200} onFocus={(event) => event.currentTarget.select()} onChange={(event) => setRename({ id: item.record.id, value: event.target.value })} disabled={disabled} /></label>
          <div><button className="primary-button" type="submit" disabled={disabled || !rename.value.trim()}>{savingId === item.record.id ? "保存中…" : "保存名称"}</button><button className="text-button" type="button" disabled={busy} onClick={() => setRename(null)}>取消</button></div>
          {rename.error ? <p role="alert">{rename.error}</p> : null}
        </form> : <><span>{item.record.data.name}</span><div>
        {view !== "trash" ? <button className="text-button" type="button" disabled={disabled} onClick={() => { setRename({ id: item.record.id, value: item.record.data.name }); setCreating(false); setSorting(false); }}>修改名称</button> : null}
        {view === "active" ? <><button className="text-button" type="button" disabled={disabled} onClick={() => { onStatusChange(item, item.record.data.status === "paused" ? "active" : "paused"); setMenuId(null); }}>{item.record.data.status === "paused" ? "继续" : "暂停"}</button><button className="text-button" type="button" disabled={disabled} onClick={() => { onStatusChange(item, "archived"); setMenuId(null); }}>归档</button></> : view === "archived" ? <button className="text-button" type="button" disabled={disabled} onClick={() => { onStatusChange(item, "active"); setMenuId(null); }}>恢复进行</button> : null}
        <button className="text-button" type="button" disabled={disabled} onClick={() => { onDeletionChange(item, view === "trash" ? "restore" : "trash"); setMenuId(null); }}>{view === "trash" ? "恢复" : "移到回收站"}</button><button className="text-button" type="button" onClick={() => setMenuId(null)}>收起</button>
      </div></>}
      </div>)}
      {period === "year" ? <div className="habit-legend"><span><i data-status="completed" />已完成</span><span><i data-status="missed" />未完成</span><span><i data-status="skipped" />已跳过</span><span><i />未打卡</span><span className="habit-mobile-hint">左右滑动查看全年</span></div> : <div className="habit-legend"><span><i data-status="completed" />已完成</span><span><i />未打卡</span><span className="habit-mobile-hint">左右滑动查看日期</span><span className="habit-sort-note" role="status">{orderStatus === "error" ? "顺序尚未保存" : orderPending ? "顺序已调整，后台保存中…" : orderStatus === "saved" ? "顺序已保存" : savingId ? "正在保存…" : sorting ? "用上移、下移调整顺序，自动保存" : "最近三天的打卡可再次点击撤销"}</span></div>}
    </>}
    {orderStatus === "error" ? <div className="habit-manage-bar" role="alert"><span>{orderError}</span><div><button type="button" className="text-button" onClick={onRetryOrder} disabled={sortDisabled}>重试保存</button><button type="button" className="text-button" onClick={onDiscardOrder}>取消调整</button></div></div> : null}
    {connection && view !== "trash" && onRepairSleepDates && (dateCorrections.changes.length > 0 || dateCorrections.blocked.length > 0) ? <details className="habit-sleep-suggestions"><summary>旧版早睡日期归属修正 · {dateCorrections.changes.length} 条可修正</summary>
      <p className="habit-form-note">仅调整旧版自动判定的日期。手动打卡和手动更正的记录保留；目标日期已有记录时不会覆盖。</p>
      <ul className="habit-date-repair-list">{dateCorrections.changes.map(change => <li key={change.id}>{byId.get(checkIns.find(item => item.record.id === change.id)!.record.data.habit_id)?.record.data.name ?? "早睡"} · {change.from} → {change.to}</li>)}</ul>
      {dateCorrections.blocked.length > 0 ? <p className="habit-form-note">{dateCorrections.blocked.length} 条因目标日期已有记录或超出原规则生效范围而保留原日期。</p> : null}
      {dateCorrections.changes.length > 0 ? <button type="button" className="secondary-button" disabled={disabled} onClick={() => void onRepairSleepDates()}>修正历史早睡日期</button> : null}
    </details> : null}
    {connection && view === "active" && assisted ? <p className="habit-form-note">早睡：次日 09:00 前入睡归前一晚；早起：按起床当天。</p> : null}
    {connection && view === "active" && assisted ? <div className="habit-sleep-status" role="status">
      {sleepLoading ? "正在读取最近的睡眠记录…" : sleepError ? `${sleepError.replace(/[。；]+$/u, "")}；请点击刷新重试。` : latestSleepDate !== todayDate ? `尚无今天的夜间睡眠记录${latestSleepDate ? `，最近记录为 ${latestSleepDate}` : ""}。请先同步 COROS，再点击刷新。` : sleepSuggestions.length === 0 ? "今天的睡眠记录已读取，已有打卡或暂无待确认判定。" : "已读取最近的睡眠记录，请确认下方判定。"}
      {!sleepLoading && (sleepError || latestSleepDate !== todayDate) ? <> <a href="#workspace-panel-health">前往健康模块同步</a></> : null}
    </div> : null}
    {view === "active" && sleepSuggestions.length > 0 ? <details open className="habit-sleep-suggestions"><summary>待确认的睡眠判定 · {sleepSuggestions.length} 条</summary><ol className="learning-list">{sleepSuggestions.map((suggestion) => <li key={`${suggestion.habit.record.id}:${suggestion.rule.record.id}:${suggestion.session.record.id}`}><div><strong>{suggestion.habit.record.data.name} · {suggestion.localDate}</strong><code>{suggestion.status === "completed" ? "建议：完成" : "建议：未完成"}</code><small>{suggestion.explanation} · 规则 v{suggestion.rule.record.data.rule_version}</small></div><button className="primary-button" type="button" onClick={() => void onConfirmSleepSuggestion(suggestion.habit, suggestion.rule, suggestion.session)} disabled={busy || online === false}>{savingId === suggestion.habit.record.id ? "写入中…" : "确认判定并打卡"}</button></li>)}</ol></details> : null}
    {selectedHabit && statusSelection ? <SleepHabitStatusDialog key={`${selectedHabit.record.id}:${statusSelection.date}`} name={selectedHabit.record.data.name} date={statusSelection.date} status={monthly.get(selectedHabit.record.id)?.get(statusSelection.date) ?? "none"} disabled={disabled || selectedHabit.record.data.status !== "active" || !relativeDates.has(statusSelection.date)} onSave={status => onCheckIn(selectedHabit, statusSelection.date, status)} onClose={() => setStatusSelection(null)} /> : null}
  </section>;
}
