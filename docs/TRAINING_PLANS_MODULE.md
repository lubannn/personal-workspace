# 训练计划

「训练」与健康等主导航平级；按运动目标、共用每周安排和专项动作三个类别分组。
支持新增、编辑、软删除、回收站恢复和刷新。运动目标可以设定状态、优先级以及可选的目标日期。
计划正文保留纯文本换行，标题最长 120 个字符，正文最长 16,000 个字符。
计划独立于健康运动记录；不自动安排日期、不写入 COROS、不根据计划估算负荷或生成训练记录。

## 存储与兼容

- 沿用 schema_version 1 的 WorkspaceRecord，entity_type 为 `training_plan`，路径 `data/training-plans/<id>.json`。
- data：title（非空字符串）、kind（goal / weekly / strength）、status（active / planned / completed / paused）、priority（high / medium / low）、target_date（有效 YYYY-MM-DD 或 null）、body（非空字符串）。
- 复用经过 Private 检查的 GitHubContentsAdapter。只在访问训练页时读取，旧仓库缺少目录时显示空状态，不自动创建数据。
- 所有者、路径及 SHA 核验；写入携带当前 blob SHA，冲突不覆盖，保留编辑内容；重复提交保持同一 ID、时间戳，响应丢失仅核对完全匹配的正文。
- 完整导出/恢复含当前和软删除的训练计划，旧备份缺少 training_plans count 仍可验证。退出清理连接内存内容，正文不会存入浏览器持久缓存。

## 验证

运行 pnpm typecheck、pnpm lint、pnpm test、pnpm build:github-pwa。训练计划单元测试使用合成 Git 数据，不连接真实私人数据。
