import { describe, expect, it } from "vitest";
import { GitHubContentsAdapter } from "./github-contents";
import { readTrainingPlans, writeTrainingPlan } from "./training-plan-sync";
import { createWorkspaceRecord, serializeRecord } from "./protocol";
import { createTrainingPlanData, TRAINING_PLAN_BODY_MAX, parseTrainingPlanRecord } from "./training-plans";
import { buildPortableWorkspaceExport, inspectPortableWorkspaceExport } from "./portable-export";
import { createPortableRestorePlan } from "./portable-restore";
import { dryRunPortableWorkspaceMigrations } from "./schema-migrations";

function cloud() {
  const files = new Map<string, { text: string; sha: string }>();
  const requests: string[] = [];
  let revision = 0;
  let failure: "before" | "after" | null = null;
  let mismatch = false;
  const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
  const fetcher: typeof fetch = async (url, init) => {
    const path = String(url).split("/contents/")[1]?.split("?")[0];
    requests.push(`${init?.method ?? "GET"} ${path}`);
    if (init?.method === "PUT") {
      if (failure === "before") { failure = null; throw new TypeError("synthetic network failure"); }
      const body = JSON.parse(String(init.body));
      const old = files.get(path);
      if ((old && old.sha !== body.sha) || (!old && body.sha)) return response({}, 409);
      const sha = `sha-${++revision}`;
      files.set(path, { text: Buffer.from(body.content, "base64").toString("utf8"), sha });
      if (failure === "after") { failure = null; throw new TypeError("synthetic lost response"); }
      return response({ content: { path, sha }, commit: { sha: `commit-${revision}` } });
    }
    if (path === "data/training-plans") {
      if (!files.size) return response({}, 404);
      return response([...files].map(([path, file]) => ({ type: "file", name: path.split("/").at(-1), path, sha: mismatch ? "stale-sha" : file.sha, size: Buffer.byteLength(file.text) })));
    }
    const file = files.get(path);
    return file ? response({ type: "file", path, sha: file.sha, size: Buffer.byteLength(file.text), encoding: "base64", content: Buffer.from(file.text).toString("base64") }) : response({}, 404);
  };
  const adapter = () => new GitHubContentsAdapter({ owner: "example", repository: "synthetic-data", branch: "main", token: "fake-token" }, fetcher);
  return { adapter, files, requests, fail: (mode: typeof failure) => { failure = mode; }, mismatch: () => { mismatch = true; } };
}

const body = "先完成最重要的一件事。\n  留出时间休息。\n<script>alert('test')</script>";
const planData = (body: string) => ({ title: "测试计划", kind: "goal" as const, status: "active" as const, priority: "medium" as const, target_date: null, body });
const ownerId = "test_owner";
const timestamp = "2026-10-08T01:00:00.000Z";

describe("training plans and private Git persistence", () => {
  it("creates, edits, soft deletes and restores across new adapters without browsing writes", async () => {
    const remote = cloud(), adapter = remote.adapter();
    expect(await readTrainingPlans(adapter, ownerId)).toEqual([]);
    const created = await writeTrainingPlan(adapter, ownerId, { kind: "save", data: planData(body), id: "training_plan_a", timestamp });
    const edited = await writeTrainingPlan(adapter, ownerId, { kind: "save", data: planData("更新\n多行内容"), current: created, timestamp });
    expect(edited.record).toMatchObject({ version: 2, data: { body: "更新\n多行内容" } });
    const deleted = await writeTrainingPlan(adapter, ownerId, { kind: "delete", current: edited, timestamp });
    expect((await readTrainingPlans(remote.adapter(), ownerId))[0].record.deleted_at).toBe(timestamp);
    await writeTrainingPlan(adapter, ownerId, { kind: "restore", current: deleted, timestamp });
    const writesBeforeRead = remote.requests.filter(r => r.startsWith("PUT")).length;
    const [refreshed] = await readTrainingPlans(remote.adapter(), ownerId);
    expect(refreshed.record).toMatchObject({ version: 4, deleted_at: null, data: edited.record.data });
    expect(remote.requests.filter(r => r.startsWith("PUT"))).toHaveLength(writesBeforeRead);
    expect(remote.requests.every(r => r.includes("data/training-plans"))).toBe(true);
  });

  it("blocks stale edit/delete/restore instead of overwriting another device", async () => {
    const remote = cloud(), adapter = remote.adapter();
    const original = await writeTrainingPlan(adapter, ownerId, { kind: "save", data: planData(body), id: "training_plan_a", timestamp });
    const edited = await writeTrainingPlan(remote.adapter(), ownerId, { kind: "save", data: planData("其他设备"), current: original, timestamp });
    for (const input of [ { kind: "save" as const, data: planData("本机草稿"), current: original }, { kind: "delete" as const, current: original } ]) {
      await expect(writeTrainingPlan(adapter, ownerId, input)).rejects.toMatchObject({ code: "GITHUB_SYNC_CONFLICT" });
    }
    const deleted = await writeTrainingPlan(adapter, ownerId, { kind: "delete", current: edited, timestamp });
    const restored = await writeTrainingPlan(remote.adapter(), ownerId, { kind: "restore", current: deleted, timestamp });
    await expect(writeTrainingPlan(adapter, ownerId, { kind: "restore", current: deleted })).rejects.toMatchObject({ code: "GITHUB_SYNC_CONFLICT" });
    expect((await readTrainingPlans(adapter, ownerId))[0]).toEqual(restored);
  });

  it("retains an exact submission identity for duplicate and failed create retries", async () => {
    const remote = cloud(), adapter = remote.adapter();
    const input = { kind: "save" as const, data: planData(body), id: "training_plan_retry", timestamp };
    remote.fail("before");
    await expect(writeTrainingPlan(adapter, ownerId, input)).rejects.toThrow();
    expect(remote.files.size).toBe(0);
    const created = await writeTrainingPlan(adapter, ownerId, input);
    expect(await writeTrainingPlan(adapter, ownerId, input)).toEqual(created);
    expect(remote.files.size).toBe(1);
    expect(created.record.version).toBe(1);
  });

  it("acknowledges lost responses only when exact remote text matches", async () => {
    const remote = cloud(), adapter = remote.adapter();
    remote.fail("after");
    const created = await writeTrainingPlan(adapter, ownerId, { kind: "save", data: planData(body), id: "training_plan_lost", timestamp });
    remote.fail("after");
    const edited = await writeTrainingPlan(adapter, ownerId, { kind: "save", data: planData("新内容"), current: created, timestamp });
    expect(edited.record.version).toBe(2);
    expect(remote.files.size).toBe(1);
    await expect(writeTrainingPlan(adapter, ownerId, { kind: "save", data: planData("不同内容"), id: "training_plan_lost", timestamp })).rejects.toMatchObject({ code: "GITHUB_SYNC_CONFLICT" });
  });

  it("fails corrupt/foreign/moved/version-mismatched snapshots and rejects bad writes", async () => {
    const remote = cloud(), adapter = remote.adapter();
    const current = await writeTrainingPlan(adapter, ownerId, { kind: "save", data: planData(body), id: "training_plan_a" });
    await expect(readTrainingPlans(adapter, "another_owner")).rejects.toThrow();
    await expect(writeTrainingPlan(adapter, "another_owner", { kind: "delete", current })).rejects.toThrow();
    await expect(writeTrainingPlan(adapter, ownerId, { kind: "delete", current: { ...current, path: "data/training-plans/wrong.json" } })).rejects.toThrow();
    remote.mismatch();
    await expect(readTrainingPlans(adapter, ownerId)).rejects.toThrow("TRAINING_PLAN_SNAPSHOT_CHANGED");
    remote.files.set(current.path, { text: "{}", sha: "bad-sha" });
    await expect(readTrainingPlans(adapter, ownerId)).rejects.toThrow();
    const requests = remote.requests.length;
    for (const invalid of ["", " \n ", "长".repeat(TRAINING_PLAN_BODY_MAX + 1)]) await expect(writeTrainingPlan(adapter, ownerId, { kind: "save", data: planData(invalid) })).rejects.toThrow("INVALID_TRAINING_PLAN");
    expect(remote.requests).toHaveLength(requests);
  });

  it("keeps plain text, line breaks, short/long content and rejects invalid schemas", () => {
    for (const content of ["短", body, "长".repeat(TRAINING_PLAN_BODY_MAX)]) {
      const record = createWorkspaceRecord({ entityType: "training_plan", id: "training_plan_a", ownerId, data: createTrainingPlanData(planData(content)), timestamp });
      expect(parseTrainingPlanRecord(serializeRecord(record)).data.body).toBe(content);
      for (const override of [{ schema_version: 2 }, { version: 1.5 }, { deleted_at: undefined }, { created_at: "invalid" }, { entity_type: "capture" }, { data: { body: 1 } }]) expect(() => parseTrainingPlanRecord(JSON.stringify({ ...record, ...override }))).toThrow();
    }
  });
});

function stored(path: string, text: string) { return { path, text, blobSha: "a".repeat(40), sizeBytes: Buffer.byteLength(text) }; }
async function exportedTrainingPlans() {
  const remote = cloud(), adapter = remote.adapter();
  const active = await writeTrainingPlan(adapter, ownerId, { kind: "save", data: planData(body), id: "training_plan_active", timestamp });
  const trash = await writeTrainingPlan(adapter, ownerId, { kind: "save", data: planData("可恢复的训练计划"), id: "training_plan_trash", timestamp });
  const deleted = await writeTrainingPlan(adapter, ownerId, { kind: "delete", current: trash, timestamp });
  return buildPortableWorkspaceExport({ repository: "example/synthetic-data", branch: "main", generatedAt: timestamp,
    workspaceFile: stored("workspace.json", JSON.stringify({ schema_version: 1, workspace_id: "test_workspace", owner_id: ownerId, owner_login: "example", locale: "zh-CN", timezone: "Asia/Shanghai" })), captureFiles: [],
    trainingPlanFiles: [stored(active.path, serializeRecord(active.record)), stored(deleted.path, serializeRecord(deleted.record))],
  });
}

describe("portable training plan export and restore", () => {
  it("exports active and trashed training plans, verifies checksums and plans guarded restore", async () => {
    const exported = await exportedTrainingPlans();
    expect(exported.manifest.counts.training_plans).toBe(2);
    expect(exported.manifest.scope.modules).toContain("training_plans");
    expect(await inspectPortableWorkspaceExport(exported)).toMatchObject({ valid: true, counts: { trainingPlans: 2 } });
    expect(await dryRunPortableWorkspaceMigrations(exported)).toMatchObject({ valid: true, counts: { current: 3, blocked: 0 } });
    const plan = await createPortableRestorePlan(exported, {
      repository: { fullName: "example/synthetic-restore", private: true, visibility: "private", defaultBranch: "main" },
      branch: { branch: "main", headCommitSha: "b".repeat(40), rootTreeSha: "c".repeat(40) }, rootEntries: [],
    });
    expect(plan).toMatchObject({ ready: true, counts: { trainingPlans: 2 }, expectedHeadCommitSha: "b".repeat(40) });
    expect(plan.files.filter(f => f.path.startsWith("data/training-plans/"))).toHaveLength(2);
    exported.files[1].content += " ";
    expect((await inspectPortableWorkspaceExport(exported)).errors.some(e => e.code === "FILE_HASH_MISMATCH")).toBe(true);
  });

  it("accepts older exports without training plans and catches manifest count mismatches", async () => {
    const exported = await exportedTrainingPlans();
    exported.manifest.counts.training_plans = 1;
    expect((await inspectPortableWorkspaceExport(exported)).errors.map(e => e.code)).toContain("TRAINING_PLAN_COUNT_MISMATCH");
    exported.files = exported.files.filter(f => !f.path.startsWith("data/training-plans/"));
    exported.manifest.files = exported.manifest.files.filter(f => !f.path.startsWith("data/training-plans/"));
    exported.manifest.counts.files = 1;
    delete exported.manifest.counts.training_plans;
    exported.manifest.scope.modules = exported.manifest.scope.modules.filter(m => m !== "training_plans");
    expect(await inspectPortableWorkspaceExport(exported)).toMatchObject({ valid: true, counts: { trainingPlans: 0 } });
  });
});

describe("training plan fields", () => {
  it("accepts all plan groups, dates and statuses; retains intact multiline text", () => {
    for (const kind of ["goal", "weekly", "strength"]) {
      const plan = createTrainingPlanData({ ...planData(body), kind, target_date: "2028-02-29" });
      expect(plan).toMatchObject({ kind, target_date: "2028-02-29", body });
    }
    expect(createTrainingPlanData(planData("x".repeat(16_000))).body).toHaveLength(16_000);
  });
  it("rejects invalid date, title, priority, status and group", () => {
    for (const fields of [
      { title: "" }, { title: "a".repeat(121) }, { kind: "other" }, { status: "unknown" },
      { priority: "top" }, { target_date: undefined }, { target_date: "2027-02-29" },
      { target_date: "2027-13-01" }, { target_date: "2027-1-01" },
    ]) expect(() => createTrainingPlanData({ ...planData(body), ...fields })).toThrow("INVALID_TRAINING_PLAN");
  });
});
