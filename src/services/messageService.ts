import { db } from "../database";
import {
  Message,
  MessageStatus,
  Department,
  HandleRecord,
  StatusLog,
  VisitRecord,
  SubmitMessageDTO,
  ReviewMessageDTO,
  HandleMessageDTO,
  VisitMessageDTO,
  Satisfaction,
  ComplaintType,
} from "../types";

function addDays(dateStr: string, days: number): string {
  const date = new Date(dateStr);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 19).replace("T", " ");
}

function logStatus(
  messageId: number,
  from: MessageStatus | null,
  to: MessageStatus,
  operator: string,
  remark?: string,
): void {
  db.prepare(
    `INSERT INTO status_logs (message_id, from_status, to_status, operator_name, remark)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(messageId, from, to, operator, remark || null);
}

export function submitMessage(dto: SubmitMessageDTO): Message {
  const result = db
    .prepare(
      `INSERT INTO messages (title, content, submitter_name, submitter_phone, road_section, complaint_type, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      dto.title,
      dto.content,
      dto.submitter_name,
      dto.submitter_phone,
      dto.road_section,
      dto.complaint_type,
      MessageStatus.PENDING_REVIEW,
    );
  const id = result.lastInsertRowid as number;
  logStatus(
    id,
    null,
    MessageStatus.PENDING_REVIEW,
    dto.submitter_name,
    "群众提交留言",
  );
  return getMessageById(id)!;
}

export function getMessageById(id: number): Message | null {
  return db
    .prepare("SELECT * FROM messages WHERE id = ?")
    .get(id) as Message | null;
}

export function listMessages(params?: {
  status?: MessageStatus;
  road_section?: string;
  complaint_type?: ComplaintType;
  department_id?: number;
  page?: number;
  page_size?: number;
}): { list: Message[]; total: number } {
  const conditions: string[] = [];
  const args: any[] = [];

  if (params?.status) {
    conditions.push("status = ?");
    args.push(params.status);
  }
  if (params?.road_section) {
    conditions.push("road_section = ?");
    args.push(params.road_section);
  }
  if (params?.complaint_type) {
    conditions.push("complaint_type = ?");
    args.push(params.complaint_type);
  }
  if (params?.department_id !== undefined) {
    conditions.push("department_id = ?");
    args.push(params.department_id);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const total = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM messages ${where}`)
      .get(...args) as any
  ).cnt;

  const page = params?.page || 1;
  const pageSize = params?.page_size || 20;
  const offset = (page - 1) * pageSize;

  const list = db
    .prepare(
      `SELECT * FROM messages ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
    )
    .all(...args, pageSize, offset) as Message[];

  return { list, total };
}

export function reviewMessage(dto: ReviewMessageDTO): Message {
  const msg = getMessageById(dto.message_id);
  if (!msg) throw new Error("留言不存在");
  if (msg.status !== MessageStatus.PENDING_REVIEW)
    throw new Error("当前状态不可审核");

  const now = new Date().toISOString().slice(0, 19).replace("T", " ");
  const deadline = addDays(now, dto.deadline_days);

  db.prepare(
    `UPDATE messages
     SET status = ?, complaint_type = ?, department_id = ?, deadline = ?,
         reviewer_id = ?, reviewer_name = ?, review_note = ?, reviewed_at = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    MessageStatus.ACCEPTED,
    dto.complaint_type || msg.complaint_type,
    dto.department_id,
    deadline,
    dto.reviewer_id,
    dto.reviewer_name,
    dto.review_note || null,
    now,
    now,
    dto.message_id,
  );

  logStatus(
    dto.message_id,
    MessageStatus.PENDING_REVIEW,
    MessageStatus.ACCEPTED,
    dto.reviewer_name,
    dto.review_note,
  );
  return getMessageById(dto.message_id)!;
}

export function startProcessing(
  messageId: number,
  operatorName: string,
): Message {
  const msg = getMessageById(messageId);
  if (!msg) throw new Error("留言不存在");
  if (
    msg.status !== MessageStatus.ACCEPTED &&
    msg.status !== MessageStatus.COMPLETED
  ) {
    throw new Error("当前状态不可开始办理");
  }
  const now = new Date().toISOString().slice(0, 19).replace("T", " ");
  db.prepare("UPDATE messages SET status = ?, updated_at = ? WHERE id = ?").run(
    MessageStatus.PROCESSING,
    now,
    messageId,
  );
  logStatus(
    messageId,
    msg.status,
    MessageStatus.PROCESSING,
    operatorName,
    "承办单位开始办理",
  );
  return getMessageById(messageId)!;
}

export function handleMessage(dto: HandleMessageDTO): Message {
  const msg = getMessageById(dto.message_id);
  if (!msg) throw new Error("留言不存在");
  if (msg.status !== MessageStatus.PROCESSING)
    throw new Error("当前状态不可回填办理信息");

  db.prepare(
    `INSERT INTO handle_records (message_id, handler_name, verify_result, handle_progress)
     VALUES (?, ?, ?, ?)`,
  ).run(
    dto.message_id,
    dto.handler_name,
    dto.verify_result,
    dto.handle_progress,
  );

  if (dto.to_visit) {
    const now = new Date().toISOString().slice(0, 19).replace("T", " ");
    db.prepare(
      "UPDATE messages SET status = ?, updated_at = ? WHERE id = ?",
    ).run(MessageStatus.PENDING_VISIT, now, dto.message_id);
    logStatus(
      dto.message_id,
      MessageStatus.PROCESSING,
      MessageStatus.PENDING_VISIT,
      dto.handler_name,
      "办理完毕，申请回访",
    );
  }
  return getMessageById(dto.message_id)!;
}

export function listHandleRecords(messageId: number): HandleRecord[] {
  return db
    .prepare(
      "SELECT * FROM handle_records WHERE message_id = ? ORDER BY id DESC",
    )
    .all(messageId) as HandleRecord[];
}

export function visitMessage(dto: VisitMessageDTO): Message {
  const msg = getMessageById(dto.message_id);
  if (!msg) throw new Error("留言不存在");
  if (msg.status !== MessageStatus.PENDING_VISIT)
    throw new Error("当前状态不可回访");

  db.prepare(
    `INSERT INTO visit_records (message_id, visitor_name, satisfaction, feedback)
     VALUES (?, ?, ?, ?)`,
  ).run(
    dto.message_id,
    dto.visitor_name,
    dto.satisfaction,
    dto.feedback || null,
  );

  const now = new Date().toISOString().slice(0, 19).replace("T", " ");

  if (dto.satisfaction === Satisfaction.DISSATISFIED) {
    db.prepare(
      "UPDATE messages SET status = ?, updated_at = ? WHERE id = ?",
    ).run(MessageStatus.PROCESSING, now, dto.message_id);
    logStatus(
      dto.message_id,
      MessageStatus.PENDING_VISIT,
      MessageStatus.PROCESSING,
      dto.visitor_name,
      `回访不满意，退回重办。${dto.feedback || ""}`,
    );
  } else {
    db.prepare(
      "UPDATE messages SET status = ?, updated_at = ? WHERE id = ?",
    ).run(MessageStatus.COMPLETED, now, dto.message_id);
    logStatus(
      dto.message_id,
      MessageStatus.PENDING_VISIT,
      MessageStatus.COMPLETED,
      dto.visitor_name,
      dto.feedback,
    );
  }
  return getMessageById(dto.message_id)!;
}

export function getVisitRecord(messageId: number): VisitRecord | null {
  return db
    .prepare(
      "SELECT * FROM visit_records WHERE message_id = ? ORDER BY id DESC LIMIT 1",
    )
    .get(messageId) as VisitRecord | null;
}

export function listStatusLogs(messageId: number): StatusLog[] {
  return db
    .prepare("SELECT * FROM status_logs WHERE message_id = ? ORDER BY id ASC")
    .all(messageId) as StatusLog[];
}

export function listDepartments(): Department[] {
  return db
    .prepare("SELECT * FROM departments ORDER BY id ASC")
    .all() as Department[];
}

export function getDepartmentById(id: number): Department | null {
  return db
    .prepare("SELECT * FROM departments WHERE id = ?")
    .get(id) as Department | null;
}

export function createDepartment(
  name: string,
  contactPerson: string,
  contactPhone: string,
): Department {
  const result = db
    .prepare(
      "INSERT INTO departments (name, contact_person, contact_phone) VALUES (?, ?, ?)",
    )
    .run(name, contactPerson, contactPhone);
  return getDepartmentById(result.lastInsertRowid as number)!;
}
