"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin, NotebookPen, Pencil, X } from "lucide-react";
import { WORKOUT_LOCATION_LIMIT, WORKOUT_NOTE_LIMIT, type SyncedWorkoutNote } from "../../../../src/lib/github-data/workout-notes";
import { formatHealthDistance, formatHealthDuration, healthLocalParts, type WorkoutRecordRow } from "./health-records";
import { workoutActivityColor, type WorkoutCalendarDay } from "./workout-calendar";
import type { WorkoutNotes } from "./use-workout-notes";

type Draft = { id: string; location: string; body: string; base?: SyncedWorkoutNote };

function draftFor(id: string, base?: SyncedWorkoutNote): Draft {
  return { id, base, location: base?.record.data.location ?? "", body: base?.record.data.body ?? "" };
}

function WorkoutSummary({ row, timezone }: { row: WorkoutRecordRow; timezone: string }) {
  return <div className="workout-calendar-detail">
    <b className="workout-calendar-detail-name" style={workoutActivityColor(row.activity)}>{row.activity}</b>
    <span>{healthLocalParts(row.startAt, timezone).time} 开始 · {formatHealthDuration(row.durationSeconds)}
      {row.distanceMetres !== null ? ` · ${formatHealthDistance(row.distanceMetres)}` : ""}</span>
  </div>;
}

function NoteContent({ file }: { file: SyncedWorkoutNote }) {
  const { location, body } = file.record.data;
  return <div className="workout-note-content">
    {location && <p><MapPin size={14} aria-label="地点" />{location}</p>}
    {body && <p>{body}</p>}
  </div>;
}

export function WorkoutNotesDialog({ day, timezone, notes, onClose }: {
  day: WorkoutCalendarDay; timezone: string; notes: WorkoutNotes; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef(false);
  const [draft, setDraft] = useState<Draft>();
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const current = draft && notes.files.get(draft.id);
  const stale = draft && !notes.loading && !notes.error && draft.base?.blobSha !== current?.blobSha;
  const dirty = draft && (draft.location !== (draft.base?.record.data.location ?? "") || draft.body !== (draft.base?.record.data.body ?? ""));
  const disabled = saving || notes.loading || notes.offline || Boolean(notes.error) || Boolean(stale);

  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  function edit(next?: Draft) {
    setDraft(next); setRemoving(false); setMessage(""); setFailure("");
  }
  function close() {
    if (!pending.current && (!dirty || window.confirm("放弃尚未保存的运动备注？"))) onClose();
  }
  async function submit(remove: boolean) {
    if (!draft || disabled || pending.current || remove !== removing || (!remove && (!dirty || !(draft.location.trim() || draft.body.trim())))) return;
    pending.current = true;
    setSaving(true); setFailure("");
    try {
      await notes.save(draft.id, remove ? null : { location: draft.location, body: draft.body }, draft.base);
      edit();
      setMessage(remove ? "备注已删除，运动记录已保留。" : "备注已保存");
    } catch (error) {
      setRemoving(false);
      setFailure(error instanceof Error ? error.message : "备注保存失败，请重试。");
    } finally { pending.current = false; setSaving(false); }
  }
  return <dialog ref={dialog} className="workout-notes-dialog" aria-labelledby="workout-notes-title"
    onCancel={event => { event.preventDefault(); close(); }}>
    <header>
      <div><h3 id="workout-notes-title">运动备注</h3>
        <span>{day.date} · {day.workouts.length} 次 · 合计 {formatHealthDuration(day.totalSeconds)}</span></div>
      <button type="button" aria-label="关闭运动备注" disabled={saving} onClick={close}><X size={18} aria-hidden="true" /></button>
    </header>
    {notes.offline && <p role="status">当前离线，联网后可以保存。</p>}
    {notes.loading && <p role="status">正在读取备注…</p>}
    {notes.error && <p role="alert">{notes.error}<button type="button" onClick={notes.refresh}>重试</button></p>}
    {day.workouts.map(row => {
      const file = notes.files.get(row.id);
      const hasNote = file?.record.deleted_at === null;
      const label = `${row.activity} ${healthLocalParts(row.startAt, timezone).time}`;
      return <section key={row.id} className="workout-note-session" aria-label={label}>
        <div className="workout-note-row">
          <WorkoutSummary row={row} timezone={timezone} />
          {draft?.id !== row.id && <button type="button" disabled={!!draft || notes.loading || !!notes.error}
            aria-label={`${hasNote ? "编辑备注" : "添加备注"} · ${label}`} onClick={() => edit(draftFor(row.id, file))}>
            {hasNote ? <Pencil size={14} aria-hidden="true" /> : <NotebookPen size={14} aria-hidden="true" />}
            {hasNote ? "编辑备注" : "添加备注"}
          </button>}
        </div>
        {draft?.id !== row.id ? hasNote && <NoteContent file={file} /> :
          <form onSubmit={event => { event.preventDefault(); void submit(false); }}>
            <label>地点<input autoFocus placeholder="球馆、公园或路线" value={draft.location} maxLength={WORKOUT_LOCATION_LIMIT}
              disabled={saving || removing} onChange={event => setDraft({ ...draft, location: event.target.value })} /></label>
            <label>备注<textarea rows={4} placeholder="写下同行的人、训练内容或感受…" value={draft.body}
              maxLength={WORKOUT_NOTE_LIMIT} disabled={saving || removing} onChange={event => setDraft({ ...draft, body: event.target.value })} /></label>
            {stale ? <div className="workout-note-conflict" role="alert">
              <strong>这条备注已更新</strong>
              {hasNote ? <NoteContent file={file} /> : <p>原备注已删除。</p>}
              <button type="button" onClick={() => edit({ ...draft, base: file })}>在新版上继续编辑我的内容</button>
            </div> : failure ? <p role="alert">{failure} <button type="button" disabled={notes.loading} onClick={notes.refresh}>刷新备注</button></p> : null}
            {removing ? <div className="workout-note-actions">
              <span>只删除地点和备注，保留运动记录。</span>
              <button type="button" disabled={saving} onClick={() => setRemoving(false)}>取消</button>
              <button type="button" className="workout-note-remove" disabled={disabled} onClick={() => void submit(true)}>{saving ? "删除中…" : "确认删除"}</button>
            </div> : <div className="workout-note-actions">
              {hasNote ? <button type="button" className="workout-note-remove" disabled={disabled} onClick={() => setRemoving(true)}>删除备注</button>
                : <span>地点和备注可只填一项</span>}
              <button type="button" disabled={saving} onClick={() => edit()}>取消</button>
              <button className="primary-button" type="submit" disabled={disabled || !dirty || !(draft.location.trim() || draft.body.trim())}>
                {saving ? "保存中…" : "保存备注"}</button>
            </div>}
          </form>}
      </section>;
    })}
    {message && <p className="workout-note-saved" role="status">{message}</p>}
  </dialog>;
}
