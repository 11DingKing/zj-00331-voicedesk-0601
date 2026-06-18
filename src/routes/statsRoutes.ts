import { Router, Request, Response } from "express";
import * as statsService from "../services/statsService";
import { ComplaintTypeLabel } from "../types";

const router = Router();

router.get("/", (req: Request, res: Response) => {
  const overall = statsService.overallStats();
  const byRoad = statsService.statsByRoad();
  const byType = statsService.statsByType().map((r: any) => ({
    ...r,
    complaint_type_label:
      ComplaintTypeLabel[r.complaint_type as keyof typeof ComplaintTypeLabel] ||
      r.complaint_type,
  }));
  const byDepartment = statsService.statsByDepartment();
  res.json({
    overall,
    by_road: byRoad,
    by_type: byType,
    by_department: byDepartment,
  });
});

router.get("/road", (req: Request, res: Response) => {
  res.json(statsService.statsByRoad());
});

router.get("/type", (req: Request, res: Response) => {
  const data = statsService.statsByType().map((r: any) => ({
    ...r,
    complaint_type_label:
      ComplaintTypeLabel[r.complaint_type as keyof typeof ComplaintTypeLabel] ||
      r.complaint_type,
  }));
  res.json(data);
});

router.get("/department", (req: Request, res: Response) => {
  res.json(statsService.statsByDepartment());
});

router.get("/supervision-ranking", (req: Request, res: Response) => {
  res.json(statsService.supervisionRanking());
});

export default router;
