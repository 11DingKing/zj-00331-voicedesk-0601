import { Router, Request, Response } from "express";
import * as messageService from "../services/messageService";
import {
  SubmitMessageDTO,
  ReviewMessageDTO,
  HandleMessageDTO,
  VisitMessageDTO,
  SuperviseMessageDTO,
  MessageStatus,
  StatusLabel,
  ComplaintType,
  ComplaintTypeLabel,
  Satisfaction,
  SatisfactionLabel,
} from "../types";

const router = Router();

function enrichMessage(msg: any) {
  return {
    ...msg,
    status_label: StatusLabel[msg.status as MessageStatus] || msg.status,
    complaint_type_label:
      ComplaintTypeLabel[msg.complaint_type as ComplaintType] ||
      msg.complaint_type,
  };
}

router.get("/enums", (req: Request, res: Response) => {
  res.json({
    statuses: Object.entries(MessageStatus).map(([value, label]) => ({
      value,
      label: StatusLabel[label as MessageStatus],
    })),
    complaint_types: Object.entries(ComplaintType).map(([value, label]) => ({
      value,
      label: ComplaintTypeLabel[label as ComplaintType],
    })),
    satisfactions: Object.entries(Satisfaction).map(([value, label]) => ({
      value,
      label: SatisfactionLabel[label as Satisfaction],
    })),
  });
});

router.get("/departments", (req: Request, res: Response) => {
  res.json(messageService.listDepartments());
});

router.post("/departments", (req: Request, res: Response) => {
  const { name, contact_person, contact_phone } = req.body;
  if (!name || !contact_person || !contact_phone) {
    return res.status(400).json({ error: "缺少必要参数" });
  }
  res.json(
    messageService.createDepartment(name, contact_person, contact_phone),
  );
});

router.get("/messages", (req: Request, res: Response) => {
  const {
    status,
    road_section,
    complaint_type,
    department_id,
    page,
    page_size,
  } = req.query;
  const result = messageService.listMessages({
    status: status as MessageStatus | undefined,
    road_section: road_section as string | undefined,
    complaint_type: complaint_type as ComplaintType | undefined,
    department_id: department_id ? Number(department_id) : undefined,
    page: page ? Number(page) : 1,
    page_size: page_size ? Number(page_size) : 20,
  });
  res.json({
    list: result.list.map(enrichMessage),
    total: result.total,
  });
});

router.get("/messages/:id", (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const msg = messageService.getMessageById(id);
  if (!msg) {
    return res.status(404).json({ error: "留言不存在" });
  }
  const enriched = enrichMessage(msg) as any;
  enriched.handle_records = messageService.listHandleRecords(id);
  enriched.supervision_records = messageService.listSupervisionRecords(id);
  enriched.status_logs = messageService.listStatusLogs(id).map((log: any) => ({
    ...log,
    from_status_label: log.from_status
      ? StatusLabel[log.from_status as MessageStatus]
      : null,
    to_status_label: StatusLabel[log.to_status as MessageStatus],
  }));
  const visitRecords = messageService.listVisitRecords(id);
  enriched.visit_records = visitRecords.map((visit: any) => ({
    ...visit,
    satisfaction_label: SatisfactionLabel[visit.satisfaction as Satisfaction],
  }));
  if (visitRecords.length > 0) {
    const latestVisit = visitRecords[visitRecords.length - 1];
    enriched.visit_record = {
      ...latestVisit,
      satisfaction_label:
        SatisfactionLabel[latestVisit.satisfaction as Satisfaction],
    };
  }
  res.json(enriched);
});

router.post("/messages", (req: Request, res: Response) => {
  try {
    const dto = req.body as SubmitMessageDTO;
    if (
      !dto.title ||
      !dto.content ||
      !dto.submitter_name ||
      !dto.submitter_phone ||
      !dto.road_section ||
      !dto.complaint_type
    ) {
      return res.status(400).json({ error: "缺少必要参数" });
    }
    const msg = messageService.submitMessage(dto);
    res.status(201).json(enrichMessage(msg));
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.post("/messages/:id/review", (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const dto: ReviewMessageDTO = { message_id: id, ...req.body };
    if (
      !dto.reviewer_id ||
      !dto.reviewer_name ||
      !dto.department_id ||
      !dto.deadline_days
    ) {
      return res.status(400).json({ error: "缺少必要参数" });
    }
    const msg = messageService.reviewMessage(dto);
    res.json(enrichMessage(msg));
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.post("/messages/:id/start", (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const { operator_name } = req.body;
    if (!operator_name) {
      return res.status(400).json({ error: "缺少操作人姓名" });
    }
    const msg = messageService.startProcessing(id, operator_name);
    res.json(enrichMessage(msg));
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.post("/messages/:id/handle", (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const dto: HandleMessageDTO = { message_id: id, ...req.body };
    if (!dto.handler_name || !dto.verify_result || !dto.handle_progress) {
      return res.status(400).json({ error: "缺少必要参数" });
    }
    const msg = messageService.handleMessage(dto);
    res.json(enrichMessage(msg));
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.post("/messages/:id/visit", (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const dto: VisitMessageDTO = { message_id: id, ...req.body };
    if (!dto.visitor_name || !dto.satisfaction) {
      return res.status(400).json({ error: "缺少必要参数" });
    }
    const msg = messageService.visitMessage(dto);
    res.json(enrichMessage(msg));
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.get("/messages/:id/records", (req: Request, res: Response) => {
  const id = Number(req.params.id);
  res.json(messageService.listHandleRecords(id));
});

router.get("/messages/:id/visits", (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const records = messageService.listVisitRecords(id);
  res.json(
    records.map((visit: any) => ({
      ...visit,
      satisfaction_label: SatisfactionLabel[visit.satisfaction as Satisfaction],
    })),
  );
});

router.get("/messages/:id/logs", (req: Request, res: Response) => {
  const id = Number(req.params.id);
  res.json(messageService.listStatusLogs(id));
});

router.get("/supervised/messages", (req: Request, res: Response) => {
  const { department_id, page, page_size } = req.query;
  const result = messageService.listSupervisedMessages({
    department_id: department_id ? Number(department_id) : undefined,
    page: page ? Number(page) : 1,
    page_size: page_size ? Number(page_size) : 20,
  });
  res.json({
    list: result.list.map(enrichMessage),
    total: result.total,
  });
});

router.post("/messages/:id/supervise", (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const dto: SuperviseMessageDTO = { message_id: id, ...req.body };
    if (!dto.supervisor_name) {
      return res.status(400).json({ error: "缺少督办人姓名" });
    }
    const record = messageService.superviseMessage(dto);
    res.status(201).json(record);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.post("/supervision/check", (req: Request, res: Response) => {
  try {
    const count = messageService.checkOverdueAndSupervise();
    res.json({ triggered_count: count });
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.get("/messages/:id/supervisions", (req: Request, res: Response) => {
  const id = Number(req.params.id);
  res.json(messageService.listSupervisionRecords(id));
});

export default router;
