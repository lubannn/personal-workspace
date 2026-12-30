"use client";

import { useCallback, useRef, useState, type MutableRefObject } from "react";
import type { GitHubContentsAdapter } from "../../../../src/lib/github-data/github-contents";
import { readTrainingPlans, writeTrainingPlan, type SyncedTrainingPlan, type TrainingPlanMutation } from "../../../../src/lib/github-data/training-plan-sync";
import type { TrainingPlanData } from "../../../../src/lib/github-data/training-plans";
import { GitHubDataError } from "../../../../src/lib/github-data/github-contents";
import { friendlyError, type Connection } from "./page-model";

export function useTrainingPlans(adapterRef: MutableRefObject<GitHubContentsAdapter | null>, connection: Connection | null, online: boolean | null) {
  const [files, setFiles] = useState<SyncedTrainingPlan[]>([]);
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  const scope = connection ? JSON.stringify([connection.repository, connection.ownerId]) : null;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const operationRef = useRef<object | null>(null);
  const requestRef = useRef(0);
  const submissionRef = useRef<{ fingerprint: string; id: string; timestamp: string } | null>(null);
  const clear = useCallback(() => {
    requestRef.current++;
    submissionRef.current = null;
    operationRef.current = null;
    setFiles([]); setLoadedScope(null); setReady(false); setLoading(false); setSaving(false); setError("");
  }, []);
  const load = useCallback(async (adapter = adapterRef.current) => {
    if (!adapter || !connection || operationRef.current) return false;
    const request = ++requestRef.current;
    const operation = {};
    operationRef.current = operation;
    setLoading(true); setError("");
    try {
      const records = await readTrainingPlans(adapter, connection.ownerId);
      if (adapterRef.current !== adapter || requestRef.current !== request) return false;
      setFiles(records); setLoadedScope(scope); setReady(true);
      return true;
    } catch (cause) {
      if (adapterRef.current === adapter && requestRef.current === request) {
        setReady(false);
        setError(cause instanceof Error && cause.message === "TRAINING_PLAN_SNAPSHOT_CHANGED" ? "训练计划在读取期间发生变化，请刷新核对。" : trainingPlanError(cause));
      }
      return false;
    } finally {
      if (operationRef.current === operation) { operationRef.current = null; setLoading(false); }
    }
  }, [adapterRef, connection, scope]);
  async function mutate(input: TrainingPlanMutation) {
    const adapter = adapterRef.current;
    if (!adapter || !connection || online === false || !ready || loadedScope !== scope || operationRef.current) return false;
    const operation = {};
    operationRef.current = operation;
    const request = ++requestRef.current;
    setSaving(true); setError("");
    try {
      const fingerprint = JSON.stringify({ ownerId: connection.ownerId, repository: connection.repository, input });
      if (submissionRef.current?.fingerprint !== fingerprint) submissionRef.current = { fingerprint, id: `training_plan_${crypto.randomUUID()}`, timestamp: new Date().toISOString() };
      const submission = submissionRef.current;
      const file = await writeTrainingPlan(adapter, connection.ownerId, { ...input, ...submission });
      if (adapterRef.current !== adapter || requestRef.current !== request) return false;
      submissionRef.current = null;
      setFiles(previous => [...previous.filter(item => item.record.id !== file.record.id), file]);
      return true;
    } catch (cause) {
      if (adapterRef.current === adapter && requestRef.current === request) setError(trainingPlanError(cause));
      return false;
    } finally {
      if (operationRef.current === operation) { operationRef.current = null; setSaving(false); }
    }
  }
  return { files: connection && loadedScope === scope ? files : [], loading, ready: ready && loadedScope === scope && scope !== null, saving, error, clear, load,
    save: (data: TrainingPlanData, current?: SyncedTrainingPlan) => mutate({ kind: "save", data, current }),
    remove: (current: SyncedTrainingPlan) => mutate({ kind: "delete", current }),
    restore: (current: SyncedTrainingPlan) => mutate({ kind: "restore", current }),
  };
}

function trainingPlanError(cause: unknown) {
  if (cause instanceof GitHubDataError && cause.code === "GITHUB_SYNC_CONFLICT") return "训练计划已在其他设备更新，未覆盖。请刷新核对后重新打开编辑；当前输入已保留。";
  if (cause instanceof Error && (cause.message === "INVALID_TRAINING_PLAN" || cause.message === "UNSUPPORTED_OR_INVALID_RECORD" || cause instanceof SyntaxError)) return "训练计划内容或记录无效，未保存。";
  return friendlyError(cause);
}
