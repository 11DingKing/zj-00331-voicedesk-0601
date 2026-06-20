import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const DB_DIR = path.resolve(__dirname, "..", "data");
const DB_PATH = path.join(DB_DIR, "voicedesk.db");

if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

export const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact_person TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      submitter_name TEXT NOT NULL,
      submitter_phone TEXT NOT NULL,
      road_section TEXT NOT NULL,
      complaint_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_review',
      department_id INTEGER,
      deadline TEXT,
      is_supervised INTEGER NOT NULL DEFAULT 0,
      current_round INTEGER NOT NULL DEFAULT 1,
      reviewer_id INTEGER,
      reviewer_name TEXT,
      review_note TEXT,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (department_id) REFERENCES departments(id)
    );

    CREATE TABLE IF NOT EXISTS supervision_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id INTEGER NOT NULL,
      supervisor_name TEXT NOT NULL,
      reason TEXT NOT NULL,
      is_resolved INTEGER NOT NULL DEFAULT 0,
      resolved_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (message_id) REFERENCES messages(id)
    );

    CREATE TABLE IF NOT EXISTS handle_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id INTEGER NOT NULL,
      round INTEGER NOT NULL DEFAULT 1,
      handler_name TEXT NOT NULL,
      verify_result TEXT NOT NULL,
      handle_progress TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (message_id) REFERENCES messages(id)
    );

    CREATE TABLE IF NOT EXISTS status_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id INTEGER NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      operator_name TEXT NOT NULL,
      remark TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (message_id) REFERENCES messages(id)
    );

    CREATE TABLE IF NOT EXISTS visit_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id INTEGER NOT NULL,
      round INTEGER NOT NULL DEFAULT 1,
      visitor_name TEXT NOT NULL,
      satisfaction TEXT NOT NULL,
      feedback TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (message_id) REFERENCES messages(id)
    );

    CREATE INDEX IF NOT EXISTS idx_messages_status ON messages(status);
    CREATE INDEX IF NOT EXISTS idx_messages_road ON messages(road_section);
    CREATE INDEX IF NOT EXISTS idx_messages_type ON messages(complaint_type);
    CREATE INDEX IF NOT EXISTS idx_messages_dept ON messages(department_id);
    CREATE INDEX IF NOT EXISTS idx_messages_supervised ON messages(is_supervised);
    CREATE INDEX IF NOT EXISTS idx_messages_deadline ON messages(deadline);
    CREATE INDEX IF NOT EXISTS idx_status_logs_message ON status_logs(message_id);
    CREATE INDEX IF NOT EXISTS idx_handle_records_message ON handle_records(message_id);
    CREATE INDEX IF NOT EXISTS idx_handle_records_round ON handle_records(message_id, round);
    CREATE INDEX IF NOT EXISTS idx_visit_records_round ON visit_records(message_id, round);
    CREATE INDEX IF NOT EXISTS idx_supervision_message ON supervision_records(message_id);
    CREATE INDEX IF NOT EXISTS idx_supervision_resolved ON supervision_records(is_resolved);
  `);
}
