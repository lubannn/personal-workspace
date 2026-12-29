# Personal Workspace 数据模型设计

> 状态：Phase 0 概念/逻辑模型已批准  
> 版本：0.2  
> 最后更新：2026-08-25  
> 说明：本文件不等同于数据库迁移；字段类型与索引将在 Phase 1 技术设计中落定。

## 1. 建模原则

- 使用稳定、不暴露业务含义的 ID。
- single-user-first 但核心记录带 `owner_id`，为未来轻量多用户保留隔离边界。
- 时间戳使用 UTC，另存业务时区和本地日期语义。
- 核心实体支持乐观并发版本、软删除和审计。
- 外部原始数据、staging 数据与用户确认后的 canonical 数据分离。
- 多值与关系使用关联实体，不把核心查询依赖逗号字符串。
- JSON 仅用于真正可变的配置、原始快照或低查询需求扩展字段。
- Markdown、附件和导出都必须可由清单和哈希验证。

## 1.1 GitHub 文件持久化决策

逻辑实体保持不变，跨设备 canonical persistence 改为 GitHub 私有数据仓库中的开放文件。每个实体文件至少包含 `schema_version`、`id`、`owner_id`、`version`、时间戳和业务字段；Git blob SHA 作为远端乐观并发 token，不替代领域 `version`。

推荐根目录：

```text
workspace.json
data/<entity-type>/<id>.json
journal/<year>/<id>.md
attachments/<owner-id>/<id>/<original-file>
imports/<batch-id>/...
indexes/<projection>.json
trash/<entity-type>/<id>.json
```

索引文件是可重建 projection，不是唯一数据副本。SQLite 可保留为本地搜索缓存和旧版恢复输入，但不得与 GitHub 文件仓库同时作为可写主真源。

## 2. 通用字段约定

除非实体另有说明，核心实体包含：

| 字段 | 含义 |
|---|---|
| `id` | 全局稳定 ID，建议 UUID/ULID |
| `owner_id` | 数据所有者 |
| `created_at` / `updated_at` | UTC 时间戳 |
| `created_by` / `updated_by` | 用户、系统或集成身份 |
| `version` | 乐观锁版本 |
| `deleted_at` | 软删除时间，可为空 |
| `source_type` | manual、import、integration、derived、ai 等 |
| `source_ref` | 可为空的来源记录引用 |

敏感度建议枚举：`private`、`sensitive`、`shareable`。它描述数据处理级别，不直接等价于发布状态。

## 3. 身份、设置与设备

### User

- `id`, `display_name`, `locale`, `timezone`
- `status`, `created_at`, `updated_at`

### UserPreference

- `owner_id`, `key`, `value_json`, `schema_version`
- 唯一约束：`owner_id + key`

### DeviceSession

- `id`, `owner_id`, `device_label`, `platform`
- `session_fingerprint`, `last_seen_at`, `revoked_at`
- 不保存明文会话令牌。

### DashboardLayout

- `id`, `owner_id`, `name`, `is_default`
- `layout_version`, `breakpoint_config_json`
- GitHub canonical 实现使用 `config/dashboard-layout.json`，额外记录文档 `schema_version`、`version` 与 `updated_at`，写入使用 Git blob SHA 并发保护。

### DashboardWidget

- `id`, `layout_id`, `widget_type`
- `position_json`, `settings_json`, `visibility`
- `privacy_mode`, `enabled`

`widget_type` 使用注册表扩展；不存在的插件模块应保留配置并显示可恢复的占位状态。

首个 GitHub-backed 切片把 Widget 的顺序直接编码为数组顺序，并保存 `size`、`enabled`、`privacy_mode` 与可扩展 `settings`。移动端从同一顺序渲染单列，不维护第二份浏览器私有布局。

## 4. Capture、标签与附件

### Capture

- `id`, `owner_id`, `raw_text`, `captured_at`
- `suggested_type`, `confirmed_type`, `status`
- `target_entity_type`, `target_entity_id`
- `client_idempotency_key`

状态：`inbox`、`processing`、`converted`、`archived`、`failed`。

### Tag

- `id`, `owner_id`, `name`, `normalized_name`, `color`
- 唯一约束：`owner_id + normalized_name`

### EntityTag

- `tag_id`, `entity_type`, `entity_id`, `created_at`
- 唯一约束：`tag_id + entity_type + entity_id`

### Attachment

- `id`, `owner_id`, `storage_provider`, `storage_key`
- `original_filename`, `mime_type`, `size_bytes`, `sha256`
- `classification`, `scan_status`, `created_at`, `deleted_at`

### AttachmentLink

- `attachment_id`, `entity_type`, `entity_id`, `purpose`, `sort_order`

附件删除前需确认不存在有效引用；源导入文件适用更严格保留规则。

## 5. Task

### Task

GitHub-backed canonical 路径为 `data/tasks/<task_id>.json`。每个任务是独立开放 JSON 文件，使用通用记录 envelope；浏览器只保存当前页面状态，不使用 LocalStorage 持久化任务正文。

- `id`, `owner_id`, `title`
- `category_id`：工作、生活、人生是初始配置
- `project_id`，可为空
- `parent_task_id`，可为空
- `status`：inbox、todo、in_progress、blocked、done、cancelled、archived
- `priority`：none、low、medium、high、urgent
- `planned_start_at`, `planned_end_at`
- `due_at`, `due_timezone`, `is_due_date_only`
- `estimated_duration_minutes`, `actual_duration_minutes`
- `notes_markdown`
- `completed_at`, `cancelled_at`
- 通用字段

约束：

- `planned_end_at >= planned_start_at`。
- 完成状态应有 `completed_at`；离开完成状态时保留事件历史，但当前字段清空或重置需有明确规则。
- MVP UI 仅创建一层子任务，数据库禁止自引用和循环。
- 当前 `actual_duration_minutes` 是 Task 上的独立人工事实；Time Entry 单独汇总和展示，禁止自动回写或双算。若未来开放派生或覆盖，必须同时保存来源与覆盖原因。
- Phase 2A 首个切片只开放创建、今日/逾期聚合、完成和恢复；其余已定义字段保持可导出结构，后续按切片开放 UI。

### TaskCategory

- `id`, `owner_id`, `name`, `code`, `sort_order`, `is_system_default`, `archived_at`

### TimeEntry

- `id`, `owner_id`, `task_id`, `project_id`
- `local_date`, `timezone`, `started_at`, `ended_at`, `duration_minutes`
- `entry_method`, `notes_markdown`, `source_ref`

Phase 2 首个 Time Entry 切片保存到 `data/time-entries/<id>.json`，只开放 `entry_method = manual_duration`。用户明确选择 workspace 本地日期和分钟数；因为没有自动计时事实，`started_at` 与 `ended_at` 保持 `null`，禁止伪造时钟时间。记录冻结创建时 Task 的 `project_id`，但不改写 Task 的 `actual_duration_minutes`。支持带旧 blob SHA 的软删除与恢复，暂不开放编辑、运行中计时器或后台计时。

报告把 Task 上的人工实际耗时与 Time Entry 汇总分开显示，禁止双算。Time Entry 已进入周期事实、ReportDraft 快照、独立 CSV、portable export、inspection、隔离 restore 与 migration dry-run；inspection 要求引用的 Task 和可选 Project 同包存在。

## 6. Project 与报告

### Project

- `id`, `owner_id`, `name`, `description_markdown`
- `status`：planned、active、on_hold、completed、cancelled、archived
- `current_phase_id`, `start_date`, `target_date`, `completed_at`
- `progress_mode`：manual、tasks、milestones
- `manual_progress_percent`
- `visibility_classification`
- 通用字段

### ProjectPhase

- `id`, `project_id`, `name`, `description`, `sort_order`
- `started_at`, `completed_at`, `status`

Phase 2 的首个阶段切片把 `status` 保持为向前兼容的非空字符串，创建时写入 `active`；在阶段完成/取消规则正式定义前，不开放其他状态转换。创建阶段与设置 `Project.current_phase_id` 是两个独立、带 Git 历史的动作，避免一次非原子 Contents 写入伪装成完整成功。

### Milestone

- `id`, `project_id`, `title`, `description`
- `target_date`, `status`, `weight`, `completed_at`, `sort_order`

Milestone 使用 `open`、`completed`、`cancelled` 三种状态；只有 `completed` 必须带 `completed_at`，恢复为 `open` 或取消时清空当前完成时间。默认 `weight = 1`。当 Project 明确选择 `progress_mode = milestones` 时，进度按未删除、未取消里程碑的权重计算；既有项目默认继续使用 `tasks`，不会因创建里程碑自动切换口径。

### ProjectNote

- `id`, `project_id`, `title`, `body_markdown`, `note_date`
- 通用字段

ProjectNote 作为 `data/project-notes/<id>.json` 中的独立 canonical 记录保存，正文为开放 Markdown 字段；编辑沿用同路径 blob SHA 冲突保护与领域版本递增。首个切片开放创建、查看和编辑，不提供删除，避免形成无法从界面恢复的半套回收站。

### ProjectFileReference

- canonical 路径：`data/project-file-references/<id>.json`
- `project_id`, `title`, `source_url`, `purpose`, `sort_order`
- 可选附件元数据：`original_filename`, `mime_type`, `size_bytes`, `sha256`

首个切片只接受不含用户名或密码的 HTTPS 外部文件地址。引用是独立版本化 canonical 记录，Project 只通过 `project_id` 建立关系，不内嵌文件正文。开放导出、inspection、restore 与 migration dry run 包含引用记录，并校验其 Project 必须同包存在。

当前切片不上传、代理、缓存或复制外部文件，也不承诺 URL 长期可用；可选大小、MIME 和 SHA-256 是来源元数据，不等同于工作台已下载并重新验证文件。仓库内 `attachments/` 二进制保存需要单独设计 base64 导出、哈希复验、容量限制与原子恢复语义后再开放。

### ActivityEvent

- `id`, `owner_id`, `entity_type`, `entity_id`
- `event_type`, `occurred_at`, `actor_type`, `actor_id`
- `change_summary_json`, `source_ref`, `schema_version`

ActivityEvent 服务于时间线和报告事实；安全审计使用单独的 AuditEvent。

首个 Project Activity 切片把每条事件保存为 `data/activity-events/<id>.json` 中独立的 canonical 记录，并强制保持 `version = 1`、`deleted_at = null`，不提供编辑或删除入口。时间线只从这一版本上线后的用户操作开始追加，不根据 Git 历史回填旧事件；没有 ActivityEvent 不代表对应领域事实不存在。

当前 GitHub Contents 适配器不能把领域记录和 ActivityEvent 合并成同一原子写入，因此顺序固定为“先提交领域记录，再追加 ActivityEvent”。若第二步失败，页面明确提示主操作已成功但时间线缺失；领域记录和 Git 历史仍是事实权威。ActivityEvent 是产品时间线与报告素材，不承担安全审计职责。

### ReportDraft

- `id`, `owner_id`, `report_type`：weekly、monthly、custom
- `audience`：personal、manager
- `period_start`, `period_end`, `timezone`
- `scope_json`, `facts_snapshot_json`
- `content_markdown`, `generation_method`, `ai_run_id`
- `status`：draft、approved、exported、archived
- `created_at`, `updated_at`

保存事实快照，避免后续任务变化导致旧报告不可解释。

Phase 2 已把 `ReportDraft` 作为 `data/report-drafts/<id>.json` 中的 canonical v1 记录开放。正式 PWA 仍只在浏览器内根据当前 Task、Project、Milestone、ActivityEvent、CalendarEvent 和 TimeEntry 生成即时周/月事实预览；自然周为周一至周日，所有 instant 按 workspace IANA timezone 归属本地日期。只有用户明确点击“保存草稿”才会创建新记录，不自动写回、调用 AI 或发送。

首个保存切片采用 create-only 不可变语义：每次保存都生成新 ID 和新文件，不编辑或覆盖旧草稿。`facts_snapshot_json.sources` 固化每条来源事实的 entity type、ID、record version、标题、时间、项目、状态、数值及有界 details；摘要计数和耗时也一并固化。因此即使源记录后续变化，旧报告仍可解释。随机 ID 路径碰撞由 GitHub create-only PUT 拒绝；未来若开放编辑或生命周期变更，必须携带旧 blob SHA。

ReportDraft 已进入 collection 加载、开放 JSON export、inspection、隔离 restore 和 schema migration dry-run。当前 lifecycle 只接受 `status = draft`、`generation_method = deterministic`、`ai_run_id = null`；approved、exported、archived 和 AI 生成仍未开放。

## 7. Calendar

### Calendar

- `id`, `owner_id`, `name`, `color`, `timezone`
- `source_type`：internal、external
- `external_account_id`, `read_only`, `archived_at`

### CalendarEvent

- `id`, `calendar_id`, `owner_id`, `title`, `description_markdown`
- `event_type`：event、time_block、reminder
- `start_at`, `end_at`, `timezone`, `all_day`
- `local_start_date`, `local_end_date`
- `location`, `status`
- `linked_entity_type`, `linked_entity_id`
- `project_id`：可选的直接项目归属；稳定 Project ID 或 `null`
- `external_uid`, `external_etag`, `sync_status`
- `recurrence_rule`, `recurrence_timezone`
- `reminder_offsets_minutes`, `reminder_delivery`
- 通用字段

### Reminder

- `id`, `owner_id`, `entity_type`, `entity_id`
- `trigger_at` 或 `offset_minutes`
- `channel`, `status`, `sent_at`

重复事件的实例展开策略在 Phase 1 设计，必须避免无限物化。

内部 Calendar 首个切片使用保留的 `calendar_id = internal-default`，每条事件保存为 `data/calendar-events/<id>.json`。当前只开放单日、非重复、非全天且带明确起止时间的 `event` / `time_block`；时间同时保存 UTC instant、IANA timezone 和本地日期，避免跨设备把墙上时间误当成浏览器本地时区。

CalendarEvent 可以通过 `linked_entity_type = task` 和 `linked_entity_id` 引用 Task，但事件写入是独立 Git 提交，绝不改写 Task 的 DDL、状态或耗时。开放导出会验证引用的 Task 同包存在。日/周/月读取视图都从同一批 canonical 记录按本地日期范围派生，不另存 projection；现已开放带版本递增和旧 blob SHA 冲突保护的编辑、取消/恢复，以及保留原状态的软删除/恢复。

2026-10-22 项目／日程关联：日程创建与编辑可同时保留 `project_id` 和 Task 引用；项目页、日程筛选及报告共用 `calendarEventProjectId` 解析归属，每条日程只计入一次。直接 `project_id` 优先；显式 `null` 表示解除项目归属；旧 v1 记录缺少字段时，才从关联 Task 的 `project_id` 派生。旧数据不在读取时回写，编辑时保存用户确认的直接归属。Task 之后转移项目也不自动改写已经保存的直接日程归属；日程完成状态不影响项目任务进度。

这是 schema v1 的可选字段增补，无须全库迁移，`SCHEMA_MIGRATIONS` 保持追加规则且当前无新增步骤。collection loading 保留字段缺失状态；开放导出／inspection 校验直接项目引用同包存在；恢复计划逐字保留原文件。测试覆盖旧记录读取、新字段往返、显式解除、导出检查、迁移 dry-run 和恢复，不对正式数据执行批量写入。

报告可按项目筛选当前周期的任务、里程碑、日程、活动和耗时。日程 CSV 的 `project_id`、Markdown 来源引用和 ReportDraft 的 source snapshot 都保留解析后的项目归属；项目报告的 `scope_json.project_id` 记录筛选范围。旧 ReportDraft 缺少该字段仍可读取，已保存快照不因后续日程／待办变更而重算。

首个提醒切片把相对开始时间的分钟偏移保存在 CalendarEvent 的 `reminder_offsets_minutes`，允许 `0 / 5 / 10 / 15 / 30 / 60 / 1440`；`reminder_delivery = foreground_notification` 明确表示它不是后台送达承诺。旧 v1 记录缺少这两个字段时按“无提醒 + 前台通知”读取，避免改写既有 Git 历史。触发时刻始终从已保存的 UTC `start_at` 减去偏移计算，编辑日程会随事件版本一起重算。

前台提醒只在页面运行或从挂起恢复后五分钟宽限窗内尝试，并在当前页面内按 `event id + version + offset` 去重。通知权限只能由用户手势申请；拒绝、API 不支持、Service Worker 失败和错过后台时机都必须显式呈现，不能伪称已送达。永久删除、后台 Web Push、重复、全天事件和外部同步在各自规则完成前不开放。

## 8. Journal 与 Obsidian

### JournalEntry

- `id`, `owner_id`, `journal_date`, `timezone`
- `title`, `body_markdown`, `mood`, `weather`
- `entry_kind`：daily、fragment、legacy
- `first_entry_at`, `last_entry_at`
- `sensitivity`, `current_revision_id`
- `obsidian_document_id`, `sync_status`
- 通用字段

Phase 3A Journal Core 把记录保存到 `data/journal-entries/<id>.json`。当前 `entry_kind = daily`、`sensitivity = restricted`，同一 workspace 本地日期允许多篇独立记录；创建、版本化编辑、软删除与恢复均直接写入 Private GitHub，编辑和生命周期更新携带旧 blob SHA。portable inspection 允许同日多篇，但仍校验每篇 ID 唯一。

首版以 Private canonical JSON 为唯一真源。`obsidian_document_id = null`、`current_revision_id = null`、`sync_status = not_configured` 明确表示尚未连接 Vault；浏览器 Markdown 下载只是带 canonical ID、日期、时区和版本的派生导出。Dashboard 仅展示最近日记的有界纯文本摘要。JournalEntry 已进入 export、manifest、inspection、隔离 restore 和 migration dry run。

`first_entry_at` 保存首次提交发生的真实 instant，列表按记录时区显示到秒；`last_entry_at` 随修订更新；`journal_date` 是用户选择的本地日期，编辑不移动日期或首次提交时间。日常表单只填写日期与正文，旧记录的标题、心情、天气元数据仍保留。JournalSegment/JournalRevision 的 canonical 解析、collection loading、portability 与原子事务引擎已实现，Journal UI 已启用 body-mode Revision 原子创建/编辑。不可变、原子推进和可逆 Markdown 契约见 `PHASE_3_JOURNAL_REVISIONS.md`，既有记录不会在只读加载时迁移。

### JournalSegment

- `id`, `journal_entry_id`, `local_time`, `occurred_at`
- `body_markdown`, `sort_order`, `source_ref`

它允许保留旧日记中同一天的多个时间片段。Segment 是 create-only 快照；`source_ref.source_type` 接受 `legacy_word` 或 `legacy_text`，仅保存稳定导入批次与源定位，不保存绝对路径。新日记可以只用 `body_markdown`，也可使用 segments；确定性 codec 使用版本化 marker、规范化顺序和正文 marker 转义保证 round trip。

canonical 文件位于 `data/journal-segments/<id>.json`。记录固定 `version = 1` 且不可软删除；同一 JournalEntry 的 `sort_order` 必须唯一，portable inspection 会拒绝父记录缺失、孤立 Segment 和跨日记引用。

### JournalRevision

- `id`, `journal_entry_id`, `revision_number`
- `content_mode`, `body_markdown`, `segment_ids`, `content_sha256`
- `created_at`, `created_by`, `change_reason`

Revision 是 create-only 内容快照。`change_reason` 使用受控枚举；`body_markdown` 永远保存完整物化正文，使旧读取、列表搜索和导出无需 fan-out。事务引擎会在单个 Git commit 中 create-only 写入新 Revision，并以旧 HEAD、旧 blob SHA 和旧 revision 为前置条件原子推进 JournalEntry 的 `current_revision_id`；冲突时不推进 branch ref，已创建但不可达的 Git 对象不构成可见半套状态。新记录从 revision 1 开始；旧 `current_revision_id = null` 记录第一次正文编辑会在同一 commit 中先建立旧正文 baseline，再创建新 revision。仅修改标题、心情或天气时不制造内容 revision。

canonical 文件位于 `data/journal-revisions/<id>.json`。记录固定 `version = 1` 且不可软删除；portable inspection 校验正文 SHA-256、同父 revision number 唯一、Segment 顺序/归属/物化结果，以及 JournalEntry 必须指向自己的最高 revision 并保存相同物化正文。

### JournalImportCheckpoint

- `id`, `checkpoint_version`, `checkpoint_kind`
- `import_batch_id`, `dry_run_id`, `source_sha256`, `correction_set_sha256`
- `expected_parent_commit_sha`, `plan_sha256`, `committed_at`
- `items[]`：日期、Entry/Revision/Segment ID 与内容 SHA-256
- `planned_files[]`：同一原子提交中业务文件的路径与 SHA-256

canonical 文件位于 `data/journal-import-checkpoints/<id>.json`，固定 `version = 1`、不可编辑且不可软删除。Checkpoint 与本批 JournalEntry/JournalRevision/JournalSegment 在同一个 Git commit 中创建，记录精确 parent HEAD 和计划身份；它不保存包含自身的 resulting commit SHA，避免 commit 内容与 commit SHA 互相引用。实际 commit SHA 由写入结果返回，并可从包含此 checkpoint 的 Git 历史定位。portable inspection 会校验 owner、路径、引用实体、日期、Revision hash、Segment 来源批次和 planned file 集合；导出、隔离恢复与 migration dry run 均包含该实体。

### ObsidianDocument

- `id`, `owner_id`, `vault_id`, `relative_path`
- `frontmatter_schema_version`, `last_workspace_hash`
- `last_vault_hash`, `last_synced_at`, `sync_direction`
- 唯一约束：`vault_id + normalized relative_path`

### SyncConflict

- `id`, `owner_id`, `resource_type`, `resource_id`
- `base_hash`, `workspace_hash`, `external_hash`
- `workspace_snapshot_ref`, `external_snapshot_ref`
- `status`, `resolution`, `resolved_at`

## 9. Learning

### LearningArea

- `id`, `owner_id`, `name`, `description`
- `area_type`, `icon`, `color`, `status`, `settings_json`
- 通用字段

LearningArea v1 的 `settings_json.learning_plan` 可选，保存当前目标 `goal`、下一步 `next_step`、参考链接 `resource_url`，以及可选的模板规划 `roadmap`（`version = 1`、`source = template`）。roadmap 保存模板、水平、每周分钟预算、起步周周一日期、四个阶段和周行动。模板在浏览器本地生成，经用户调整并保存后才写入 canonical；旧记录无此配置时按空计划展示，其他 settings 与原说明保留。既有独立 Goal、Activity、Resource 保持原生命周期与父引用保护，通过“目标、练习与资料”入口管理。

### LearningGoal

- `id`, `learning_area_id`, `title`, `description`
- `target_date`（date-only，可空）、`status`：`active`、`completed`、`archived`
- `success_criteria_markdown`、`learning_goal_version = 1` 与通用 envelope 字段

canonical 文件位于 `data/learning-goals/<id>.json`。Goal 必须引用同一 portable package 中可解析且 owner 一致的 LearningArea；创建时 UI 只允许引用未删除且 `status = active` 的 Area，并在固定 HEAD 快照上复核引用后以单个 Git commit 写入。编辑不改变 `learning_area_id`。Area 暂停、归档或软删除不会级联删除 Goal；Goal 仍保留并展示，但在 Area 恢复为 active 前只读。portable inspection 对缺失或无效 Area 引用 fail closed，对已暂停、归档或软删除的 Area 引用给出只读 warning。

### LearningActivity

- `id`, `learning_area_id`（必填）、`goal_id`（可空）
- `activity_type`（可配置 slug）、`title`、`occurred_at`（ISO instant）、`duration_minutes`（1–10080）
- `quantity` 与 `unit`（必须同时为空或同时有效）、`notes_markdown`
- `linked_task_id`、`source_ref`（均可空）、`learning_activity_version = 1` 与通用 envelope 字段

canonical 文件位于 `data/learning-activities/<id>.json`。v1 只支持用户手工记录，不抓取或上传来源正文。Activity 必须引用同一 portable package 中可解析且 owner 一致的 LearningArea；可选 Goal 必须存在、owner 一致且属于同一 Area。创建时 UI 只允许未删除且 `status = active` 的 Area，以及该 Area 下未删除、非归档的 Goal，并在固定 HEAD 快照上复核所有引用后以单个 Git commit 写入。编辑不改变 Area/Goal 引用。Area 或 Goal 失效不会级联删除历史 Activity；记录仍展示，但在引用恢复前只读。portable inspection 对缺失、跨 owner 或跨 Area 引用 fail closed，对不可管理的父级给出只读 warning。

### LearningResource

- `id`, `learning_area_id`（必填）、`title`、`resource_type`（可配置 slug）、`url`（绝对 `http/https` URL）
- `notes_markdown`、`status`（`active`、`completed` 或 `archived`）、`learning_resource_version = 1` 与通用 envelope 字段

canonical 文件位于 `data/learning-resources/<id>.json`。v1 仅保存用户输入的资源元数据和网页引用，不抓取、代理、缓存或上传外部文件正文。Resource 必须引用同一 portable package 中可解析且 owner 一致的 LearningArea。创建时 UI 只允许未删除且 `status = active` 的 Area，并在固定 HEAD 快照复核引用后以单个 Git commit 写入；编辑不改变 Area 引用。Area 暂停、归档或删除不会级联删除历史 Resource，记录保留但在 Area 恢复前只读。portable inspection 对缺失或跨 owner 引用 fail closed，对不可管理的 Area 给出只读 warning。

领域特有字段放入版本化 `details_json` 前，应先确认其查询和报告需求；常用字段应提升为正式列或子实体。

## 10. Habit

### Habit

- `id`, `owner_id`, `name`, `description`
- `schedule_json`, `timezone`
- `tracking_type`：boolean、count、duration、threshold
- `target_json`, `automation_mode`
- `status`, `start_date`, `end_date`

### HabitRule

- `id`, `habit_id`, `rule_type`, `rule_version`
- `config_json`, `active_from`, `active_to`, `enabled`

睡眠辅助规则 v1 使用 `sleep_start_before` 或 `wake_before`，配置中保存 `threshold_local_time` 与 IANA `timezone`。规则与 Habit 在同一个 Git commit 中创建；规则读取已人工确认的 v1 或来源已验证的自动 v2 `SleepSession`，且分类必须为 `main_sleep`。入睡规则归属睡眠开始日，起床规则归属睡眠结束日。自动同步不直接写入 Habit CheckIn，仍通过既有待确认建议流程。

### HabitCheckIn

- `id`, `habit_id`, `local_date`, `timezone`
- `status`：completed、missed、skipped、unknown
- `value_json`, `entry_method`：manual、automatic、corrected
- `evidence_type`, `evidence_id`
- `rule_id`, `rule_version`, `evaluated_at`
- `confirmed_at`, `correction_reason`
- 唯一约束通常为 `habit_id + local_date`，多次型习惯可改用独立 occurrence。

规则计算只生成可解释的待确认建议，不会自行写入。用户点击确认后，CheckIn 记录判定结果、观察时间、阈值、SleepSession 证据 ID 和规则版本；后续人工更正必须保留这些来源并记录原因。

睡眠相关习惯按规则选择 `local_date`：入睡规则使用睡眠开始日，起床规则使用睡眠结束日；UI 用明确日期展示判定，内部同时记录 sleep session 的精确开始和结束时间。

## 11. Health 与外部数据

### IntegrationAccount

- `id`, `owner_id`, `provider`, `display_name`, `status`
- `scopes_json`, `token_secret_ref`, `connected_at`, `last_sync_at`
- 令牌只保存密钥管理系统引用，不保存到普通配置或日志。

### ExternalRawRecord

- `id`, `integration_account_id`, `record_type`
- `external_record_id`, `source_created_at`, `fetched_at`
- `payload_encrypted_ref`, `payload_sha256`, `schema_version`
- 唯一约束：`integration_account_id + record_type + external_record_id + source version/hash`

### HealthStagingRecord

- `id`, `owner_id`, `raw_record_id`, `health_type`
- `normalized_json`, `classifier_version`, `classification`
- `confidence`, `status`：pending、confirmed、rejected、superseded
- `diagnostics_json`, `reviewed_at`

当前 GitHub canonical v1 已实现手工指标与手工睡眠 adapter：文件位于 `data/health-staging-records/`，创建时固定为 `pending`。来源标签、规范化内容、人工睡眠分类和每次更正都进入 Git 版本；`confirmed` 必须同时记录 `canonical_record_id`，`rejected` 必须记录原因。确认操作通过单个 Git commit 同时更新暂存记录并创建匹配类型的 `HealthMetric` 或 `SleepSession`，避免只完成一半。

COROS FIT/TCX 的 `health_type = workout` 已注册为正式 Health staging 变体：parser、collection loading、portable export/inspection/restore/migration 与暂存审核 UI 均接受该 envelope。ID 固定为 `coros_workout_<import_key>`，写入语义为 create-only，只保存来源 SHA-256、格式、parser/mapping version、batch identity、Workout 摘要和必要诊断；原始文件、文件名、GPS 坐标、轨迹点序列、FIT developer fields 与 TCX extensions 默认丢弃。预检仍为本地只读；用户另行执行暂存操作、核对目标路径并当次确认后，才会把 pending 摘要写入 Private 仓库。已存在的 Workout staging 可查看、拒绝或逐条确认，但不能更正来源内容；确认必须与正式 Workout 创建共享同一个 Git commit。

### SleepSession

- `id`, `owner_id`, `start_at`, `end_at`, `timezone`
- `session_type`：main_sleep、nap、unknown
- `duration_minutes`, `sleep_metrics_json`
- `confirmation_status`, `staging_record_id`
- `user_adjusted`, `adjustment_reason`

v1 文件位于 `data/sleep-sessions/`，只接受最长 36 小时且结束晚于开始的记录。`local_date` 固定使用睡眠开始日；夜间睡眠、小睡和未确定都必须由用户在暂存区显式选择后确认。v1 正式记录必须反向指向匹配的已确认 `HealthStagingRecord`。自动 COROS 来源使用下述 v2，旧记录不重写。

### HealthMetric

- `id`, `owner_id`, `metric_type`
- `measured_at`, `local_date`, `timezone`
- `value`, `unit`, `aggregation_period`
- `confirmation_status`, `staging_record_id`

当前 v1 文件位于 `data/health-metrics/`，仅接受 `confirmation_status = confirmed`，并必须反向指向已确认的 `HealthStagingRecord`。暂存数据不会出现在此目录，也不会参与 Habit 派生。

### Workout

- `id`, `owner_id`, `activity_type`
- `start_at`, `end_at`, `timezone`, `duration_seconds`
- `distance`, `distance_unit`, `training_load`
- `metrics_json`, `confirmation_status`, `staging_record_id`
- `import_key`, `source_sha256`, `confirmed_at`, `workout_version`

v1 Canonical ID 固定为 `workout_<import_key>`；解析器会校验 ID、import key 与 staging 反向链接一致。

Workout 是独立 canonical entity：它有明确起止、运动类型、时长、距离和复合指标。`workout` 已注册到公共 EntityType，文件位于 `data/workouts/`。v1 文件导入反向指向已确认的 staging record；确认前在同一 Git HEAD 核对 staging 与目标路径，以单个非强制 Git commit 同时更新 staging 和创建 Workout。v1 portable 导出/检查/恢复继续要求双向链接及来源、摘要一致；工作台只展示匹配的 v1 记录。自动 COROS 来源使用下述 v2，不生成虚假的人工审核记录。

### 越野跑与徒步面板

按工作台时区将同日同类运动合并为一个运动日，保留场次数。越野跑使用 COROS 102，徒步使用 104 或未附运动代码的旧版 hike。沿用运动月历的来源校验，按运动时长计算配速和加权平均心率。缺少有效运动时长时，该日统一使用总时长。仅在当天全部有效运动都属于同一项目时采用完整日爬升。混合运动日需有该项目所有场次的独立爬升才能计入。

两个面板按需共用已认证的健康目录和缓存，不触发 COROS 同步。私有仓库可在 `data/coros-sync-index/trail-summaries.json` 单独保留经 COROS 活动详情核实的 `distance_m` 或 `elevation_gain_m`。此文件仅用于面板统计，须匹配所有者、运动 ID 和原运动文件的 blob SHA。原运动变化时旧摘要失效。该文件与其他派生索引一样不在便携导出范围内。普通新增记录直接使用每次同步后的运动和每日爬升。

### WorkoutNote

每次运动可关联一条个人备注。工作台在私有仓库的 `data/workout-notes/note_<workout_id>.json` 保存 `workout_note`，以稳定的运动 ID 关联同一所有者的记录。地点 `location` 和多行备注 `body` 至少填写一项，长度上限分别为 120 和 2,000 个 UTF-16 代码单元。备注不参与运动来源校验、去重或评级，也不回传给 COROS。

修改和删除都要核对旧文件版本。删除时清空地点和文字并设置 `deleted_at`，保留原运动记录。Git 历史仍保留以前的版本。重新添加备注沿用同一文件。工作台导出与恢复包含备注，并检查所属运动、所有者和文件路径。

### COROS 自动来源 v2

`SleepSession`、`Workout`、`HealthMetric` 保持各自目录和外层 `schema_version = 1` envelope，数据内分别使用 `sleep_session_version = 2`、`workout_version = 2`、`health_metric_version = 2`。解析器同时接受严格的旧 v1 与新 v2；不迁移或改写人工记录。

所有 v2 固定 `import_mode = automatic`、`review_status = validated`，并保存 `source`：

- `kind = coros_mcp`；`source_id` 为分域稳定来源标识。
- `source_sha256` 为规范化候选摘要的 SHA-256，不是包含完整私人数据的原始响应哈希。
- `mapping_version = 1`；`retrieved_at` 为此次取得并校验该候选的时间。

v2 禁止 `confirmation_status`、`staging_record_id`，也不记录虚构的 `user_adjusted`、`adjustment_reason` 或 `confirmed_at`。新记录由用户已授权的后台同步写入；相同来源标识及内容指纹重复读取为 no-op。睡眠和运动记录 ID 分别为 `coros_sleep_<sha256(source_id)>`、`coros_workout_<sha256(source_id)>`，ID 中不暴露原始来源标识。来源修订或与既有人工/文件记录重复时保留现有 canonical，并写入 `CorosSyncConflict`。

睡眠 v2 的 `duration_minutes` 始终表示起止窗口长度。`sleep_metrics_json` 含 `asleep_minutes`、`awake_minutes`、`score`、`wake_date`；数值缺失时使用 `null`，不根据模糊总计推算。`local_date` 仍是开始日以兼容旧语义；`wake_date` 必须与结束时刻的当地日期一致，健康页的日期统计和筛选按此醒来日。只接受已明确分类的 `main_sleep` 或 `nap`，分别保存每段时间。实际睡着/清醒时长不能超出窗口，评分范围为 0–100。

可选 `daily_sleep_minutes` 单独保存 COROS 明确返回的 `Daily Sleep` 每日总量（含小睡），只附于当天主睡眠，或仅有小睡时最早的小睡记录。它属于整日，不能按各段重复相加或分摊，也不受单段窗口长度限制；范围为 0–2160 分钟。旧字段、评分和起止时间完全相同且仅补充此前遗漏的每日总量时，后台批量读取对应记录、原位增加版本并在同一 Git commit 更新索引，不生成来源修订冲突。评分、时间段或已存在的每日总量发生变化仍进入原有冲突流程。

睡眠月历优先使用该每日总量，缺失时才合计已知的分段实睡时长。只有起止时段的旧记录显示时段合计并用 `†` 明确标注含清醒时间，不能计入实睡平均值；部分实睡时长用 `≥` 标记。无记录日期与未评分记录单独显示，不推算缺失时长或评分。月份切换只使用已经加载的记录，不触发历史数据重新同步。

用户明确授权的旧版小睡年份修复可附带 `date_correction`，含 `reason: coros_legacy_nap_year_1982` 与原始 `original_start_at`、`original_end_at`。仅当原始结束日期属于 1982 年、月日与 2025 年及之后的睡眠归属日相同，原始开始在同一当地日或前一日，且旧版小睡总时长标记、时刻、时区与时长均可核实时修正年份。跨午夜的小睡保留前一日开始的关系；原始时间保留，前端明确标注修正，小睡实际睡着、清醒与评分仍为未知。该证据参与来源指纹，导出、恢复与冲突候选均保留，不能用于任意日期改写。

运动 v2 继续使用现有摘要字段：`duration_seconds` 和 `metrics_json.elapsed_seconds` 保存起止 epoch 的差；COROS 报告的运动时长另保存到 `metrics_json.moving_seconds`。若显示时长因取整比 epoch 窗口多 1 秒，仅将 `moving_seconds` 限制到窗口长度，起止时刻不变；超过 1 秒仍拒绝该批次。距离缺失用 `null`，不视为 0；未提供的生理/运动指标用 `null`。不保留位置、GPS、原始响应或轨迹序列。自动 `HealthMetric` v2 数据格式已就绪；运行中同步哪些指标由已实现的映射器与配置决定，不能仅凭 schema 宣称该域历史已覆盖。

日健康与静息心率各自保存历史游标、近期请求序号、重试时间与有证据的日期。历史检查从明确配置的 `startDate` 连续推进，每次最多提交 28 个日期；90 日仅为评级参照窗口，不限制存储。COROS 两个接口仅接受距今 `days`，因此读取到达当前历史窗口所需的相对范围，核对响应标题中的请求日数，再只提交窗口内的规范化字段。请求过大、超时、未知格式或标题范围被缩短时不前移游标；接口没有可用分页参数，不能把被截断的响应当作全量。响应超过 512 KiB 或返回范围被缩短时为该来源保存阻塞状态，停止自动重复读取同一相对范围；其他来源继续，整体不能报告历史完成。核对并解决接口容量/范围后，暂停状态下显式提交 `/coros/history` 并指定 `retryBlockedSources` 中的来源才可清除该来源阻塞；普通保存范围不恢复受阻来源，同起点不会重置已完成游标。范围内的缺测或空窗口不会结束整个历史任务。

已检查区间与有证据日期分开记录。日健康中的步数、热量和运动分钟全部为零时，接口输出不足以证明设备有真实采样，保持缺测并记录待确认日期；单项零值在其他汇总有正值时仍保留。静息心率的 `No data` 与未返回日期均不补值。恢复接口只有当前值，保存实际同步日的观测，不为历史日期估算恢复。账号实际起始日期未核实时，只能说明检查过指定范围，不能根据首个空窗口、首条返回记录或最早已存记录宣称已抓完所有历史。

历史写入复用现有租约、账户与工作台校验、稳定来源 ID、Git HEAD compare-and-swap 原子提交及指数退避；私人提交成功后才保存对应来源的游标，提交后的断点保存失败可安全重放去重。来源修订保留旧版本；墓碑不复活，手工记录不改写。自动记录若已被本地更正且与其保留的来源指纹不一致，回填停止该批而不覆盖更正。旧同步进度新增来源游标时从原明确起点开始检查，已有记录按 ID/指纹去重。

扩大历史范围使用同账户、同源 CSRF 保护的 `POST /coros/history`，提交 `{ "startDate": "YYYY-MM-DD" }`。仅在同步暂停且没有租约时接受更早日期，以状态与原进度 compare-and-swap 保存；不触发查询、Git 写入或自动恢复。保留已存数据、计数与近期检查点，清除需要重新检查的连续历史覆盖。随后通过既有 enable/sync/drain 生命周期按保存游标执行。应用支持起点最低为 `2000-01-01`，这是应用的输入范围，不能当作 COROS 账号或设备的真实历史起点。

用户确认开始使用的月份时，历史起点取该月第一日，不根据首条有效数据裁掉月初。首次检查覆盖明确起点至请求接受时已结束的最后一个 `Asia/Shanghai` 日期；`request.historyThrough` 固定此历史终点，跨午夜排空队列不会静默延长范围。当天仍可保存真实观测，但历史覆盖游标不越过昨日；当天不论来源是否声称 `day_complete: true`，都不进入完整日评级或个人基线。下一次 daily/sync 请求检查睡眠最近 3 日、其他来源最近 7 日，并从各来源保存的历史游标补新日期/离开期间的空档，不重抓已完成的全部历史。接口仅支持相对日数的日健康/RHR在首次老窗口处理时仍需读取所需前缀，写入只限当前窗口。

工作台操作入口为「健康 → COROS 自动同步 → 同步设置与记录」。暂停后可编辑已有任务的历史开始日期，点击「保存历史范围」；成功后显示已保存范围，仍保持暂停，不查询、不入库、不排队。每个来源分别显示连续检查日期、最新记录、阻碍及下次重试时间；日健康/RHR另显示有值日期数及全零待确认日期数。容量或范围阻塞显示停止自动重试，用户核对后只能在暂停且没有运行租约时逐来源点击「已核对，恢复…来源」，请求明确的 `retryBlockedSources`，不清除其他来源阻塞，也不自动启用。随后点击「恢复自动更新」和「开始/继续补齐历史」。后端状态显式提供 `sync.capabilities.historyScope`；旧后端不提供时新保存/恢复控件不可用并提示等待服务更新，404也不会触发启用或回填。「停止本次补齐」只停止页面连续处理，后台仍可能继续；真正停后台使用「暂停自动更新」。

后台健康来源在 HRV/活动尝试后让日健康或静息心率处理一批，来源退避及容量阻塞仍独立生效，未完成的近期活动不再长期挡住其他来源。获得租约后、外部读取前保存已接受请求、尝试时间、所选来源与新增来源初始游标；每条已校验活动详情只以加密缓存保存检查点。上述检查点不前移历史覆盖，不包含未提交的日总量，仍需 Git 提交成功后才能保存覆盖进度。进程中断时租约可能残留至到期，残留租约与旧成功/错误状态不能证明任务仍在执行。

页面遇到租约占用每 5 秒检查一次，只返回持久化进度，不夺取未到期租约，不重复创建同步请求；真正的来源退避仍按 `deferred` 返回停止。页面显示「租约到期」而非预计完成时间，「本页面已完成」批数不包括后台定时任务或其他页面。单次页面连续等待最多 11 分钟，后台定时检查间隔仍为 10 分钟。

同步错误只保存内部错误码与固定枚举的 `lastErrorStage`，不保存异常正文、响应内容、URL、堆栈或凭证。GitHub 适配器的 typed error 从其内部 `code` 读取，普通外部对象的 `code` 不作为可信原因；未知异常仍用 `COROS_SYNC_FAILED`，阶段可区分凭证刷新、具体只读工具、收集/解析、GitHub 适配器、工作台读取/校验、记录写入与进度检查点。成功批次清除旧失败阶段；旧状态没有此字段时无法事后还原失败步骤。错误重试时间和任务 `updated_at` 使用调用开始时间，不是完整批次耗时或失败发生时间。

MCP SDK 的 typed HTTP 错误只按数字状态分类：429为限流，401为未授权，403为拒绝访问（不推断限流），5xx为上游不可用，其余为HTTP失败。SDK 超时、连接关闭/发送失败、响应校验失败及协议错误仅映射到固定内部代码，不保存SDK附带的消息、data或cause。不按异常正文猜测权限、限流或健康缺测，分类也不改变原租约、来源退避或覆盖门槛。

各来源独立保留自己的 `lastErrorStage`；其他来源成功不会清除该来源仍在退避的诊断。根级字段表示最近一次整体失败，并在下一批成功时清除，不能用根级最近尝试来源去猜较早的来源错误。

### 综合健康评级 v3 与来源边界

评级实现及测试随仓库存放在 `apps/github-pwa/app/workspace/health-status.ts`、`health-status.test.ts`。不在运行时读取下载的 skill、Python 脚本或 Mac 绝对路径；新云环境依照仓库依赖与构建命令即可重建。原参考算法的阈值与分支优先级保留，明确缺测规则及下述用户批准的历史恢复例外属于产品适配，不能声称完全等同原规则。

| 按优先级判断 | 需要的实际字段/参照 |
| --- | --- |
| 需休息：低睡眠/恢复 | 已知睡眠评分 <70 或恢复 <70%；有任一证据即可，无须其他指标齐全 |
| 活动多 | 自 v8 起，至少两项达到 p90，或至少三项达到 p80 且当天有效训练负荷 ≥ 50。每个计入项须高于个人中位数且有至少 21 个有效样本。训练负荷可作为其中一项，缺测时只可通过前一条件触发 |
| 需休息：生理压力 | 已测 HRV 低于来源正常范围下限；没有下限时须21个HRV样本及低于p20。或已测RHR达到 max(p80, 中位数+5)，须21个RHR样本 |
| 不错 | 完整日；睡眠评分≥90；有恢复时仍须≥90%；已测HRV≥来源基线或个人中位数；已测RHR≤个人中位数+2且有21个RHR样本；没有任何必要指标/参照缺项 |
| 平稳 | 完整日，必要睡眠评分、HRV与其参照、RHR与其参照均可用，未触发此前分支；有恢复时要求其有效完整 |
| 待补指标 | 没有此前可判断证据，且仍缺睡眠评分、HRV、RHR、必要参照或日期/来源尚未完整；逐日展示具体缺项，缺测不填0、不视为正常 |

仅对已结束日期的缺失恢复观测，用户已批准不把恢复当作「不错/平稳」的一票否决，按其余证据判断，并在月历月说明、日期详情及无障碍说明标明「未纳入恢复数据」。有恢复记录时原阈值仍生效；来源显式部分恢复仍保持不完整；今天缺恢复仍是缺项。其他必要字段与参考门槛不放宽。个人基线为明确90个本地日期，各指标独立至少21个有效已结束日期；历史月份截止当月末，不借用后续数据。

来源口径：旧 `Main Sleep` 与 `Naps Total` 为记录起止时段，`duration_minutes` 不是净实睡；只有明确实睡字段写 `asleep_minutes`，只有明确每日含小睡总量写 `daily_sleep_minutes`。无作用域的 `Awake Time` 不用于相减推算主睡眠。旧归档保留有据的时段并标 `†`，不会把主睡眠冒充每日总计，也不会把小睡未知补0。历史HRV与日健康/RHR可按已实现接口检查；恢复工具只提供当前观测，无法回填历史恢复。全零日健康及RHR `No data` 保持缺测。已检查范围、有实际证据日期、永久无法回溯的字段及评级门槛是四种不同事实。

读取、导出与恢复均独立校验 v2 来源和摘要，无需人工 staging。健康目录达到 Contents API 1,000 条上限时切换到指定 Git tree 的完整文件清单；树响应被截断时整个读取失败，不显示不完整历史为全量。数据内版本升级不改变外层 envelope，因此 portable migration dry run 仍识别为当前外层 schema。

### CorosSyncConflict

独立 entity `coros_sync_conflict`，目录 `data/coros-sync-conflicts/`；不会混用 Obsidian 的 `SyncConflict`。这是不可变的待核实事实，`conflict_version = 1`、`status = pending`，含：

- 来源 `source_id`、`source_sha256`、`mapping_version`。
- `record_kind = sleep | workout`、`reason = source_changed | existing_record`。
- `existing_record_id`、可为空的 `existing_source_sha256`。
- `candidate` 为严格校验的睡眠候选及睡眠 metrics，或运动摘要候选；`detected_at` 为发现时间。

新 canonical 与本批冲突事实在同一 Git 事务中提交；已有 canonical 不被静默覆盖。重复的来源修订使用确定性冲突 ID，避免反复新增。portable 导出包含该目录，校验路径、owner、schema 与数量，并可原样恢复；后续处理冲突需要独立明确的处理操作。

`data/coros-sync-index/index.json` 是用于减少同步读取的派生索引，保存经过校验的 canonical 元数据及对应 Git blob SHA。每批先与指定 Git tree 对照，只重新读取新增或变化的 canonical 文件；索引不能替代 canonical 数据，也不能让已变化的文件绕过验证。portable 导出不包含这个可重建索引，恢复后根据已恢复的 canonical 和新仓库的 Git tree 重建，避免沿用旧仓库的 blob 状态。

### TrainingRecommendation

- `id`, `owner_id`, `recommendation_date`, `timezone`
- `input_snapshot_json`, `recommendation_markdown`
- `risk_flags_json`, `ai_run_id`, `status`
- `acknowledged_at`, `expires_at`

## 12. 导入、导出与后台任务

### ImportBatch

- `id`, `owner_id`, `import_type`, `source_attachment_id`
- `source_sha256`, `parser_version`, `mapping_version`
- `status`, `started_at`, `previewed_at`, `committed_at`
- `entry_count`, `warning_count`, `error_count`
- `manifest_attachment_id`, `log_attachment_id`

### ImportStagingEntry

- `id`, `batch_id`, `sequence_number`
- `parsed_year`, `parsed_month`, `parsed_day`, `parsed_time`
- `raw_text_ref`, `normalized_markdown`
- `source_locator_json`, `diagnostics_json`
- `deduplication_key`, `status`, `target_journal_entry_id`

### ExportBatch

- `id`, `owner_id`, `scope_json`, `format_set_json`
- `schema_version`, `status`, `requested_at`, `completed_at`
- `manifest_attachment_id`, `archive_attachment_id`, `expires_at`

### BackgroundJob

- `id`, `owner_id`, `job_type`, `payload_ref`
- `status`, `progress_current`, `progress_total`
- `attempt_count`, `max_attempts`, `last_error_code`
- `scheduled_at`, `started_at`, `finished_at`
- `idempotency_key`

## 13. AI、审计与分享

### AIConsent

- `id`, `owner_id`, `capability`, `scope_json`
- `granted_at`, `expires_at`, `revoked_at`
- 面向单次或明确短期授权，不建议用一个永久总开关覆盖全部私人数据。

### AIRun

- `id`, `owner_id`, `capability`, `purpose`
- `provider`, `model`, `policy_version`, `prompt_template_version`
- `context_manifest_json`：对象引用、字段类别、日期范围、哈希
- `redaction_summary_json`, `started_at`, `completed_at`
- `status`, `output_ref`, `user_action`
- 默认不保存完整敏感 prompt；如用户选择保存，应单独加密并设置保留期。

### AuditEvent

- `id`, `owner_id`, `actor_type`, `actor_id`
- `action`, `resource_type`, `resource_id`
- `occurred_at`, `result`, `ip_or_device_hash`
- `metadata_redacted_json`, `retention_class`

### Publication

- `id`, `owner_id`, `source_entity_type`, `source_entity_id`
- `published_snapshot_ref`, `share_slug`, `status`
- `access_mode`：private_link、invite、public（未来）
- `published_at`, `expires_at`, `revoked_at`, `snapshot_sha256`

Publication 指向经过选择和处理的快照；撤销后公开路径不可继续读取 Private Core。

## 14. 主要关系

```text
User
 ├─ DashboardLayout ─ DashboardWidget
 ├─ Task ─┬─ TimeEntry
 │        └─ Subtask(Task)
 ├─ Project ─┬─ ProjectPhase
 │           ├─ Milestone
 │           ├─ Task
 │           ├─ ProjectNote
 │           └─ ActivityEvent
 ├─ Calendar ─ CalendarEvent ─ Reminder
 ├─ JournalEntry ─┬─ JournalSegment
 │                ├─ JournalRevision
 │                ├─ JournalImportCheckpoint
 │                └─ ObsidianDocument ─ SyncConflict
 ├─ LearningArea ─┬─ LearningGoal
 │                └─ LearningActivity
 ├─ Habit ─ HabitRule ─ HabitCheckIn
 ├─ IntegrationAccount ─ ExternalRawRecord ─ HealthStagingRecord
 │                                              ├─ SleepSession
 │                                              ├─ HealthMetric
 │                                              └─ Workout
 ├─ ImportBatch ─ ImportStagingEntry
 ├─ AIRun / AIConsent
 └─ Publication
```

## 15. 索引与完整性建议

- 所有主要列表索引 `owner_id + deleted_at + updated_at`。
- Task 索引 `owner_id + status + due_at`、`project_id + status`。
- Journal 查询按 `owner_id + journal_date + first_entry_at`；同日多篇以独立 ID 区分。
- Calendar 按 `owner_id + start_at + end_at` 查询。
- Staging 按 `owner_id + status + health_type` 查询。
- 外部 ID、幂等键、文件哈希在其业务范围内唯一。
- 多态关联需由应用层和定期一致性检查防止悬空引用。
- 全文索引只存必要字段，删除或权限变化后必须及时同步清除。

## 16. 导出映射

- JSON：每类实体单独集合，保留 ID、关系、schema version 和时间语义。
- CSV：当前已实现周期事实、Tasks、Projects 与 Time Entries 浏览器内下载；按实体输出，保留 envelope、关系、source path 和软删除记录，复杂数组使用 JSON 字符串。
- Markdown：Journal、Project Notes、Reports 和可读摘要。
- Attachments：保留原文件或可选择排除，始终输出 `attachments.csv/json` 清单与 SHA-256。
- Manifest：导出版本、范围、计数、文件哈希、生成时间、时区和缺失项。

## 17. 待确认的数据决策

1. Journal 正文的最终真源是 Private canonical JSON 还是 Vault，双向同步何时启用？
2. 早睡打卡归属入睡日还是醒来日？
3. 实际耗时以 TimeEntry 汇总为准，还是允许无明细直接填写？
4. 原始健康 payload 和 AI 运行记录各自保留多久？
5. 未来分享采用发布快照还是动态镜像；本方案建议快照优先。

## GitHub PWA 随手记补充（2026-10-04）

`data/captures/<id>.json` 保持 `schema_version: 1`，保留 `raw_text` 和 `status: inbox | archived`，新增可选字段：

| 字段 | 含义 |
| --- | --- |
| `kind` | `note / todo / schedule / deadline / idea / journal`；旧记录未填写时按随记展示 |
| `noted_date` | `YYYY-MM-DD` 本地业务日期或 `null`；保存时固定相对日期的识别结果 |
| `noted_time` | `HH:mm` 本地时间或 `null`；填写时间时必须同时填写日期 |
| `timezone` | 识别及显示业务日期所用的 IANA 时区 |

新输入在保存时直接生成对应 canonical：`todo/deadline → data/tasks/`，`schedule → data/calendar-events/`，`journal → data/journal-entries/`，`idea/note → data/captures/`。每次只写一条目标记录，不再先写 Capture 再转换，避免部分成功和重复记录。旧 Capture 只保留分类，不自动迁移到其他模块。

分类优先级：手动选择及明确前缀 > 日记前缀 > 探索/构想语气 > 取消或已完成描述 > 截止表达 > 时间/日程活动 > 行动词 > 随记。“有日期”本身不足以生成日程。`日记：`/`journal:` 开头的内容默认写入当天日记，正文里的日期不改变日记日期；用户可手动选择今天或昨天，遵循正式日记写入规则。同一天多次输入生成多篇日记，不覆盖原日记。普通文本缺少明确意图时保留为随记；识别原因及目标模块在提交前显示。

日程有日期但没时间时生成全天事件；单一开始时间默认一小时；完整时间段按原时段保存，支持中文时刻和跨午夜。全天日程及定时日程可在 Calendar 编辑；全天事件在周报/月报中保留日程事实，显示为“全天”，不计入定时安排的分钟数；结束日期按实际占用的最后一天记录。截止待办保留日期或精确时刻；普通待办若识别到日期则作为到期日期。完整原文保留在任务 notes、日程 description、想法/随记 raw_text 中；日记正文仅去掉明确前缀。原文第一行作任务/日程标题，超过 300 字截短标题，完整正文保留。

同一页面中的失败重试使用同一目标 ID：若远端已成功保存且内容相同，则读取确认，不重复写入；若远端已改变则报冲突并保留草稿。日期建议支持今天/明天/后天、周几、明确日期以及天/周/月/年/工作日的相对期限；工作日仅跳过周末。缺少年份的月日取今年未过的日期或明年日期；无效日期提示手动确认。循环表达保留原文并提示到任务或习惯中设置。

旧数据无需迁移或重写。解析、collection loading、portable inspection、restore、migration 共用兼容 parser，导出保留 JSON 原文件。编辑、归档、软删除和恢复均携带读取时的 blob SHA 并递增领域 version；原文及未知扩展字段在修改时保留。搜索和分类筛选覆盖当前已加载的全部记录，列表分页展示。

未提交草稿按目标仓库分隔，暂存于本机 LocalStorage；仅包含输入文本和用户选择的分类/日期/时间段，不含凭据和已同步记录。离线或同步失败保留草稿，远端保存成功后清除；主动退出清除当前草稿。浏览器存储不可用时明确提示并退回页面内存。

### 随手记转入正式模块

新随手记按识别结果直接创建待办、日程或日记。已有 Capture 在编辑页选择对应保存位置后，以一次原子 Git 提交创建目标记录，并将原 Capture 归档；归档记录增加可选 `routed_to`（目标 `path`、`tab`、`label`，以及可选 `end_time`）。目标限于 tasks、calendar、journal 及其规范目录；来源保留原文和版本历史。已转入来源只提供打开目标模块，不支持再次编辑、转入或放回待整理；目标后续在其自身模块维护。转入前检查来源 blob SHA 和分支提交，同内容在响应丢失后重试读取已存在目标，不重复创建，不覆盖目标后续修改。备份、导出、检查、恢复与迁移沿用 Capture 解析器保留此可选元数据。

想法继续使用 Capture 的开放数据格式，但出现在独立顶部“想法”模块；概览待整理列表不再包含想法，也不提供类型子筛选。

COROS 同一来源的后续修订自动更新正式睡眠或运动记录，同时保存已解决的 `coros_sync_conflict` 变更记录及 `resolution.previous_record`。旧待核对候选如被更新的 COROS 内容取代，使用 `resolution.action = superseded` 与 `accepted_source_sha256` 标明实际采用的来源摘要；不会把旧候选误记为已采用。删除标记仍阻止重新导入，未变化的记录不重写。

### 想法的工作 / 生活归类

想法仍然是一条 `kind: idea` 的 Capture，整段 `raw_text` 按输入原样保存，包括首尾空白与换行，不拆分、不改写。空白检查只用于拒绝空输入；最长 10,000 字符。其他 Capture 类型沿用原来的首尾空白处理。

新增可选 `idea_classification`：

- `category`: `work`（工作）、`life`（生活）或 `unclassified`（待分类）。
- `source`: `automatic` 或 `manual`。
- `classifier_version`: 自动归类固定为 `local-rules-v1`；手动选择为 `null`。

自动归类只在本地使用明确的中英文线索，不调用外部 AI 服务。整段同时出现工作和生活线索，或缺乏足够明确线索时，保存为待分类。此结果只是可手动修正的建议，不推断人物身份或强行猜测。手动选择（包括待分类）在修改正文时保持；明确选择自动归类可重新计算。自动模式在正文改变时重新计算，其他编辑保留已有分类；转为非想法类型时移除归类字段。

字段仅允许用于想法；无效类别、来源或版本组合均拒绝。旧想法缺少此字段仍有效，浏览器读取时使用本地规则推导展示分类与筛选结果，原文与记录保持不变；已有自动或手动分类（包括待分类）优先保留。读取不会写回、批量补齐或迁移历史数据，仅在用户明确编辑保存时持久化分类。保持 `schema_version: 1`。导出、检查、恢复与迁移沿用 Capture 校验，原样保留归类元数据与原文；没有分类的旧记录同样原样往返。
