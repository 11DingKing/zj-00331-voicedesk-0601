import { initDatabase, db } from "./database";
import {
  submitMessage,
  reviewMessage,
  startProcessing,
  handleMessage,
  visitMessage,
  createDepartment,
} from "./services/messageService";
import { ComplaintType, Satisfaction, MessageStatus } from "./types";

function daysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 19).replace("T", " ");
}

function updateMessageTime(
  id: number,
  createdAt: string,
  updatedAt?: string,
  deadline?: string,
  reviewedAt?: string,
) {
  db.prepare(
    `UPDATE messages SET created_at = ?, updated_at = ?, deadline = ?, reviewed_at = ? WHERE id = ?`,
  ).run(
    createdAt,
    updatedAt || createdAt,
    deadline || null,
    reviewedAt || null,
    id,
  );
}

function updateLogTime(messageId: number, daysAgoVal: number) {
  const time = daysAgo(daysAgoVal);
  db.prepare(`UPDATE status_logs SET created_at = ? WHERE message_id = ?`).run(
    time,
    messageId,
  );
}

initDatabase();

const deptTraffic = createDepartment("交通警察支队", "张警官", "12345678001");
const deptMunicipal = createDepartment("市政设施管理处", "李工", "12345678002");
const deptEnv = createDepartment("环境卫生管理处", "王主任", "12345678003");
const deptCity = createDepartment(
  "城市管理综合执法局",
  "赵队长",
  "12345678004",
);

console.log("已创建承办单位");

const m1 = submitMessage({
  title: "人民大道井盖破损存在安全隐患",
  content:
    "人民大道与建设路交叉口东北角井盖破损严重，已经有路人差点摔倒，希望尽快处理。",
  submitter_name: "陈大爷",
  submitter_phone: "13800001111",
  road_section: "人民大道",
  complaint_type: ComplaintType.MUNICIPAL_FACILITY,
});
updateMessageTime(m1.id, daysAgo(1), daysAgo(1), daysAgo(-1), daysAgo(1));
reviewMessage({
  message_id: m1.id,
  reviewer_id: 1,
  reviewer_name: "审核员小王",
  review_note: "情况属实，市政设施问题，请尽快处理",
  department_id: deptMunicipal.id,
  deadline_days: 3,
});
startProcessing(m1.id, "李工");
handleMessage({
  message_id: m1.id,
  handler_name: "李工",
  verify_result: "经现场核实，井盖确实破损严重，存在安全隐患",
  handle_progress: "已安排施工队于今日下午到场更换新井盖，预计17点前完成",
  to_visit: true,
});
console.log(`留言1 (待回访): ${m1.title}`);

const m2 = submitMessage({
  title: "解放路夜间无路灯照明",
  content:
    "解放路从和平路到建国路段，连续3个晚上路灯不亮，晚上走路很不安全，小偷也多。",
  submitter_name: "刘阿姨",
  submitter_phone: "13800002222",
  road_section: "解放路",
  complaint_type: ComplaintType.MUNICIPAL_FACILITY,
});
updateMessageTime(m2.id, daysAgo(2), daysAgo(2), daysAgo(0), daysAgo(2));
reviewMessage({
  message_id: m2.id,
  reviewer_id: 1,
  reviewer_name: "审核员小王",
  review_note: "市政照明问题，请尽快排查修复",
  department_id: deptMunicipal.id,
  deadline_days: 5,
});
startProcessing(m2.id, "李工");
handleMessage({
  message_id: m2.id,
  handler_name: "李工",
  verify_result: "确认为电缆故障导致该路段4盏路灯不亮",
  handle_progress: "已安排维修人员更换电缆，明日中午前修复完毕",
  to_visit: false,
});
console.log(`留言2 (办理中): ${m2.title}`);

const m3 = submitMessage({
  title: "中山路车辆乱停严重影响通行",
  content:
    "中山路人行道长期被电动车、三轮车占道停放，行人只能走机动车道，非常危险。",
  submitter_name: "周师傅",
  submitter_phone: "13800003333",
  road_section: "中山路",
  complaint_type: ComplaintType.ROAD_SAFETY,
});
updateMessageTime(m3.id, daysAgo(3), daysAgo(3), daysAgo(2), daysAgo(3));
reviewMessage({
  message_id: m3.id,
  reviewer_id: 1,
  reviewer_name: "审核员小王",
  review_note: "属于道路交通安全问题，请交警部门处理",
  department_id: deptTraffic.id,
  deadline_days: 2,
});
console.log(`留言3 (已受理): ${m3.title}`);

const m4 = submitMessage({
  title: "朝阳路菜市场周边垃圾成堆",
  content:
    "朝阳路菜市场周边垃圾桶太少，垃圾随处乱扔，夏天来了臭气熏天，苍蝇乱飞。",
  submitter_name: "吴大娘",
  submitter_phone: "13800004444",
  road_section: "朝阳路",
  complaint_type: ComplaintType.ENVIRONMENT,
});
updateMessageTime(m4.id, daysAgo(0), daysAgo(0));
console.log(`留言4 (待审核): ${m4.title}`);

const m5 = submitMessage({
  title: "建国路路面坑洼不平",
  content:
    "建国路路面有多个大坑，车辆经过颠簸严重，下雨天积水很深，容易出事故。",
  submitter_name: "孙先生",
  submitter_phone: "13800005555",
  road_section: "建国路",
  complaint_type: ComplaintType.ROAD_SAFETY,
});
updateMessageTime(m5.id, daysAgo(10), daysAgo(7), daysAgo(5), daysAgo(10));
reviewMessage({
  message_id: m5.id,
  reviewer_id: 1,
  reviewer_name: "审核员小王",
  review_note: "道路安全问题，请市政部门及时修复",
  department_id: deptMunicipal.id,
  deadline_days: 7,
});
startProcessing(m5.id, "李工");
handleMessage({
  message_id: m5.id,
  handler_name: "李工",
  verify_result: "核实路面坑洼共6处，最大直径约80cm",
  handle_progress: "已完成沥青摊铺，路面恢复平整，于8日前完工",
  to_visit: true,
});
visitMessage({
  message_id: m5.id,
  visitor_name: "回访员小李",
  satisfaction: Satisfaction.SATISFIED,
  feedback: "市民反映路面已修好，非常满意处理速度",
});
console.log(`留言5 (已办结): ${m5.title}`);

const m6 = submitMessage({
  title: "和平路占道经营严重",
  content:
    "和平路每天晚上都有大量流动摊贩占道经营，油烟大、噪音大，影响居民休息。",
  submitter_name: "郑女士",
  submitter_phone: "13800006666",
  road_section: "和平路",
  complaint_type: ComplaintType.CITY_APPEARANCE,
});
updateMessageTime(m6.id, daysAgo(5), daysAgo(1), daysAgo(0), daysAgo(5));
reviewMessage({
  message_id: m6.id,
  reviewer_id: 1,
  reviewer_name: "审核员小王",
  review_note: "市容秩序问题，请城管部门处理",
  department_id: deptCity.id,
  deadline_days: 5,
});
startProcessing(m6.id, "赵队长");
handleMessage({
  message_id: m6.id,
  handler_name: "赵队长",
  verify_result: "核实晚间确实有流动摊贩占道经营情况",
  handle_progress: "已连续3天安排晚间专项整治，劝离摊贩12家，暂扣经营工具3件",
  to_visit: true,
});
visitMessage({
  message_id: m6.id,
  visitor_name: "回访员小李",
  satisfaction: Satisfaction.DISSATISFIED,
  feedback: "城管一走摊贩又回来，问题没有根本解决，希望建立长效机制",
});
handleMessage({
  message_id: m6.id,
  handler_name: "赵队长",
  verify_result: "退回重办，重新制定整治方案",
  handle_progress:
    "已制定长效巡查机制，每日18:00-22:00安排专人值守，同时协调划定便民疏导点",
  to_visit: true,
});
console.log(`留言6 (待回访-退回重办后): ${m6.title}`);

const m7 = submitMessage({
  title: "人民路施工围挡不规范",
  content: "人民路工地围挡没有设置夜间警示灯和反光标识，晚上骑车容易撞上。",
  submitter_name: "冯先生",
  submitter_phone: "13800007777",
  road_section: "人民路",
  complaint_type: ComplaintType.ROAD_SAFETY,
});
updateMessageTime(m7.id, daysAgo(1), daysAgo(1), daysAgo(2), daysAgo(1));
reviewMessage({
  message_id: m7.id,
  reviewer_id: 1,
  reviewer_name: "审核员小王",
  review_note: "施工安全问题，请城管部门督促整改",
  department_id: deptCity.id,
  deadline_days: 3,
});
console.log(`留言7 (已受理): ${m7.title}`);

const m8 = submitMessage({
  title: "学府路下水道堵塞污水外溢",
  content:
    "学府路理工大学校门口下水道堵塞，污水流到路面，又脏又臭，学生出入很不方便。",
  submitter_name: "韩老师",
  submitter_phone: "13800008888",
  road_section: "学府路",
  complaint_type: ComplaintType.MUNICIPAL_FACILITY,
});
updateMessageTime(m8.id, daysAgo(0));
console.log(`留言8 (待审核): ${m8.title}`);

console.log("\n========== 种子数据创建完成 ==========");
console.log(`共创建 ${[m1, m2, m3, m4, m5, m6, m7, m8].length} 条示例留言`);
console.log(`各状态分布：`);
console.log(`  待审核: 2条`);
console.log(`  已受理: 2条`);
console.log(`  办理中: 1条`);
console.log(`  待回访: 2条`);
console.log(`  已办结: 1条`);
console.log("\n运行 npm run dev 启动服务后访问 http://localhost:3000");
