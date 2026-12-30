"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CalendarDays, ChevronRight, Dumbbell, Plus, Target, X } from "lucide-react";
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
  { kind: "goal", title: "运动目标", icon: Target },
  { kind: "weekly", title: "每周安排", icon: CalendarDays },
  { kind: "strength", title: "专项动作", icon: Dumbbell },
] as const;
const blank = (kind: TrainingPlanKind): TrainingPlanData => ({ title: "", kind, status: "active", priority: "medium", target_date: null, body: "" });
function comparePlans(a: SyncedTrainingPlan, b: SyncedTrainingPlan) {
  const x = a.record.data, y = b.record.data;
  return TRAINING_PLAN_STATUSES.indexOf(x.status) - TRAINING_PLAN_STATUSES.indexOf(y.status)
    || TRAINING_PLAN_PRIORITIES.indexOf(x.priority) - TRAINING_PLAN_PRIORITIES.indexOf(y.priority)
    || (x.target_date ?? "9999").localeCompare(y.target_date ?? "9999")
    || b.record.created_at.localeCompare(a.record.created_at) || a.record.id.localeCompare(b.record.id);
}

/** An exact excerpt, never a generated summary or a change to the saved plan. */
export function trainingPlanPreview(body: string): string {
  const firstLine = body.split(/\r?\n/).map(line => line.trim()).find(Boolean) ?? "";
  const sentence = firstLine.match(/^.*?[。！？]/u)?.[0] ?? firstLine;
  const characters = Array.from(sentence);
  return characters.length > 70 ? characters.slice(0, 70).join("") + "…" : sentence;
}

function PlanDialog({ title, busy, onClose, children }: { title: string; busy: boolean; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={dialog} className="training-plan-dialog" aria-labelledby="training-plan-dialog-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <header className="training-plan-dialog-header">
      <h3 id="training-plan-dialog-title">{title}</h3>
      <button type="button" className="training-close-button" aria-label="关闭训练计划" disabled={busy} onClick={onClose}><X size={18} aria-hidden="true" /></button>
    </header>
    {children}
  </dialog>;
}

function PlanMetadata({ data }: { data: TrainingPlanData }) {
  return <span className="training-plan-meta">
    <span className="training-plan-status" data-status={data.status}>{statusLabels[data.status]}</span>
    <span>{priorityLabels[data.priority]}优先级</span>
    {data.target_date && <time dateTime={data.target_date}>{data.target_date}</time>}
  </span>;
}

export function TrainingPlansSection({ connection, online, files, loading, ready, saving, error, onRefresh, onSave, onDelete, onRestore }: Props) {
  const [selectedKind, setSelectedKind] = useState<TrainingPlanKind | "all">("all");
  const [detailId, setDetailId] = useState<string>();
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<TrainingPlanData>(() => blank("goal"));
  const [editing, setEditing] = useState<SyncedTrainingPlan>();
  const [formError, setFormError] = useState("");
  const submitRef = useRef(false);
  const disabled = !connection || online === false || loading || saving || !ready;
  const refreshDisabled = !connection || online === false || loading || saving;
  const visible = connection && ready ? files : [];
  const active = visible.filter(file => file.record.deleted_at === null).sort(comparePlans);
  const trash = visible.filter(file => file.record.deleted_at !== null).sort((a, b) => String(b.record.deleted_at).localeCompare(String(a.record.deleted_at)));
  const detail = active.find(file => file.record.id === detailId);
  const count = (kind: TrainingPlanKind) => active.filter(file => file.record.data.kind === kind).length;
  const displayedGroups = selectedKind === "all" ? groups : groups.filter(group => group.kind === selectedKind);

  function cancel() { setFormOpen(false); setDetailId(undefined); setEditing(undefined); setDraft(blank("goal")); setFormError(""); }
  function open(kind: TrainingPlanKind, item?: SyncedTrainingPlan) {
    setDraft(item ? { ...item.record.data } : blank(kind)); setEditing(item); setDetailId(undefined); setFormError(""); setFormOpen(true);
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
    try {
      if (await onSave(validated, editing)) {
        if (selectedKind !== "all") setSelectedKind(validated.kind);
        cancel();
      }
    } finally { submitRef.current = false; }
  }

  return <section className="training-plans-section" aria-labelledby="training-plans-title" aria-busy={loading}>
    <header className="training-plans-heading">
      <h2 id="training-plans-title">训练计划</h2>
      <div className="training-plans-actions">
        <button type="button" disabled={refreshDisabled} onClick={onRefresh}>{loading ? "读取中…" : "刷新"}</button>
        <button type="button" className="primary-button" disabled={disabled || formOpen} onClick={() => open(selectedKind === "all" ? "goal" : selectedKind)}><Plus size={15} aria-hidden="true" />新增</button>
      </div>
    </header>
    {!connection && <p className="training-plans-empty">连接私人数据仓库后，可保存和同步训练计划。</p>}
    {online === false && <p role="status">当前离线，联网后可保存。</p>}
    {error && <p className="training-plans-error" role="alert">{error}</p>}
    {loading && <p role="status">正在核对训练计划…</p>}
    {connection && ready && <>
      <div className="training-plans-navigation" role="group" aria-label="查看训练类别">
        <button type="button" aria-pressed={selectedKind === "all"} onClick={() => setSelectedKind("all")}>全部<span>{active.length}</span></button>
        {groups.map(({kind, title}) => <button type="button" key={kind} aria-pressed={selectedKind === kind} onClick={() => setSelectedKind(kind)}>{title}<span>{count(kind)}</span></button>)}
      </div>
      <div className="training-plans-groups" data-view={selectedKind}>
        {displayedGroups.map(({ kind, title, icon: Icon }) => {
          const plans = active.filter(item => item.record.data.kind === kind);
          return <section key={kind} className="training-plans-group" data-kind={kind} aria-label={title}>
            <header className="training-plans-group-heading">
              <h3><Icon size={18} aria-hidden="true" />{title}<span className="training-plans-count">{plans.length}</span></h3>
              <button className="training-group-add" type="button" disabled={disabled || formOpen} onClick={() => open(kind)} aria-label={`新增${kindLabels[kind]}`}><Plus size={18} aria-hidden="true" /></button>
            </header>
            {plans.length === 0 && <p className="training-plans-empty">暂无{kindLabels[kind]}</p>}
            <div className="training-plan-grid">
              {plans.map(item => {
                const data = item.record.data;
                return <article className="training-plan-card" key={item.record.id}>
                  <button className="training-plan-open" type="button" aria-label={`查看详情 ${data.title}`} aria-haspopup="dialog" onClick={() => setDetailId(item.record.id)}>
                    <span className="training-plan-card-heading"><strong>{data.title}</strong><ChevronRight size={17} aria-hidden="true" /></span>
                    <PlanMetadata data={data} />
                    <span className="training-plan-preview">{trainingPlanPreview(data.body)}</span>
                  </button>
                </article>;
              })}
            </div>
          </section>;
        })}
      </div>
    </>}
    {formOpen && <PlanDialog title={editing ? "编辑训练计划" : "新增训练计划"} busy={saving} onClose={cancel}>
      <form className="training-plans-form" onSubmit={submit}>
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
        </fieldset>
        {formError && <p role="alert" className="training-plans-error">{formError}</p>}
        {error && <div className="training-plans-error" role="alert">{error} <button type="button" disabled={refreshDisabled} onClick={onRefresh}>刷新</button></div>}
        <div className="training-plans-actions">
          <button className="primary-button" type="submit" disabled={disabled}>{saving ? "保存中…" : "保存计划"}</button>
          <button type="button" disabled={saving} onClick={cancel}>取消</button>
        </div>
      </form>
    </PlanDialog>}
    {!formOpen && detail && <PlanDialog title={detail.record.data.title} busy={saving} onClose={() => setDetailId(undefined)}>
      <PlanMetadata data={detail.record.data} />
      <p className="training-plan-body">{detail.record.data.body}</p>
      {error && <p role="alert" className="training-plans-error">{error}</p>}
      <div className="training-plans-actions training-plan-detail-actions">
        <button type="button" disabled={disabled} aria-label={`编辑 ${detail.record.data.title}`} onClick={() => open(detail.record.data.kind, detail)}>编辑</button>
        <button type="button" disabled={disabled} aria-label={`删除 ${detail.record.data.title}`} onClick={async () => { if (await onDelete(detail)) setDetailId(undefined); }}>删除</button>
      </div>
    </PlanDialog>}
    {trash.length > 0 && <details className="training-plans-trash"><summary>回收站（{trash.length}）</summary><p className="muted">删除的训练计划可以恢复。</p>
      <ul>{trash.map(item => <li key={item.record.id}><strong>{item.record.data.title}</strong><button type="button" disabled={disabled} aria-label={`恢复 ${item.record.data.title}`} onClick={() => void onRestore(item)}>恢复</button></li>)}</ul>
    </details>}
  </section>;
}
