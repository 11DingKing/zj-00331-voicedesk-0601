export enum MessageStatus {
  PENDING_REVIEW = "pending_review",
  ACCEPTED = "accepted",
  PROCESSING = "processing",
  PENDING_VISIT = "pending_visit",
  COMPLETED = "completed",
}

export const StatusLabel: Record<MessageStatus, string> = {
  [MessageStatus.PENDING_REVIEW]: "待审核",
  [MessageStatus.ACCEPTED]: "已受理",
  [MessageStatus.PROCESSING]: "办理中",
  [MessageStatus.PENDING_VISIT]: "待回访",
  [MessageStatus.COMPLETED]: "已办结",
};

export enum ComplaintType {
  ROAD_SAFETY = "road_safety",
  MUNICIPAL_FACILITY = "municipal_facility",
  ENVIRONMENT = "environment",
  CITY_APPEARANCE = "city_appearance",
  OTHER = "other",
}

export const ComplaintTypeLabel: Record<ComplaintType, string> = {
  [ComplaintType.ROAD_SAFETY]: "道路安全",
  [ComplaintType.MUNICIPAL_FACILITY]: "市政设施",
  [ComplaintType.ENVIRONMENT]: "环境卫生",
  [ComplaintType.CITY_APPEARANCE]: "市容秩序",
  [ComplaintType.OTHER]: "其他",
};

export enum Satisfaction {
  SATISFIED = "satisfied",
  BASICALLY_SATISFIED = "basically_satisfied",
  DISSATISFIED = "dissatisfied",
}

export const SatisfactionLabel: Record<Satisfaction, string> = {
  [Satisfaction.SATISFIED]: "满意",
  [Satisfaction.BASICALLY_SATISFIED]: "基本满意",
  [Satisfaction.DISSATISFIED]: "不满意",
};

export interface Message {
  id: number;
  title: string;
  content: string;
  submitter_name: string;
  submitter_phone: string;
  road_section: string;
  complaint_type: ComplaintType;
  status: MessageStatus;
  department_id: number | null;
  deadline: string | null;
  current_round: number;
  reviewer_id: number | null;
  reviewer_name: string | null;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Department {
  id: number;
  name: string;
  contact_person: string;
  contact_phone: string;
  created_at: string;
}

export interface HandleRecord {
  id: number;
  message_id: number;
  round: number;
  handler_name: string;
  verify_result: string;
  handle_progress: string;
  created_at: string;
}

export interface StatusLog {
  id: number;
  message_id: number;
  from_status: MessageStatus | null;
  to_status: MessageStatus;
  operator_name: string;
  remark: string | null;
  created_at: string;
}

export interface VisitRecord {
  id: number;
  message_id: number;
  round: number;
  visitor_name: string;
  satisfaction: Satisfaction;
  feedback: string | null;
  created_at: string;
}

export interface SubmitMessageDTO {
  title: string;
  content: string;
  submitter_name: string;
  submitter_phone: string;
  road_section: string;
  complaint_type: ComplaintType;
}

export interface ReviewMessageDTO {
  message_id: number;
  reviewer_id: number;
  reviewer_name: string;
  review_note?: string;
  complaint_type?: ComplaintType;
  department_id: number;
  deadline_days: number;
}

export interface HandleMessageDTO {
  message_id: number;
  handler_name: string;
  verify_result: string;
  handle_progress: string;
  to_visit?: boolean;
}

export interface VisitMessageDTO {
  message_id: number;
  visitor_name: string;
  satisfaction: Satisfaction;
  feedback?: string;
}

export interface SupervisionRecord {
  id: number;
  message_id: number;
  supervisor_name: string;
  reason: string;
  is_resolved: number;
  resolved_at: string | null;
  created_at: string;
}

export interface SuperviseMessageDTO {
  message_id: number;
  supervisor_name: string;
  reason?: string;
}
