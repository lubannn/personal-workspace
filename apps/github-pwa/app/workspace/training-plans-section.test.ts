import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createWorkspaceRecord } from "../../../../src/lib/github-data/protocol";
import { createTrainingPlanData, type TrainingPlanKind, type TrainingPlanStatus } from "../../../../src/lib/github-data/training-plans";
import type { SyncedTrainingPlan } from "../../../../src/lib/github-data/training-plan-sync";
import { TrainingPlansSection, trainingPlanPreview } from "./training-plans-section";

function fixture(id: string, kind: TrainingPlanKind, status: TrainingPlanStatus = "active", deleted = false): SyncedTrainingPlan {
  const timestamp = "2026-01-01T00:00:00Z";
  const record = createWorkspaceRecord({ entityType: "training_plan", id, ownerId: "synthetic",
    data: createTrainingPlanData({ title: id, kind, status, priority: "high", target_date: "2027-01-01",
      body: "训练摘要。更多说明不应出现在预览。\n完整说明保留在详情。\n<script>unsafe</script>" }), timestamp });
  return { record: { ...record, deleted_at: deleted ? timestamp : null }, path: `data/training-plans/${id}.json`, blobSha: "synthetic" };
}

function render(overrides: Partial<ComponentProps<typeof TrainingPlansSection>> = {}) {
  return renderToStaticMarkup(createElement(TrainingPlansSection, {
    connection: { repository: "example/data", ownerId: "synthetic", ownerLogin: "example", timezone: "Asia/Shanghai" },
    online: true, files: [fixture("goal-a", "goal"), fixture("goal-b", "goal", "planned"), fixture("week", "weekly"), fixture("strength", "strength"), fixture("trash", "goal", "active", true)],
    loading: false, ready: true, saving: false, error: "", onRefresh: () => {}, onSave: async () => true, onDelete: async () => true, onRestore: async () => true, ...overrides,
  }));
}

describe("training plan overview", () => {
  it("shows the three categories in a single top navigation before any plan detail", () => {
    const html = render();
    expect(html).toContain('aria-label="查看训练类别"');
    expect(html).toMatch(/aria-pressed="true">全部<span>4<\/span>/);
    expect(html).toMatch(/运动目标<span>2<\/span>/);
    expect(html).toMatch(/每周安排<span>1<\/span>/);
    expect(html).toMatch(/专项动作<span>1<\/span>/);
    expect(html.indexOf("专项动作<span>")).toBeLessThan(html.indexOf("查看详情 goal-a"));
    expect(html).toContain("查看详情 week");
    expect(html).toContain("查看详情 strength");
    expect(html).toContain("2027-01-01");
    expect(html).toContain("进行中");
    expect(html).toContain("待开始");
    expect(html).not.toContain("查看详情 trash");
    expect(html).toContain("恢复 trash");
  });

  it("renders only a short exact excerpt on first open and no detail dialog or script", () => {
    const html = render();
    expect(html).toContain("训练摘要。");
    expect(html).not.toContain("更多说明不应出现在预览");
    expect(html).not.toContain("完整说明保留在详情");
    expect(html).not.toContain("<dialog");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("编辑 goal-a");
  });

  it("preserves previews for offline reads without enabling new plan or refresh", () => {
    const html = render({ online: false });
    expect(html).toContain("查看详情 goal-a");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>刷新<\/button>/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="新增运动目标"/);
    expect(render({ connection: null, ready: false })).not.toContain("goal-a");
  });

  it("uses bounded Unicode excerpts, preserving original words and ignoring blank lines", () => {
    expect(trainingPlanPreview("\n\n  一句话。后来内容\n下一段")).toBe("一句话。");
    expect(trainingPlanPreview("首行\r\n第二行")).toBe("首行");
    const body = "🏃".repeat(71) + "\n原始正文";
    expect(trainingPlanPreview(body)).toBe("🏃".repeat(70) + "…");
    expect(trainingPlanPreview(body)).not.toContain("原始正文");
  });
});
