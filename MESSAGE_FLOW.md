# 领导留言办理系统 · 代码对照说明文档

> 本文档基于现有代码梳理，不做需求推测，所有结论均对应到具体代码位置，方便顺着代码验证。

---

## 一、留言状态定义

状态枚举定义在 [types.ts](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/types.ts#L1-L15) 的 `MessageStatus` 枚举中，共 5 种主状态：

| 状态值 | 中文标签 | 含义 |
|--------|----------|------|
| `pending_review` | 待审核 | 群众刚提交，等待工作人员审核归类 |
| `accepted` | 已受理 | 审核通过，已分派承办单位和办理期限 |
| `processing` | 办理中 | 承办单位正在办理 |
| `pending_visit` | 待回访 | 承办单位申请回访，等待回访确认 |
| `completed` | 已办结 | 回访满意，最终办结 |

数据库表 `messages` 的 `status` 字段存储状态值，默认值为 `pending_review`。见 [database.ts](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/database.ts#L26-L46)。

---

## 二、留言状态流转图

```mermaid
stateDiagram-v2
    [*] --> 待审核: 群众提交留言\nPOST /api/messages
    待审核 --> 已受理: 审核分派\nPOST /api/messages/:id/review\n（设定承办单位、期限）
    已受理 --> 办理中: 开始办理\nPOST /api/messages/:id/start
    办理中 --> 办理中: 办理回填（不申请回访）\nPOST /api/messages/:id/handle\nto_visit=false
    办理中 --> 待回访: 办理回填（申请回访）\nPOST /api/messages/:id/handle\nto_visit=true
    待回访 --> 已办结: 回访满意/基本满意\nPOST /api/messages/:id/visit\nsatisfaction≠dissatisfied
    待回访 --> 办理中: 回访不满意，退回重办\nPOST /api/messages/:id/visit\nsatisfaction=dissatisfied\n（轮次+1）
    已办结 --> [*]

    note right of 办理中
        督办不改变主状态，
        仅标记 is_supervised=1
        并写入 supervision_records
    end note
```

---

## 三、各接口前置条件与状态推进

所有业务逻辑集中在 [messageService.ts](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/messageService.ts)，路由层在 [messageRoutes.ts](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/routes/messageRoutes.ts)。

### 3.1 提交留言 → 待审核

- **接口**：`POST /api/messages`
- **服务函数**：[submitMessage()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/messageService.ts#L38-L62)
- **前置条件**：无（任何人可提交）
- **状态变化**：`null` → `pending_review`
- **写入字段**：`title`、`content`、`submitter_name`、`submitter_phone`、`road_section`、`complaint_type`
- **同时写入**：`status_logs` 表记录一条状态日志（`from_status` 为 `null`）

### 3.2 审核分派 → 已受理

- **接口**：`POST /api/messages/:id/review`
- **服务函数**：[reviewMessage()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/messageService.ts#L118-L153)
- **前置条件**：`status === pending_review`（否则抛错"当前状态不可审核"）
- **状态变化**：`pending_review` → `accepted`
- **关键参数**：
  - `department_id`：承办单位 ID
  - `deadline_days`：办理期限（天数），从当前时间推算 `deadline` 字段
  - `complaint_type`：可调整诉求类型（可选，不传则保留原类型）
  - `reviewer_id` / `reviewer_name` / `review_note`：审核人信息
- **同时写入**：`status_logs` 表记录审核日志

### 3.3 开始办理 → 办理中

- **接口**：`POST /api/messages/:id/start`
- **服务函数**：[startProcessing()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/messageService.ts#L155-L178)
- **前置条件**：`status === accepted`（否则抛错"当前状态不可开始办理"）
- **状态变化**：`accepted` → `processing`
- **参数**：`operator_name` 操作人姓名
- **同时写入**：`status_logs` 表记录"承办单位开始办理"

### 3.4 办理回填 → 办理中 / 待回访

- **接口**：`POST /api/messages/:id/handle`
- **服务函数**：[handleMessage()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/messageService.ts#L180-L214)
- **前置条件**：`status === processing`（否则抛错"当前状态不可回填办理信息"）
- **状态变化**：取决于 `to_visit` 参数：
  - `to_visit = false` 或不传：状态保持 `processing`（继续办理中）
  - `to_visit = true`：状态变为 `pending_visit`（申请回访）
- **关键参数**：
  - `handler_name`：办理人姓名
  - `verify_result`：核实结果
  - `handle_progress`：办理进展
  - `to_visit`：是否申请回访（布尔值，可选）
- **同时写入**：
  - `handle_records` 表：一条办理记录，关联当前轮次 `current_round`
  - `status_logs` 表：仅当状态变化时记录
  - 自动调用 [resolveSupervision()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/messageService.ts#L434-L462) 销号督办

### 3.5 回访办结 → 已办结 / 退回重办

- **接口**：`POST /api/messages/:id/visit`
- **服务函数**：[visitMessage()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/messageService.ts#L224-L269)
- **前置条件**：`status === pending_visit`（否则抛错"当前状态不可回访"）
- **状态变化**：取决于 `satisfaction` 参数：
  - `satisfied`（满意）或 `basically_satisfied`（基本满意）：`pending_visit` → `completed`
  - `dissatisfied`（不满意）：`pending_visit` → `processing`（退回重办，`current_round + 1`）
- **关键参数**：
  - `visitor_name`：回访人姓名
  - `satisfaction`：满意度（三选一）
  - `feedback`：反馈意见（可选）
- **同时写入**：
  - `visit_records` 表：一条回访记录，关联当前轮次 `current_round`
  - `status_logs` 表：记录状态变化及原因
  - 满意办结时自动调用 `resolveSupervision()` 销号督办

---

## 四、轮次机制（退回重办）

### 核心字段

- `messages.current_round`：当前办理轮次，默认 1
- `handle_records.round`：办理记录所属轮次
- `visit_records.round`：回访记录所属轮次

### 轮次推进逻辑

每次回访不满意时：
1. `current_round += 1`
2. 状态退回 `processing`
3. 下一次 `handleMessage()` 写入的 `handle_records` 会关联新的轮次

> 代码验证：见 [visitMessage()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/messageService.ts#L243-L254) 中 `nextRound = msg.current_round + 1`

### 示例（种子数据中的留言6）

种子数据 [seed.ts](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/seed.ts#L181-L221) 中的留言6演示了完整的退回重办流程：
- 第1轮：办理 → 申请回访 → 回访不满意 → 退回
- 第2轮：再次办理 → 申请回访（当前状态：待回访）

---

## 五、督办机制

督办**不改变留言主状态**，是独立的辅助标记机制。

### 核心字段

- `messages.is_supervised`：是否被督办（0/1），默认 0
- `supervision_records` 表：督办记录明细表

### 触发方式

#### 1. 自动督办（超期触发）

- **函数**：[checkOverdueAndSupervise()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/messageService.ts#L313-L352)
- **触发条件**：
  - 状态不在 `completed`、`pending_review` 中
  - `deadline < 当前时间`
  - `is_supervised = 0`（尚未被督办）
- **操作**：
  - 写入 `supervision_records` 表（督办人："系统自动督办"）
  - `messages.is_supervised = 1`
  - `status_logs` 记录一条状态不变的日志（`from_status` = `to_status`）

#### 2. 人工督办

- **接口**：`POST /api/messages/:id/supervise`
- **函数**：[superviseMessage()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/messageService.ts#L354-L384)
- **前置条件**：状态不是 `completed`（已办结无需督办）
- **操作**：同自动督办

### 督办销号

- **函数**：[resolveSupervision()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/messageService.ts#L434-L462)
- **触发时机**：
  1. `handleMessage()` 办理回填时（无论是否申请回访）
  2. `visitMessage()` 满意办结时
- **操作**：
  - 该留言所有未办结的督办记录标记为 `is_resolved = 1`
  - `messages.is_supervised = 0`
  - `status_logs` 记录销号日志

---

## 六、统计取数数据流图

```mermaid
flowchart TD
    subgraph 数据源表
        A[messages 留言主表]
        B[status_logs 状态日志表]
        C[departments 承办单位表]
        D[supervision_records 督办记录表]
    end

    subgraph 统计口径
        E[按路段统计\nstatsByRoad()]
        F[按诉求类型统计\nstatsByType()]
        G[按承办单位统计\nstatsByDepartment()]
        H[督办排名\nsupervisionRanking()]
    end

    subgraph 计算指标
        I[total 受理总量]
        J[completed 已办结数]
        K[on_time 按期办结数]
        L[total_days 办结总天数]
        M[supervision_count 督办次数]
        N[avg_overdue_days 平均超期天数]
    end

    subgraph 衍生指标
        O[completion_rate 办结率]
        P[on_time_rate 按期办结率]
        Q[avg_days 平均办理时长]
    end

    A --> E
    A --> F
    A --> G
    A --> H
    B --> E
    B --> F
    B --> G
    C --> G
    C --> H
    D --> H

    E --> I
    E --> J
    E --> K
    E --> L
    F --> I
    F --> J
    F --> K
    F --> L
    G --> I
    G --> J
    G --> K
    G --> L
    H --> M
    H --> N

    J --> O
    I --> O
    K --> P
    J --> P
    L --> Q
    J --> Q
```

---

## 七、三个统计口径的计算方式

统计逻辑集中在 [statsService.ts](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/statsService.ts)。

三个口径（路段、类型、单位）使用**完全相同**的统计逻辑，只是 `GROUP BY` 的字段不同。计算逻辑统一由 [calcStats()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/statsService.ts#L36-L55) 函数处理。

### 7.1 基础指标

| 指标 | 计算方式 | 代码位置 |
|------|----------|----------|
| `total` 受理总量 | `COUNT(*)` 按口径分组计数 | SQL 直接计算 |
| `completed` 已办结数 | `SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END)` | SQL 直接计算 |
| `on_time` 按期办结数 | 已办结 **且** 首次办结时间 ≤ 期限 | SQL 子查询 |
| `total_days` 办结总天数 | 所有已办结留言的（末次办结时间 - 创建时间）之和 | SQL 用 `julianday()` 计算天数差 |

**关键细节：**

- **按期办结**判断用的是 `status_logs` 中 `to_status = 'completed'` 的 **最早（MIN）** 时间 —— 即首次办结是否按期
- **平均办理时长**用的是 `status_logs` 中 `to_status = 'completed'` 的 **最晚（MAX）** 时间 —— 即末次办结总共用了多少天
- 办理时长的起点是 `messages.created_at`（留言提交时间），不是审核受理时间

> 代码验证：见 [statsByRoad()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/statsService.ts#L57-L82) 中的 SQL 子查询

### 7.2 衍生指标

在 `calcStats()` 函数中由基础指标计算得出：

| 指标 | 公式 | 保留小数 |
|------|------|----------|
| `completion_rate` 办结率 | `completed / total * 100%` | 1 位 |
| `on_time_rate` 按期办结率 | `on_time / completed * 100%` | 1 位 |
| `avg_days` 平均办理时长 | `total_days / completed` | 1 位 |

> 注意：`completed = 0` 时，所有衍生指标都返回 0（避免除零错误）

### 7.3 三个口径对照

| 统计口径 | 分组字段 | 关联表 | 函数 |
|----------|----------|--------|------|
| 按路段 | `road_section` | 无 | [statsByRoad()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/statsService.ts#L57-L82) |
| 按诉求类型 | `complaint_type` | 无 | [statsByType()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/statsService.ts#L84-L109) |
| 按承办单位 | `department_id` | `departments`（LEFT JOIN） | [statsByDepartment()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/statsService.ts#L111-L139) |

> 注意：按承办单位统计时，`WHERE department_id IS NOT NULL`，即未分派的留言不计入任何单位。

### 7.4 督办排名

- **函数**：[supervisionRanking()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/statsService.ts#L171-L202)
- **指标**：
  - `supervision_count`：被督办次数（`COUNT(DISTINCT sr.id)`）
  - `avg_overdue_days`：平均超期天数
    - 已销号的督办：`resolved_at - deadline`
    - 未销号的督办：`当前时间 - deadline`
- **排序**：按督办次数降序，次数相同按平均超期天数降序

### 7.5 总体统计

- **函数**：[overallStats()](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/statsService.ts#L141-L169)
- 返回：
  - `total`：留言总数
  - `by_status`：各状态数量（5 种状态全覆盖，无数据的状态为 0）
  - `completion_rate`：总体办结率
  - `avg_days`：总体平均办理时长

---

## 八、关键数据表一览

| 表名 | 作用 | 关键字段 |
|------|------|----------|
| `messages` | 留言主表 | `status`、`department_id`、`deadline`、`current_round`、`is_supervised` |
| `departments` | 承办单位 | `id`、`name`、`contact_person`、`contact_phone` |
| `handle_records` | 办理记录 | `message_id`、`round`、`handler_name`、`verify_result`、`handle_progress` |
| `visit_records` | 回访记录 | `message_id`、`round`、`satisfaction`、`feedback` |
| `status_logs` | 状态日志 | `message_id`、`from_status`、`to_status`、`operator_name`、`remark` |
| `supervision_records` | 督办记录 | `message_id`、`supervisor_name`、`reason`、`is_resolved`、`resolved_at` |

建表 SQL 见 [database.ts](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/database.ts#L16-L104)。

---

## 九、接口总览

| 方法 | 路径 | 功能 | 对应服务函数 |
|------|------|------|-------------|
| GET | `/api/messages` | 留言列表（支持筛选、分页） | `listMessages()` |
| GET | `/api/messages/:id` | 留言详情（含办理记录、回访记录、状态日志、督办记录） | `getMessageById()` 等 |
| POST | `/api/messages` | 提交留言 | `submitMessage()` |
| POST | `/api/messages/:id/review` | 审核分派 | `reviewMessage()` |
| POST | `/api/messages/:id/start` | 开始办理 | `startProcessing()` |
| POST | `/api/messages/:id/handle` | 办理回填 | `handleMessage()` |
| POST | `/api/messages/:id/visit` | 回访办结/退回 | `visitMessage()` |
| POST | `/api/messages/:id/supervise` | 人工督办 | `superviseMessage()` |
| POST | `/api/supervision/check` | 检查超期并自动督办 | `checkOverdueAndSupervise()` |
| GET | `/api/supervised/messages` | 督办留言列表 | `listSupervisedMessages()` |
| GET | `/api/stats` | 综合统计（总览 + 三口径） | 多个函数组合 |
| GET | `/api/stats/road` | 按路段统计 | `statsByRoad()` |
| GET | `/api/stats/type` | 按类型统计 | `statsByType()` |
| GET | `/api/stats/department` | 按单位统计 | `statsByDepartment()` |
| GET | `/api/stats/supervision-ranking` | 督办排名 | `supervisionRanking()` |
| GET | `/api/departments` | 承办单位列表 | `listDepartments()` |
| POST | `/api/departments` | 新增承办单位 | `createDepartment()` |
| GET | `/api/enums` | 枚举字典（状态、类型、满意度） | 直接返回 |

路由定义见 [messageRoutes.ts](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/routes/messageRoutes.ts) 和 [statsRoutes.ts](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/routes/statsRoutes.ts)。

---

## 十、顺着代码验证的路径建议

1. **看状态定义**：从 [types.ts](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/types.ts) 的 `MessageStatus` 开始
2. **看数据结构**：看 [database.ts](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/database.ts) 的建表语句
3. **看业务流程**：顺着 [messageService.ts](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/messageService.ts) 按 `submit → review → start → handle → visit` 顺序读
4. **看统计逻辑**：读 [statsService.ts](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/services/statsService.ts)，重点理解 SQL 子查询
5. **看示例数据**：跑一遍 [seed.ts](file:///Users/huangding/Documents/SOLOCODE%203/0616/mbp/zj-00331-voicedesk-5/src/seed.ts)，观察 11 条示例留言分别处于什么状态、经历了哪些轮次
