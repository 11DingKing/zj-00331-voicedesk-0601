import express from "express";
import cors from "cors";
import { initDatabase } from "./database";
import messageRoutes from "./routes/messageRoutes";
import statsRoutes from "./routes/statsRoutes";
import { listMessages, listDepartments } from "./services/messageService";
import { overallStats } from "./services/statsService";
import { StatusLabel, MessageStatus } from "./types";

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json());

initDatabase();

app.get("/", (req, res) => {
  const messages = listMessages({ page_size: 10 }).list;
  const depts = listDepartments();
  const stats = overallStats();

  const statusSummary = Object.entries(MessageStatus).map(([key, value]) => ({
    status: value,
    label: StatusLabel[value],
    count: stats.by_status[value] || 0,
  }));

  const msgRows = messages
    .map(
      (m) =>
        `    <tr>
      <td>${m.id}</td>
      <td><strong>${m.title}</strong><br><small style="color:#666">${m.submitter_name} · ${m.road_section}</small></td>
      <td><span style="padding:2px 8px;border-radius:4px;background:${statusColor(m.status)};color:#fff;font-size:12px">${StatusLabel[m.status]}</span></td>
      <td>${m.created_at}</td>
    </tr>`,
    )
    .join("");

  const statusCards = statusSummary
    .map(
      (s) =>
        `<div style="flex:1;padding:16px;background:${s.status === "completed" ? "#52c41a" : s.status === "pending_review" ? "#faad14" : "#1890ff"};border-radius:8px;color:#fff">
      <div style="font-size:12px;opacity:.9">${s.label}</div>
      <div style="font-size:28px;font-weight:bold;margin-top:4px">${s.count}</div>
    </div>`,
    )
    .join("");

  res.send(`
    <!DOCTYPE html>
    <html lang="zh-CN">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>领导留言板 - 群众诉求办理系统</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', sans-serif; background: #f5f7fa; color: #303133; padding: 24px; }
        .container { max-width: 1100px; margin: 0 auto; }
        h1 { font-size: 24px; margin-bottom: 8px; }
        .subtitle { color: #909399; margin-bottom: 24px; }
        .stats-row { display: flex; gap: 12px; margin-bottom: 24px; }
        .card { background: #fff; border-radius: 8px; padding: 20px; margin-bottom: 24px; box-shadow: 0 1px 4px rgba(0,0,0,.06); }
        table { width: 100%; border-collapse: collapse; }
        th, td { padding: 12px; text-align: left; border-bottom: 1px solid #ebeef5; }
        th { background: #fafafa; font-weight: 600; font-size: 14px; color: #606266; }
        td { font-size: 14px; }
        tr:hover td { background: #fafafa; }
        .section-title { font-size: 16px; font-weight: 600; margin-bottom: 16px; }
        .api-section { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
        .api-item { background: #f5f7fa; padding: 10px 14px; border-radius: 6px; font-family: monospace; font-size: 13px; }
        .api-item .method { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; color: #fff; margin-right: 8px; }
        .GET { background: #52c41a; }
        .POST { background: #1890ff; }
        a { color: #1890ff; text-decoration: none; }
        a:hover { text-decoration: underline; }
        .info-bar { display: flex; gap: 32px; margin-top: 12px; color: #606266; font-size: 14px; }
      </style>
    </head>
    <body>
      <div class="container">
        <h1>📋 领导留言板 · 群众诉求办理系统</h1>
        <p class="subtitle">接住、派下去、追到底 —— 群众诉求全流程闭环管理</p>

        <div class="stats-row">${statusCards}</div>

        <div class="card">
          <div class="section-title">📊 总体概览</div>
          <div class="info-bar">
            <span>诉求总数：<strong>${stats.total}</strong> 件</span>
            <span>办结率：<strong>${stats.completion_rate}%</strong></span>
            <span>平均办理时长：<strong>${stats.avg_days} 天</strong></span>
            <span>承办单位：<strong>${depts.length}</strong> 家</span>
          </div>
        </div>

        <div class="card">
          <div class="section-title">📝 最新留言（各环节示例）</div>
          <table>
            <thead>
              <tr>
                <th style="width:60px">编号</th>
                <th>标题 / 诉求人 / 路段</th>
                <th style="width:100px">状态</th>
                <th style="width:160px">提交时间</th>
              </tr>
            </thead>
            <tbody>${msgRows}</tbody>
          </table>
          <p style="margin-top:12px;color:#909399;font-size:13px">点击查看详情：<a href="/api/messages/1">留言#1（待回访）</a> · <a href="/api/messages/2">留言#2（办理中）</a> · <a href="/api/messages/3">留言#3（已受理）</a> · <a href="/api/messages/4">留言#4（待审核）</a> · <a href="/api/messages/5">留言#5（已办结）</a></p>
        </div>

        <div class="card">
          <div class="section-title">🔗 API 接口</div>
          <div class="api-section">
            <div class="api-item"><span class="method GET">GET</span><a href="/api/messages">/api/messages</a> 留言列表</div>
            <div class="api-item"><span class="method GET">GET</span><a href="/api/messages/1">/api/messages/:id</a> 留言详情</div>
            <div class="api-item"><span class="method POST">POST</span>/api/messages 提交留言</div>
            <div class="api-item"><span class="method POST">POST</span>/api/messages/:id/review 审核分派</div>
            <div class="api-item"><span class="method POST">POST</span>/api/messages/:id/start 开始办理</div>
            <div class="api-item"><span class="method POST">POST</span>/api/messages/:id/handle 办理回填</div>
            <div class="api-item"><span class="method POST">POST</span>/api/messages/:id/visit 回访办结</div>
            <div class="api-item"><span class="method GET">GET</span><a href="/api/departments">/api/departments</a> 承办单位</div>
            <div class="api-item"><span class="method GET">GET</span><a href="/api/enums">/api/enums</a> 枚举字典</div>
            <div class="api-item"><span class="method GET">GET</span><a href="/api/stats">/api/stats</a> 综合统计</div>
            <div class="api-item"><span class="method GET">GET</span><a href="/api/stats/road">/api/stats/road</a> 按路段统计</div>
            <div class="api-item"><span class="method GET">GET</span><a href="/api/stats/type">/api/stats/type</a> 按类型统计</div>
            <div class="api-item"><span class="method GET">GET</span><a href="/api/stats/department">/api/stats/department</a> 按单位统计</div>
          </div>
        </div>
      </div>
    </body>
    </html>
  `);
});

function statusColor(status: string): string {
  const map: Record<string, string> = {
    pending_review: "#faad14",
    accepted: "#1890ff",
    processing: "#722ed1",
    pending_visit: "#eb2f96",
    completed: "#52c41a",
  };
  return map[status] || "#909399";
}

app.use("/api", messageRoutes);
app.use("/api/stats", statsRoutes);

app.listen(PORT, () => {
  console.log(`\n🚀 群众诉求办理服务已启动`);
  console.log(`📡 服务地址: http://localhost:${PORT}`);
  console.log(`\n📝 主要接口:`);
  console.log(`  GET  http://localhost:${PORT}/api/messages          留言列表`);
  console.log(`  GET  http://localhost:${PORT}/api/messages/1        留言详情`);
  console.log(`  GET  http://localhost:${PORT}/api/stats             综合统计`);
  console.log(`  GET  http://localhost:${PORT}/api/departments       承办单位`);
});
