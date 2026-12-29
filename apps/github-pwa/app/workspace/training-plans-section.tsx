"use client";

import { useRef, useState, type FormEvent } from "react";
import { CalendarDays, Dumbbell, Target } from "lucide-react";
import {
  createTrainingPlanData, TRAINING_PLAN_BODY_MAX, TRAINING_PLAN_TITLE_MAX,
  TRAINING_PLAN_STATUSES, TRAINING_PLAN_PRIORITIES, TRAINING_PLAN_KINDS,
  type TrainingPlanData, type TrainingPlanKind, type TrainingPlanStatus, type TrainingPlanPriority,
} from "../../../../src/lib/github-data/training-plans";
import type { SyncedTrainingPlan } from "../../../../src/lib/github-data/training-plan-sync";
import type { Connection } from "./page-model";
import "./training-plans.css";

type Props = {
  connection: Connection | null; online: boolean | null; files: SyncedTrainingPlan[];
  loading: boolean; ready: boolean; saving: boolean; error: string;
  onRefresh: () => void; onSave: (data: TrainingPlanData, current?: SyncedTrainingPlan) => Promise<boolean>;
  onDelete: (current: SyncedTrainingPlan) => Promise<boolean>; onRestore: (current: SyncedTrainingPlan) => Promise<boolean>;
};

const statusLabels: Record<TrainingPlanStatus, string> = { active: "进行中", planned: "待开始", completed: "已完成", paused: "暂停" };
const priorityLabels: Record<TrainingPlanPriority, string> = { high: "主要", medium: "普通", low: "辅助" };
const kindLabels: Record<TrainingPlanKind, string> = { goal: "运动目标", weekly: "每周安排", strength: "专项动作" };
const groups = [
  { kind: "goal", title: "运动目标", description: "不同阶段可以并行设定目标，按优先级推进。", icon: Target },
  { kind: "weekly", title: "共用每周安排", description: "把跑步、爬升、力量和恢复排在同一张计划中。", icon: CalendarDays },
  { kind: "strength", title: "专项动作", description: "记录动作要领、组数以及训练时需要留意的事项。", icon: Dumbbell },
] as const;
const blank = (kind: TrainingPlanKind): TrainingPlanData => ({ title: "", kind, status: "active", priority: "medium", target_date: null, body: "" });
function comparePlans(a: SyncedTrainingPlan, b: SyncedTrainingPlan) {
  const x = a.record.data, y = b.record.data;
  return TRAINING_PLAN_STATUSES.indexOf(x.status) - TRAINING_PLAN_STATUSES.indexOf(y.status)
    || TRAINING_PLAN_PRIORITIES.indexOf(x.priority) - TRAINING_PLAN_PRIORITIES.indexOf(y.priority)
    || (x.target_date ?? "9999").localeCompare(y.target_date ?? "9999")
    || b.record.created_at.localeCompare(a.record.created_at) || a.record.id.localeCompare(b.record.id);
}

export function TrainingPlansSection({ connection, online, files, loading, ready, saving, error, onRefresh, onSave, onDelete, onRestore }: Props) {
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<TrainingPlanData>(() => blank("goal"));
  const [editing, setEditing] = useState<SyncedTrainingPlan>();
  const [formError, setFormError] = useState("");
  const submitRef = useRef(false);
  const disabled = !connection || online === false || loading || saving || !ready;
  const visible = connection && ready ? files : [];
  const active = visible.filter(file => file.record.deleted_at === null).sort(comparePlans);
  const trash = visible.filter(file => file.record.deleted_at !== null).sort((a, b) => String(b.record.deleted_at).localeCompare(String(a.record.deleted_at)));

  function cancel() { setFormOpen(false); setEditing(undefined); setDraft(blank("goal")); setFormError(""); }
  function open(kind: TrainingPlanKind, item?: SyncedTrainingPlan) {
    setDraft(item ? { ...item.record.data } : blank(kind)); setEditing(item); setFormError(""); setFormOpen(true);
  }
  function change<K extends keyof TrainingPlanData>(key: K, value: TrainingPlanData[K]) {
    setDraft(previous => ({ ...previous, [key]: value })); setFormError("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || submitRef.current) return;
    let validated: TrainingPlanData;
    try { validated = createTrainingPlanData(draft); }
    catch { setFormError("请填写有效的标题、计划内容和日期，或留空目标日期。"); return; }
    submitRef.current = true; setFormError("");
    try { if (await onSave(validated, editing)) cancel(); }
    finally { submitRef.current = false; }
  }

  return <section className="training-plans-section" aria-labelledby="training-plans-title">
    <header className="training-plans-heading">
      <div><p className="eyebrow">TRAINING PLANS</p><h2 id="training-plans-title">训练计划</h2>
        <p className="muted">目标、安排和动作分开管理，避免重复安排训练负荷。这里仅保存计划，不写入运动记录。</p>
      </div>
      <div className="training-plans-actions">
        <button type="button" disabled={!connection || online === false || loading || saving} onClick={onRefresh}>{loading ? "读取中…" : "刷新"}</button>
        {!formOpen && <button type="button" className="primary-button" disabled={disabled} onClick={() => open("goal")}>新增计划</button>}
      </div>
    </header>
    {!connection && <p className="training-plans-empty">连接私人数据仓库后，可保存和同步训练计划。</p>}
    {online === false && <p role="status">当前离线，联网后可保存。</p>}
    {error && <p className="training-plans-error" role="alert">{error}</p>}
    {formOpen && <form className="training-plans-form" onSubmit={submit}>
      <h3>{editing ? "编辑训练计划" : "新增训练计划"}</h3>
      <fieldset disabled={disabled}>
        <label>名称<input autoFocus required maxLength={TRAINING_PLAN_TITLE_MAX} value={draft.title} onChange={e => change("title", e.target.value)} placeholder="计划名称" /></label>
        <div className="training-plans-fields">
          <label>类别<select value={draft.kind} onChange={e => change("kind", e.target.value as TrainingPlanKind)}>{TRAINING_PLAN_KINDS.map(key => <option value={key} key={key}>{kindLabels[key]}</option>)}</select></label>
          <label>状态<select value={draft.status} onChange={e => change("status", e.target.value as TrainingPlanStatus)}>{TRAINING_PLAN_STATUSES.map(key => <option value={key} key={key}>{statusLabels[key]}</option>)}</select></label>
          <label>优先级<select value={draft.priority} onChange={e => change("priority", e.target.value as TrainingPlanPriority)}>{TRAINING_PLAN_PRIORITIES.map(key => <option value={key} key={key}>{priorityLabels[key]}</option>)}</select></label>
          <label>目标日期（可选）<input type="date" value={draft.target_date ?? ""} onChange={e => change("target_date", e.target.value || null)} /></label>
        </div>
        <label>计划内容<textarea required rows={10} maxLength={TRAINING_PLAN_BODY_MAX} value={draft.body} onChange={e => change("body", e.target.value)} placeholder="记录目标、阶段、训练安排、动作要领和调整原则。保留换行。" /></label>
        <p className="muted training-plans-counter">{draft.body.length.toLocaleString("zh-CN")} / {TRAINING_PLAN_BODY_MAX.toLocaleString("zh-CN")}</p>
        {formError && <p role="alert" className="training-plans-error">{formError}</p>}
        <div className="training-plans-actions"><button className="primary-button" type="submit">{saving ? "保存中…" : "保存计划"}</button></div>
      </fieldset>
      <button type="button" disabled={saving} onClick={cancel}>取消</button>
    </form>}
    {loading && <p role="status">正在核对训练计划…</p>}
    {connection && ready && <div className="training-plans-groups">
      {groups.map(({ kind, title, description, icon: Icon }) => {
        const plans = active.filter(item => item.record.data.kind === kind);
        return <section key={kind} className="training-plans-group" aria-label={title}>
          <header className="training-plans-group-heading">
            <div><h3><Icon size={19} aria-hidden="true" />{title}<span className="training-plans-count">{plans.length}</span></h3><p className="muted">{description}</p></div>
            {!formOpen && <button type="button" disabled={disabled} onClick={() => open(kind)}>新增{kindLabels[kind]}</button>}
          </header>
          {plans.length === 0 && <p className="training-plans-empty">暂无{kindLabels[kind]}，可在此添加。</p>}
          <div className="training-plan-grid">
            {plans.map(item => {
              const data = item.record.data;
              return <article className="training-plan-card" data-kind={kind} key={item.record.id}>
                <div className="training-plan-card-heading">
                  <h4>{data.title}</h4><span className="training-plan-status" data-status={data.status}>{statusLabels[data.status]}</span>
                </div>
                <div className="training-plan-meta"><span>{priorityLabels[data.priority]}优先级</span>{data.target_date && <span>目标日期：{data.target_date}</span>}</div>
                <p className="training-plan-body">{data.body}</p>
                <div className="training-plans-actions">
                  <button type="button" disabled={disabled || formOpen} aria-label={`编辑 ${data.title}`} onClick={() => open(kind, item)}>编辑</button>
                  <button type="button" disabled={disabled || formOpen} aria-label={`删除 ${data.title}`} onClick={() => void onDelete(item)}>删除</button>
                </div>
              </article>;
            })}
          </div>
        </section>;
      })}
    </div>}
    {trash.length > 0 && <details className="training-plans-trash"><summary>回收站（{trash.length}）</summary><p className="muted">删除的训练计划可以恢复。</p>
      <ul>{trash.map(item => <li key={item.record.id}><strong>{item.record.data.title}</strong><button type="button" disabled={disabled} aria-label={`恢复 ${item.record.data.title}`} onClick={() => void onRestore(item)}>恢复</button></li>)}</ul>
    </details>}
  </section>;
}
