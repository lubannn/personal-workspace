"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Flag, Mountain, Route, TrendingUp, Trophy } from "lucide-react";
import { healthQuantile } from "./health-status";
import { shiftSleepMonth } from "./sleep-calendar";
import { DISTANCE_TOLERANCE, GAIN_TOLERANCE, TRAIL_SPORTS, similarDays, comparablePairs, trailClock, trailPace, trailTotals, workoutDate,
  type TrailDay, type TrailHistory, type TrailSport } from "./trail-progress";
import "./trail-progress.css";

type Props = {
  owner: string; sport: TrailSport; version?: number; timezone: string;
  load: (owner: string, signal: AbortSignal) => Promise<TrailHistory>;
  onOpenMonth: (month: string) => void;
};
const METRICS = {
  km: { name: "里程", unit: "公里", format: (n: number) => n.toFixed(2) },
  gain: { name: "爬升", unit: "米", format: (n: number) => Math.round(n).toLocaleString("zh-CN") },
  pace: { name: "配速", unit: "分/公里", format: trailPace },
  heartRate: { name: "心率", unit: "次/分", format: (n: number) => String(Math.round(n)) },
  seconds: { name: "用时", unit: "", format: trailClock },
};
type Metric = keyof typeof METRICS;
const CHART_METRICS: Metric[] = ["km", "gain", "pace", "heartRate"];
const COMPARE_METRICS: Metric[] = ["km", "gain", "seconds", "pace", "heartRate"];

function valueLabel(day: TrailDay, key: Metric) {
  const value = day[key];
  return value === null ? "—" : METRICS[key].format(value);
}

function Summary({ days }: { days: TrailDay[] }) {
  const { count, km, gain, longest, highest } = trailTotals(days);
  const coverage = (n: number) => n === days.length ? "全部运动日" : n + " / " + days.length + " 天有数据";
  const items = [
    { label: "运动次数", Icon: CalendarDays, value: count, unit: "次", caption: days.length + " 个运动日" },
    { label: "累计里程", Icon: Route, value: km.value === null ? "—" : km.value.toFixed(1), unit: "公里", caption: coverage(km.count) },
    { label: "累计爬升", Icon: Mountain, value: gain.value === null ? "—" : METRICS.gain.format(gain.value), unit: "米", caption: coverage(gain.count) },
    { label: "单日最远", Icon: Flag, value: longest ? valueLabel(longest, "km") : "—", unit: "公里", caption: longest?.date },
    { label: "单日最高爬升", Icon: Trophy, value: highest ? valueLabel(highest, "gain") : "—", unit: "米", caption: highest?.date },
  ];
  return <dl className="trail-summary">{items.map(({ label, Icon, value, unit, caption }) =>
    <div key={label}><dt><Icon size={14} aria-hidden="true" />{label}</dt>
      <dd>{value}{value !== "—" && <small>{unit}</small>}</dd><dd>{caption}</dd></div>)}</dl>;
}

function changeText(delta: number, key: Metric) {
  if (!delta) return "持平";
  if (key === "pace") {
    const duration = Math.abs(delta);
    return (delta < 0 ? "快 " : "慢 ") + (duration >= 60 ? Math.floor(duration / 60) + " 分 " : "")
      + (duration % 60 ? duration % 60 + " 秒" : "");
  }
  return (delta > 0 ? "+" : "−") + METRICS[key].format(Math.abs(delta)) + " " + METRICS[key].unit;
}

function recentChange(days: TrailDay[], metric: Metric) {
  const values = days.flatMap(day => day[metric] === null ? [] : [day[metric]]);
  if (values.length < 10 || (metric === "pace" && days.some(day => day.usesElapsed) && days.some(day => !day.usesElapsed))) return null;
  const before = healthQuantile(values.slice(-10, -5), .5)!;
  const after = healthQuantile(values.slice(-5), .5)!;
  const round = (value: number) => Number(value.toFixed(metric === "km" ? 2 : 0));
  return { before: METRICS[metric].format(before), after: METRICS[metric].format(after),
    change: changeText(round(round(after) - round(before)), metric) };
}

function DayChart({ days, onOpenMonth }: { days: TrailDay[]; onOpenMonth: Props["onOpenMonth"] }) {
  const id = useId();
  const [metric, setMetric] = useState<Metric>(days[0].sport === "trail" ? "pace" : "km");
  const [date, setDate] = useState("");
  const index = days.findIndex(day => day.date === date);
  const active = index < 0 ? days.length - 1 : index;
  const selected = days[active];
  const values = days.flatMap(day => day[metric] === null ? [] : [day[metric]]);
  const min = values.length ? Math.min(...values) : 0, max = values.length ? Math.max(...values) : 0;
  const lower = metric === "km" || metric === "gain" ? 0 : Math.max(0, Math.floor(min - (max - min) * .15 - 1));
  const upper = metric === "pace" ? Math.ceil(max + (max - min) * .15 + 1)
    : Math.max(lower + 1, Math.ceil(max * 1.06));
  const y = (value: number) => 100 * (metric === "pace" ? value - lower : upper - value) / (upper - lower);
  const x = (i: number) => days.length === 1 ? 50 : 100 * i / (days.length - 1);
  const lines: string[][] = [];
  days.forEach((day, i) => {
    if (day[metric] === null) return;
    if (!i || days[i - 1][metric] === null) lines.push([]);
    lines.at(-1)!.push(x(i) + "," + y(day[metric]));
  });
  const ticks = [0, .5, 1].map(p => METRICS[metric].format(metric === "pace"
    ? lower + (upper - lower) * p : upper - (upper - lower) * p));
  const change = recentChange(days, metric);
  return <article className="trail-card trail-trend">
    <header><h4><TrendingUp size={17} aria-hidden="true" />运动日趋势</h4>
      <div className="trail-options" role="group" aria-label="趋势指标">
        {CHART_METRICS.map(key => <button key={key} type="button" aria-pressed={metric === key} onClick={() => setMetric(key)}>{METRICS[key].name}</button>)}
      </div>
    </header>
    <p className="trail-trend-note">{METRICS[metric].unit}{metric === "pace" ? " · 曲线越高越快" : ""}
      {change && <span>前 5 个运动日 → 近 5 个运动日（中位数）</span>}</p>
    {change && <p className="trail-median">{change.before} → {change.after} <strong>{change.change}</strong></p>}
    {values.length ? <div className="trail-graph" role="group" aria-label={METRICS[metric].name + "按运动日排列"}>
      {ticks.map((tick, i) => <div className="trail-grid-line" key={i} style={{ top: i * 50 + "%" }}><span>{tick}</span></div>)}
      <svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 100 100">
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".22" /><stop offset="1" stopColor="currentColor" stopOpacity=".01" />
        </linearGradient></defs>
        {lines.map((line, i) => <g key={i}>
          <polygon points={line[0].split(",")[0] + ",100 " + line.join(" ") + " " + line.at(-1)!.split(",")[0] + ",100"} fill={"url(#" + id + ")"} />
          <polyline points={line.join(" ")} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" fill="none" vectorEffect="non-scaling-stroke" />
        </g>)}
      </svg>
      {days.map((day, i) => {
        const value = day[metric];
        const label = day.date + " " + (value === null ? "缺失" : valueLabel(day, metric) + " " + METRICS[metric].unit);
        return <button type="button" key={day.date} className="trail-point" aria-label={label} title={label}
          style={{ left: x(i) + "%", width: (100 / Math.max(1, days.length - 1)) + "%" }}
          aria-pressed={active === i} onClick={() => setDate(day.date)}>
          {value !== null && <i style={{ top: y(value) + "%" }} />}
        </button>;
      })}
      <div className="trail-axis"><span>{days[0].date}</span>{days.length > 1 && <span>{days.at(-1)!.date}</span>}</div>
    </div> : <p className="trail-no-data">所选时段暂无{METRICS[metric].name}数据</p>}
    <div className="trail-readout">
      <div className="trail-date-control">
        <button type="button" disabled={active === 0} aria-label="上一个运动日" onClick={() => setDate(days[active - 1].date)}><ChevronLeft size={15} /></button>
        <strong>{selected.date} · {selected.count} 次</strong>
        <button type="button" disabled={active === days.length - 1} aria-label="下一个运动日" onClick={() => setDate(days[active + 1].date)}><ChevronRight size={15} /></button>
        <button type="button" onClick={() => onOpenMonth(selected.date.slice(0, 7))}>看当月月历<ArrowUpRight size={13} /></button>
      </div>
      <div className="trail-day-values" aria-live="polite">
        {COMPARE_METRICS.map(key => <span key={key} data-active={key === metric}>{key === "seconds" && selected.usesElapsed ? "总用时" : METRICS[key].name}
          <b>{valueLabel(selected, key)}{selected[key] !== null && key !== "seconds" && <small>{key === "pace" ? "/公里" : METRICS[key].unit}</small>}</b></span>)}
      </div>
      {(selected.summaryDistance || selected.summaryGain) && <p className="trail-source">{[selected.summaryDistance && "里程", selected.summaryGain && "爬升"].filter(Boolean).join("和")}取自 COROS 单次活动详情。</p>}
    </div>
  </article>;
}

function Comparison({ days }: { days: TrailDay[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [pairIndex, setPairIndex] = useState(0);
  const pairs = useMemo(() => comparablePairs(days), [days]);
  const position = pairs[pairIndex] ? pairIndex : 0;
  const chosen = days.filter(day => picked.includes(day.date));
  const [before, after] = chosen.length === 2 ? chosen : pairs[position] ?? days.slice(-2);
  if (!after) return <article className="trail-card"><h4>运动日对比</h4><p className="trail-no-data">再有一个运动日，就能对比两天的表现。</p></article>;
  const similar = similarDays(before, after);
  const delta = before.pace === null || after.pace === null || before.usesElapsed !== after.usesElapsed ? null : after.pace - before.pace;
  const hr = before.heartRate === null || after.heartRate === null ? null : after.heartRate - before.heartRate;
  return <article className="trail-card trail-comparison">
    <header><h4><Route size={17} aria-hidden="true" />运动日对比</h4>
      {chosen.length === 2 ? <button type="button" className="trail-reset" onClick={() => { setPicked([]); setPairIndex(0); }}>恢复自动选择</button>
        : <span className="trail-tag">{similar ? "距离与爬升相近" : "最近两个运动日"}</span>}
    </header>
    <div className="trail-dates">{[before, after].map((day, i) => <label key={i}>
      <i aria-hidden="true" /><select value={day.date} aria-label={i ? "较晚运动日" : "较早运动日"}
        onChange={event => setPicked([event.target.value, i ? before.date : after.date])}>
        {[...days].reverse().map(d => <option key={d.date} value={d.date} disabled={d === (i ? before : after)}>{d.date}</option>)}
      </select></label>)}</div>
    <div className="trail-diff" aria-live="polite">
      {similar && delta !== null ? <><strong>每公里{changeText(delta, "pace")}</strong>
        {hr !== null && <span>平均心率{hr ? (hr > 0 ? "高 " : "低 ") + Math.abs(hr) + " 次/分" : "持平"}</span>}</>
        : <span>里程、爬升或计时条件不同，建议分别看各项数值。</span>}
    </div>
    <div className="trail-compare-rows">
      {COMPARE_METRICS.map(key => {
        const largest = Math.max(before[key] ?? 0, after[key] ?? 0);
        return <div key={key}>
          <span>{METRICS[key].name}<small>{key === "seconds" ? (before.usesElapsed !== after.usesElapsed ? "计时不同" : after.usesElapsed ? "总时长" : "运动时长") : METRICS[key].unit}</small></span>
          <b>{valueLabel(before, key)}</b>
          <div aria-hidden="true">{[before, after].map(day => <i key={day.date} style={{ width: (largest ? 100 * (day[key] ?? 0) / largest : 0) + "%" }} />)}</div>
          <b>{valueLabel(after, key)}</b>
        </div>;
      })}
    </div>
    <p className="trail-caution">{similar ? "距离与爬升接近，路况和运动强度仍可能不同。" : "可从上方选择任意两个运动日。"}{days.length === 2 && "所选时段仅有两天记录。"}</p>
    {pairs.length > 1 && chosen.length !== 2 && <div className="trail-date-control trail-pairs">
      <button type="button" aria-label="上一组相近运动" disabled={position === pairs.length - 1} onClick={() => setPairIndex(position + 1)}><ChevronLeft size={15} />上一组</button>
      <span>相近运动 · {pairs.length - position} / {pairs.length}</span>
      <button type="button" aria-label="下一组相近运动" disabled={position === 0} onClick={() => setPairIndex(position - 1)}>下一组<ChevronRight size={15} /></button>
    </div>}
  </article>;
}

export function TrailDashboard({ history, sport, today, onOpenMonth }: Pick<Props, "sport" | "onOpenMonth"> & { history: TrailHistory; today: string }) {
  const [range, setRange] = useState(0);
  const start = range ? shiftSleepMonth(today.slice(0, 7), 1 - range) : "";
  const days = history.days.filter(day => day.sport === sport && day.date >= start && day.date <= today);
  return <div className="trail-board">
    <div className="trail-options trail-range" role="group" aria-label="统计范围">
      {[0, 12, 6, 3].map(n => <button key={n} type="button" aria-pressed={n === range} onClick={() => setRange(n)}>{n ? "近 " + n + " 月" : "全部"}</button>)}
    </div>
    <div className="trail-title"><h3>{TRAIL_SPORTS[sport]}表现</h3>
      {days.length > 0 && <span>{days[0].date} 至 {days.at(-1)!.date}</span>}
    </div>
    {days.length ? <>
      <Summary days={days} />
      <div key={sport + range} className="trail-charts">
        <DayChart days={days} onOpenMonth={onOpenMonth} />
        <Comparison days={days} />
      </div>
    </> : <p role="status" className="trail-no-data">{range ? "这段时间" : "已入库的 COROS 运动中"}暂无{TRAIL_SPORTS[sport]}记录。{range > 0 && <button type="button" onClick={() => setRange(0)}>查看全部</button>}</p>}
    {!!history.excluded && <p className="trail-caution">有 {history.excluded} 条越野跑或徒步记录未通过来源核对，已从统计中排除。</p>}
    <details className="sleep-calendar-explanation">
      <summary>统计与对比说明</summary>
      <p>按工作台本地开始日期合并同类运动，次数仍按场次计。时间范围含本月。图中每一点是一个运动日，间距不代表相隔天数。中位数对比取最近 10 个有该指标的运动日。</p>
      <p>配速按运动时长除以里程计算。若当日有一段缺少有效运动时长，整天改用各段总时长。心率按时长加权。爬升来自 COROS 当日运动汇总。混合运动日仅使用已核对的单次爬升。缺值显示为「—」，不按零计算。</p>
      {days.filter(day => day.summaryDistance || day.summaryGain).map(day => <p key={day.date}>{day.date} 的{[day.summaryDistance && "里程", day.summaryGain && "爬升"].filter(Boolean).join("和")}已按 COROS 单次活动详情核对，原始记录保留。</p>)}
      <p>自动选择最近一对同类运动日。两天均至少 1 公里，计时方式一致，里程和爬升与较早一天相比分别相差不超过 {DISTANCE_TOLERANCE * 100}% 和 {GAIN_TOLERANCE * 100}%。没有相近记录时展示最近两天。对比条表示原始数值大小，配速用时越短越快。</p>
    </details>
  </div>;
}

export default function TrailProgress({ owner, sport, load, version, timezone, onOpenMonth }: Props) {
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ version?: number; retry: number; owner: string; history?: TrailHistory }>();
  useEffect(() => {
    const controller = new AbortController();
    void load(owner, controller.signal).then(history => {
      if (!controller.signal.aborted) setResult({ version, retry, owner, history });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ version, retry, owner });
    });
    return () => controller.abort();
  }, [load, owner, version, retry]);
  if (!result || result.owner !== owner || result.retry !== retry)
    return <p role="status" className="health-records-load-message">正在读取已入库的运动和爬升…</p>;
  if (!result.history) return <p className="trail-no-data" role="alert">运动趋势暂时读取失败。<button type="button" onClick={() => setRetry(n => n + 1)}>重试读取</button></p>;
  return <>
    {result.version !== version && <p className="trail-caution" role="status">正在核对运动变化，暂时保留上次统计。</p>}
    <TrailDashboard history={result.history} sport={sport} today={workoutDate(new Date().toISOString(), timezone)} onOpenMonth={onOpenMonth} />
  </>;
}
