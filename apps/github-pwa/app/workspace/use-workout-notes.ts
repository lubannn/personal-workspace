"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GitHubDataError, type GitHubContentsAdapter, type GitHubDirectoryItem } from "../../../../src/lib/github-data/github-contents";
import { readWorkoutNotes, writeWorkoutNote, type SyncedWorkoutNote, type WorkoutNoteFields } from "../../../../src/lib/github-data/workout-notes";
import { listCompleteHealthDirectory } from "./health-collection-loading";
import { friendlyError } from "./page-model";

export type WorkoutNotes = {
  files: ReadonlyMap<string, SyncedWorkoutNote>;
  loading: boolean;
  offline: boolean;
  error: string;
  refresh: () => void;
  save: (id: string, fields: WorkoutNoteFields | null, current?: SyncedWorkoutNote) => Promise<void>;
};

type Catalog = Map<string, GitHubDirectoryItem>;
type NoteFiles = Map<string, SyncedWorkoutNote>;

/** Scoped to the health panel's owner + repository. Notes never delay calendar rendering. */
export function useWorkoutNotes(adapter: GitHubContentsAdapter | null, ownerId: string, online: boolean | null,
  workoutIds: string[]): WorkoutNotes {
  const ids = JSON.stringify(workoutIds);
  const [catalog, setCatalog] = useState<Catalog>();
  const [loaded, setLoaded] = useState<{ catalog: Catalog; ids: string }>();
  const [files, setFiles] = useState<NoteFiles>(new Map());
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const saving = useRef(false);
  const refresh = useCallback(() => {
    if (saving.current) return;
    setCatalog(undefined);
    setError("");
    setRefreshKey(key => key + 1);
  }, []);

  useEffect(() => {
    if (!adapter || !ownerId) return;
    let active = true;
    void listCompleteHealthDirectory(adapter, "data/workout-notes", () => active).then(items => {
      if (!active) return;
      setFiles(new Map());
      setCatalog(new Map(items.filter(item => item.type === "file" && item.name.endsWith(".json")).map(item => [item.path, item])));
    }).catch(() => { if (active) setError("运动备注目录读取失败。"); });
    return () => { active = false; };
  }, [adapter, ownerId, refreshKey]);

  useEffect(() => {
    if (!adapter || !catalog || (loaded?.catalog === catalog && loaded.ids === ids)) return;
    const controller = new AbortController();
    const missing = (JSON.parse(ids) as string[]).filter(id => !files.has(id));
    void readWorkoutNotes(adapter, ownerId, catalog, missing, controller.signal).then(notes => {
      if (controller.signal.aborted) return;
      if (notes.size) setFiles(previous => new Map([...previous, ...notes]));
      setLoaded({ catalog, ids });
      setError("");
    }).catch(() => { if (!controller.signal.aborted) setError("本月运动备注读取失败。"); });
    return () => controller.abort();
  }, [adapter, ownerId, catalog, ids, loaded, files]);

  const ready = Boolean(catalog && loaded?.catalog === catalog && loaded.ids === ids && !error);
  async function save(id: string, fields: WorkoutNoteFields | null, current?: SyncedWorkoutNote) {
    if (!ready || !adapter || !workoutIds.includes(id) || saving.current || online === false)
      throw new Error("暂时无法保存，请稍后重试。");
    if (current?.blobSha !== files.get(id)?.blobSha) throw new Error("备注已更新，请查看最新版后再编辑。");
    saving.current = true;
    try {
      const saved = await writeWorkoutNote(adapter, ownerId, id, fields, current);
      setFiles(previous => new Map(previous).set(id, saved));
    } catch (cause) {
      if (cause instanceof GitHubDataError && cause.code === "WORKOUT_NOTE_CHANGED") {
        throw new Error("这条备注已有更新，请刷新备注后核对新版。");
      }
      if (cause instanceof GitHubDataError && cause.code === "GITHUB_SYNC_CONFLICT") {
        throw new Error("保存时遇到写入冲突，请稍后重试。");
      }
      throw new Error(friendlyError(cause));
    } finally { saving.current = false; }
  }
  return { files, loading: !ready && !error, offline: online === false, error, refresh, save };
}
