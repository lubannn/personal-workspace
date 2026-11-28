import { useRef, useState, type FormEvent } from "react";
import { localDateTimeToIso } from "../../../../src/lib/github-data/calendar-events";
import type { CalendarEventFields } from "./calendar-section";
import type { SyncedProjectNote } from "./page-model";
import type { useCalendarReminders } from "./use-calendar-reminders";

type Props = {
  note: SyncedProjectNote;
  currentDate: string;
  timezone: string;
  disabled: boolean;
  reminders: ReturnType<typeof useCalendarReminders>;
  onSave: (fields: CalendarEventFields) => Promise<boolean>;
  onSaved: (date: string) => void;
  onCancel: () => void;
};

export function ProjectNoteReminder({ note, currentDate, timezone, disabled, reminders, onSave, onSaved, onCancel }: Props) {
  const [title, setTitle] = useState(note.record.data.title);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || submitting.current || !title.trim() || !date || !time) return;
    try {
      if (Date.parse(localDateTimeToIso(date, time, timezone)) <= Date.now()) {
        setError("请选择未来的提醒时间。");
        return;
      }
    } catch {
      setError("这个时间在工作区时区内无效，请重新选择。");
      return;
    }

    const [hours, minutes] = time.split(":").map(Number);
    const endMinutes = (hours * 60 + minutes + 15) % 1440;
    const endTime = [Math.floor(endMinutes / 60), endMinutes % 60]
      .map((value) => String(value).padStart(2, "0")).join(":");

    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      const saved = await onSave({
        title: title.trim(),
        eventType: "event",
        localDate: date,
        startTime: time,
        endTime,
        linkedTaskId: null,
        projectId: note.record.data.project_id,
        reminderOffsetsMinutes: [0],
      });
      if (saved) onSaved(date);
      else setError("提醒未保存，输入已保留。请检查连接和时间后重试。");
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <form className="project-note-edit-form project-note-reminder" aria-label="设置笔记提醒" onSubmit={submit}>
      <label className="project-note-body">
        提醒事项
        <input value={title} maxLength={300} required onChange={(event) => setTitle(event.target.value)} disabled={disabled || saving} />
      </label>
      <label>
        提醒日期
        <input type="date" value={date} min={currentDate || undefined} required onChange={(event) => setDate(event.target.value)} onInput={(event) => setDate(event.currentTarget.value)} disabled={disabled || saving} />
      </label>
      <label>
        提醒时间
        <input type="time" value={time} required onChange={(event) => setTime(event.target.value)} onInput={(event) => setTime(event.currentTarget.value)} disabled={disabled || saving} />
      </label>
      <p className="project-note-body projects-inline-note">
        将在项目日程中添加 15 分钟提醒（{timezone}）。设备通知需授权，且工作台须处于打开状态。
      </p>
      {reminders.permission === "default" ? (
        <button className="secondary-button" type="button" onClick={() => void reminders.requestPermission()}>
          启用此设备通知
        </button>
      ) : null}
      {reminders.permission === "denied" ? <p className="project-note-body projects-inline-note">通知权限已关闭，仍可在日程中查看提醒。</p> : null}
      {reminders.permission === "unsupported" ? <p className="project-note-body projects-inline-note">此浏览器暂时无法发送通知，仍可在日程中查看提醒。</p> : null}
      {reminders.deliveryError || error ? <p className="project-note-body projects-inline-note" role="alert">{error || reminders.deliveryError}</p> : null}
      <div className="project-note-body project-note-form-actions">
        <button className="primary-button" type="submit" disabled={disabled || saving || !title.trim() || !date || !time}>
          {saving ? "保存中…" : "保存到日程"}
        </button>
        <button className="secondary-button" type="button" onClick={onCancel} disabled={saving}>取消</button>
      </div>
    </form>
  );
}
