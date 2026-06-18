import { db } from "../database";
import { MessageStatus } from "../types";

export interface RoadStats {
  road_section: string;
  total: number;
  completed: number;
  on_time: number;
  avg_days: number;
}

export interface TypeStats {
  complaint_type: string;
  total: number;
  completed: number;
  on_time: number;
  avg_days: number;
}

export interface DepartmentStats {
  department_id: number;
  department_name: string;
  total: number;
  completed: number;
  on_time: number;
  avg_days: number;
}

export interface SupervisionRanking {
  department_id: number;
  department_name: string;
  supervision_count: number;
  avg_overdue_days: number;
}

function calcStats(rows: any[]): any[] {
  return rows.map((r) => {
    const completed = r.completed || 0;
    const onTime = r.on_time || 0;
    const avgDays =
      completed > 0 ? Number((r.total_days / completed).toFixed(1)) : 0;
    return {
      ...r,
      completed,
      on_time: onTime,
      completion_rate:
        completed > 0 && r.total > 0
          ? Number(((completed / r.total) * 100).toFixed(1))
          : 0,
      on_time_rate:
        completed > 0 ? Number(((onTime / completed) * 100).toFixed(1)) : 0,
      avg_days: avgDays,
    };
  });
}

export function statsByRoad(): RoadStats[] {
  const rows = db
    .prepare(
      `SELECT
        m.road_section,
        COUNT(*) as total,
        SUM(CASE WHEN m.status = 'completed' THEN 1 ELSE 0 END) as completed,
        SUM(CASE WHEN m.status = 'completed'
             AND (
               SELECT MAX(s.created_at) FROM status_logs s
               WHERE s.message_id = m.id AND s.to_status = 'completed'
             ) <= m.deadline
             THEN 1 ELSE 0 END) as on_time,
        SUM(CASE WHEN m.status = 'completed'
             THEN CAST(julianday(
               (SELECT MAX(s.created_at) FROM status_logs s
                WHERE s.message_id = m.id AND s.to_status = 'completed')
             ) - julianday(m.created_at) AS REAL)
             ELSE 0 END) as total_days
      FROM messages m
      GROUP BY m.road_section
      ORDER BY total DESC`,
    )
    .all() as any[];
  return calcStats(rows);
}

export function statsByType(): TypeStats[] {
  const rows = db
    .prepare(
      `SELECT
        m.complaint_type,
        COUNT(*) as total,
        SUM(CASE WHEN m.status = 'completed' THEN 1 ELSE 0 END) as completed,
        SUM(CASE WHEN m.status = 'completed'
             AND (
               SELECT MAX(s.created_at) FROM status_logs s
               WHERE s.message_id = m.id AND s.to_status = 'completed'
             ) <= m.deadline
             THEN 1 ELSE 0 END) as on_time,
        SUM(CASE WHEN m.status = 'completed'
             THEN CAST(julianday(
               (SELECT MAX(s.created_at) FROM status_logs s
                WHERE s.message_id = m.id AND s.to_status = 'completed')
             ) - julianday(m.created_at) AS REAL)
             ELSE 0 END) as total_days
      FROM messages m
      GROUP BY m.complaint_type
      ORDER BY total DESC`,
    )
    .all() as any[];
  return calcStats(rows);
}

export function statsByDepartment(): DepartmentStats[] {
  const rows = db
    .prepare(
      `SELECT
        m.department_id,
        d.name as department_name,
        COUNT(*) as total,
        SUM(CASE WHEN m.status = 'completed' THEN 1 ELSE 0 END) as completed,
        SUM(CASE WHEN m.status = 'completed'
             AND (
               SELECT MAX(s.created_at) FROM status_logs s
               WHERE s.message_id = m.id AND s.to_status = 'completed'
             ) <= m.deadline
             THEN 1 ELSE 0 END) as on_time,
        SUM(CASE WHEN m.status = 'completed'
             THEN CAST(julianday(
               (SELECT MAX(s.created_at) FROM status_logs s
                WHERE s.message_id = m.id AND s.to_status = 'completed')
             ) - julianday(m.reviewed_at) AS REAL)
             ELSE 0 END) as total_days
      FROM messages m
      LEFT JOIN departments d ON d.id = m.department_id
      WHERE m.department_id IS NOT NULL
      GROUP BY m.department_id
      ORDER BY total DESC`,
    )
    .all() as any[];
  return calcStats(rows);
}

export function overallStats() {
  const total = (
    db.prepare("SELECT COUNT(*) as cnt FROM messages").get() as any
  ).cnt;
  const byStatus = db
    .prepare("SELECT status, COUNT(*) as cnt FROM messages GROUP BY status")
    .all() as { status: string; cnt: number }[];
  const statusMap: Record<string, number> = {};
  Object.values(MessageStatus).forEach((s) => (statusMap[s] = 0));
  byStatus.forEach((r) => (statusMap[r.status] = r.cnt));

  const completed = statusMap[MessageStatus.COMPLETED] || 0;
  const avgDaysRow = db
    .prepare(
      `SELECT AVG(CAST(julianday(
         (SELECT MAX(s.created_at) FROM status_logs s WHERE s.message_id = m.id AND s.to_status = 'completed')
       ) - julianday(m.created_at) AS REAL)) as avg_days
       FROM messages m WHERE m.status = 'completed'`,
    )
    .get() as any;

  return {
    total,
    by_status: statusMap,
    completion_rate:
      total > 0 ? Number(((completed / total) * 100).toFixed(1)) : 0,
    avg_days: avgDaysRow.avg_days ? Number(avgDaysRow.avg_days.toFixed(1)) : 0,
  };
}

export function supervisionRanking(): SupervisionRanking[] {
  const rows = db
    .prepare(
      `SELECT
        m.department_id,
        d.name as department_name,
        COUNT(DISTINCT sr.id) as supervision_count,
        AVG(
          CASE 
            WHEN sr.resolved_at IS NOT NULL 
            THEN CAST(julianday(sr.resolved_at) - julianday(m.deadline) AS REAL)
            ELSE CAST(julianday('now', 'localtime') - julianday(m.deadline) AS REAL)
          END
        ) as avg_overdue_days
      FROM supervision_records sr
      INNER JOIN messages m ON m.id = sr.message_id
      LEFT JOIN departments d ON d.id = m.department_id
      WHERE m.department_id IS NOT NULL
      GROUP BY m.department_id
      ORDER BY supervision_count DESC, avg_overdue_days DESC`,
    )
    .all() as any[];

  return rows.map((r) => ({
    department_id: r.department_id,
    department_name: r.department_name,
    supervision_count: r.supervision_count,
    avg_overdue_days: r.avg_overdue_days
      ? Number(r.avg_overdue_days.toFixed(1))
      : 0,
  }));
}
