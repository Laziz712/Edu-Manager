import { ApiError } from "./apiError";

const STORE_KEY = "edumanager_store_v1";
const DAY = 86400000;

interface StoreData {
  plans: Array<{
    _id: string;
    name: string;
    price: number;
    maxStudents: number;
    faceId: boolean;
    active: boolean;
    createdAt: string;
  }>;
  centers: Array<{
    _id: string;
    name: string;
    ownerName?: string;
    phone?: string;
    address?: string;
    city?: string;
    plan?: string;
    status: "trial" | "active" | "blocked";
    trialEndsAt?: string;
    subscriptionEndsAt?: string;
    blockReason?: string;
    createdAt: string;
    settings: {
      faceId: {
        enabled: boolean;
        threshold: number;
        requireBlink: boolean;
      };
      sms?: {
        enabled: boolean;
        autoOnAbsent: boolean;
        autoOnLate: boolean;
        autoOnPayment: boolean;
        absentTemplate: string;
        paymentTemplate: string;
        debtTemplate: string;
      };
    };
  }>;
  users: Array<{
    _id: string;
    name: string;
    login: string;
    phone?: string;
    password: string;
    role: "superadmin" | "admin" | "manager" | "teacher" | "student";
    centerId?: string;
    studentId?: string;
    active: boolean;
    refreshToken?: string;
    lastLoginAt?: string;
    createdAt: string;
  }>;
  students: Array<{
    _id: string;
    centerId: string;
    fullName: string;
    phone?: string;
    parentPhone?: string;
    birthDate?: string;
    status: "active" | "frozen" | "left";
    note?: string;
    faceDescriptor?: number[];
    faceConsent: boolean;
    hasFace: boolean;
    createdAt: string;
  }>;
  groups: Array<{
    _id: string;
    centerId: string;
    name: string;
    course?: string;
    teacherId?: string;
    days: string[];
    time?: string;
    room?: string;
    monthlyPrice: number;
    students: string[];
    status: "active" | "closed";
    createdAt: string;
  }>;
  payments: Array<{
    _id: string;
    centerId: string;
    studentId: string;
    groupId?: string;
    amount: number;
    method: "cash" | "card" | "click" | "payme" | "transfer";
    month: string;
    note?: string;
    createdAt: string;
  }>;
  attendances: Array<{
    _id: string;
    centerId: string;
    groupId: string;
    studentId: string;
    date: string;
    status: "present" | "late" | "absent" | "excused";
    method: "face" | "manual";
  }>;
  platformPayments: Array<{
    _id: string;
    centerId: string;
    planId?: string;
    amount: number;
    months: number;
    method?: string;
    note?: string;
    paidAt: string;
    periodEnd: string;
  }>;
  auditLogs: Array<{
    _id: string;
    centerId?: string;
    userId?: string;
    action: string;
    entity: string;
    entityId?: string;
    ip: string;
    createdAt: string;
  }>;
  trialRequests: Array<{
    _id: string;
    centerName: string;
    phone: string;
    city?: string;
    status: "new" | "contacted" | "approved" | "rejected";
    note?: string;
    createdAt: string;
  }>;
  globalSettings: {
    platformName: string;
    supportPhone: string;
    supportTelegram: string;
    trialDays: number;
  };
  smsLogs: Array<{
    _id: string;
    centerId: string;
    studentId?: string;
    studentName: string;
    phone: string;
    groupId?: string;
    groupName?: string;
    dateKey?: string;
    trigger: "attendance" | "payment" | "debt" | "manual";
    message: string;
    status: "sent" | "queued" | "failed";
    provider?: string;
    createdAt: string;
  }>;
  studentScores: Array<{
    _id: string;
    centerId: string;
    studentId: string;
    groupId?: string;
    title: string;
    score: number;
    maxScore: number;
    date: string;
    note?: string;
    createdAt: string;
  }>;
}

const uid = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID().replace(/-/g, "").slice(0, 24)
    : Math.random().toString(36).slice(2, 14) + Date.now().toString(36);

const todayStr = () => new Date().toLocaleDateString("en-CA");
const monthStr = () => todayStr().slice(0, 7);
const weekdayStr = () => ["Ya", "Du", "Se", "Ch", "Pa", "Ju", "Sh"][new Date().getDay()];
const normalizeLogin = (v: unknown): string =>
  String(v ?? "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .toLowerCase()
    .trim();

function defaultSmsSettings() {
  return {
    enabled: true,
    autoOnAbsent: true,
    autoOnLate: false,
    autoOnPayment: true,
    absentTemplate:
      "Hurmatli ota-ona, {student} bugun ({date}) «{group}» darsiga {status}. — {center}",
    paymentTemplate:
      "{center}: {student} uchun {amount} to'lov ({month}) qabul qilindi. Rahmat!",
    debtTemplate:
      "Hurmatli ota-ona, {student}ning «{group}» guruhidan {debt} qarzdorligi mavjud. Iltimos, to'lovni amalga oshiring. — {center}",
  };
}

function formatSomLocal(n: number): string {
  return (n || 0).toLocaleString("ru-RU").replace(/\u00a0/g, " ") + " so'm";
}

function renderSmsTemplate(tpl: string, vars: Record<string, string>): string {
  let out = tpl;
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{${k}}`).join(v);
  }
  return out.trim();
}

function createInitialStore(): StoreData {
  const planStartId = "plan_start";
  const planStdId = "plan_std";
  const planProId = "plan_pro";

  const centerDemoId = "center_demo";
  const centerBuxoroId = "center_buxoro";
  const centerSamId = "center_sam";

  const superId = "user_super";
  const demoAdminId = "user_demo_admin";
  const demoManagerId = "user_demo_mgr";
  const madinaId = "user_madina";
  const jasurId = "user_jasur";
  const sarvarId = "user_sarvar";

  const sIds = ["st_1", "st_2", "st_3", "st_4", "st_5", "st_6", "st_7", "st_8"];
  const g1Id = "grp_1";
  const g2Id = "grp_2";
  const g3Id = "grp_3";
  const todayWd = weekdayStr();
  const curMonth = monthStr();

  return {
    plans: [
      { _id: planStartId, name: "Start", price: 149000, maxStudents: 50, faceId: false, active: true, createdAt: new Date(Date.now() - 90 * DAY).toISOString() },
      { _id: planStdId, name: "Standart", price: 299000, maxStudents: 150, faceId: false, active: true, createdAt: new Date(Date.now() - 90 * DAY).toISOString() },
      { _id: planProId, name: "Pro (Face ID)", price: 499000, maxStudents: 1000, faceId: true, active: true, createdAt: new Date(Date.now() - 90 * DAY).toISOString() },
    ],
    centers: [
      {
        _id: centerDemoId,
        name: "Nur ziyo (demo)",
        ownerName: "Dilshod Abdullayev",
        phone: "+998 90 111 22 33",
        city: "Toshkent",
        address: "Chilonzor tumani, Bunyodkor shoh ko'chasi 14",
        plan: planProId,
        status: "active",
        subscriptionEndsAt: new Date(Date.now() + 26 * DAY).toISOString(),
        createdAt: new Date(Date.now() - 45 * DAY).toISOString(),
        settings: { faceId: { enabled: true, threshold: 0.38, requireBlink: true }, sms: defaultSmsSettings() },
      },
      {
        _id: centerBuxoroId,
        name: "Ziyo Akademiyasi",
        ownerName: "Sarvar Tursunov",
        phone: "+998 91 404 55 66",
        city: "Buxoro",
        address: "Mustaqillik ko'chasi 8",
        plan: planStdId,
        status: "trial",
        trialEndsAt: new Date(Date.now() + 5 * DAY).toISOString(),
        createdAt: new Date(Date.now() - 9 * DAY).toISOString(),
        settings: { faceId: { enabled: false, threshold: 0.38, requireBlink: true }, sms: defaultSmsSettings() },
      },
      {
        _id: centerSamId,
        name: "Registon Bilim",
        ownerName: "Nigora Rustamova",
        phone: "+998 93 777 88 99",
        city: "Samarqand",
        address: "Mirzo Ulug'bek ko'chasi 22",
        plan: planProId,
        status: "active",
        subscriptionEndsAt: new Date(Date.now() + 4 * DAY).toISOString(),
        createdAt: new Date(Date.now() - 62 * DAY).toISOString(),
        settings: { faceId: { enabled: true, threshold: 0.38, requireBlink: true }, sms: defaultSmsSettings() },
      },
    ],
    users: [
      { _id: superId, name: "SuperAdmin", login: "superadmin", phone: "+998 90 000 00 01", password: "laziz712.", role: "superadmin", active: true, lastLoginAt: new Date().toISOString(), createdAt: new Date(Date.now() - 90 * DAY).toISOString() },
      { _id: demoAdminId, name: "Dilshod Abdullayev", login: "demo", phone: "+998 90 111 22 33", password: "demo12345", role: "admin", centerId: centerDemoId, active: true, lastLoginAt: new Date(Date.now() - 3600000).toISOString(), createdAt: new Date(Date.now() - 45 * DAY).toISOString() },
      { _id: demoManagerId, name: "Kamola Saidova", login: "kamola", phone: "+998 90 222 33 44", password: "demo12345", role: "manager", centerId: centerDemoId, active: true, lastLoginAt: new Date(Date.now() - 86400000).toISOString(), createdAt: new Date(Date.now() - 30 * DAY).toISOString() },
      { _id: madinaId, name: "Madina Karimova", login: "madina", phone: "+998 90 333 44 55", password: "demo12345", role: "teacher", centerId: centerDemoId, active: true, lastLoginAt: new Date(Date.now() - 7200000).toISOString(), createdAt: new Date(Date.now() - 40 * DAY).toISOString() },
      { _id: jasurId, name: "Jasur Toshmatov", login: "jasur", phone: "+998 90 444 55 66", password: "demo12345", role: "teacher", centerId: centerDemoId, active: true, lastLoginAt: new Date(Date.now() - 172800000).toISOString(), createdAt: new Date(Date.now() - 35 * DAY).toISOString() },
      { _id: sarvarId, name: "Sarvar Tursunov", login: "ziyo_admin", phone: "+998 91 404 55 66", password: "demo12345", role: "admin", centerId: centerBuxoroId, active: true, lastLoginAt: new Date(Date.now() - 172800000).toISOString(), createdAt: new Date(Date.now() - 9 * DAY).toISOString() },
      { _id: "user_student_aziz", name: "Aziz Rahimov", login: "aziz", phone: "+998 90 501 11 22", password: "demo12345", role: "student", centerId: centerDemoId, studentId: sIds[0], active: true, createdAt: new Date(Date.now() - 25 * DAY).toISOString() },
    ],
    students: [
      { _id: sIds[0], centerId: centerDemoId, fullName: "Aziz Rahimov", phone: "+998 90 501 11 22", parentPhone: "+998 90 501 00 01", status: "active", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 25 * DAY).toISOString() },
      { _id: sIds[1], centerId: centerDemoId, fullName: "Malika Nazarova", phone: "+998 90 502 22 33", parentPhone: "+998 90 502 00 02", status: "active", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 20 * DAY).toISOString() },
      { _id: sIds[2], centerId: centerDemoId, fullName: "Bekzod Ismoilov", phone: "+998 91 503 33 44", parentPhone: "+998 91 503 00 03", status: "active", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 12 * DAY).toISOString() },
      { _id: sIds[3], centerId: centerDemoId, fullName: "Zilola Qodirova", phone: "+998 93 504 44 55", parentPhone: "+998 93 504 00 04", status: "active", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 5 * DAY).toISOString() },
      { _id: sIds[4], centerId: centerDemoId, fullName: "Sardor Aliyev", phone: "+998 94 505 55 66", parentPhone: "+998 94 505 00 05", status: "active", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 3 * DAY).toISOString() },
      { _id: sIds[5], centerId: centerDemoId, fullName: "Shahnoza Mahmudova", phone: "+998 99 506 66 77", parentPhone: "+998 99 506 00 06", status: "frozen", note: "Imtihonlar sababli 2 hafta tanaffus", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 32 * DAY).toISOString() },
      { _id: sIds[6], centerId: centerBuxoroId, fullName: "Otabek Ergashev", phone: "+998 91 601 11 22", status: "active", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 7 * DAY).toISOString() },
      { _id: sIds[7], centerId: centerSamId, fullName: "Dildora Sobirova", phone: "+998 93 701 11 22", status: "active", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 18 * DAY).toISOString() },
    ],
    groups: [
      { _id: g1Id, centerId: centerDemoId, name: "Ingliz tili B1", course: "General English", teacherId: madinaId, days: Array.from(new Set(["Du", "Ch", "Ju", todayWd])), time: "09:00", room: "2-xona", monthlyPrice: 850000, students: [sIds[0], sIds[1], sIds[2], sIds[3]], status: "active", createdAt: new Date(Date.now() - 40 * DAY).toISOString() },
      { _id: g2Id, centerId: centerDemoId, name: "Frontend React", course: "Dasturlash", teacherId: jasurId, days: Array.from(new Set(["Se", "Pa", "Sh", todayWd])), time: "14:30", room: "4-xona (Lab)", monthlyPrice: 1200000, students: [sIds[2], sIds[4]], status: "active", createdAt: new Date(Date.now() - 28 * DAY).toISOString() },
      { _id: g3Id, centerId: centerDemoId, name: "IELTS Intensive", course: "IELTS", teacherId: madinaId, days: ["Du", "Ch", "Ju"], time: "17:00", room: "1-xona", monthlyPrice: 950000, students: [sIds[1], sIds[3], sIds[4]], status: "active", createdAt: new Date(Date.now() - 15 * DAY).toISOString() },
    ],
    payments: [
      { _id: uid(), centerId: centerDemoId, studentId: sIds[0], groupId: g1Id, amount: 850000, method: "click", month: curMonth, note: "To'liq to'lov", createdAt: new Date(Date.now() - 4 * DAY).toISOString() },
      { _id: uid(), centerId: centerDemoId, studentId: sIds[1], groupId: g1Id, amount: 850000, method: "cash", month: curMonth, createdAt: new Date(Date.now() - 3 * DAY).toISOString() },
      { _id: uid(), centerId: centerDemoId, studentId: sIds[2], groupId: g2Id, amount: 600000, method: "payme", month: curMonth, note: "Avans qismi", createdAt: new Date(Date.now() - 2 * DAY).toISOString() },
      { _id: uid(), centerId: centerDemoId, studentId: sIds[3], groupId: g3Id, amount: 950000, method: "card", month: curMonth, createdAt: new Date(Date.now() - 1 * DAY).toISOString() },
    ],
    attendances: [
      { _id: uid(), centerId: centerDemoId, groupId: g1Id, studentId: sIds[0], date: todayStr(), status: "present", method: "manual" },
      { _id: uid(), centerId: centerDemoId, groupId: g1Id, studentId: sIds[1], date: todayStr(), status: "present", method: "manual" },
      { _id: uid(), centerId: centerDemoId, groupId: g1Id, studentId: sIds[2], date: todayStr(), status: "late", method: "manual" },
      { _id: uid(), centerId: centerDemoId, groupId: g1Id, studentId: sIds[3], date: todayStr(), status: "absent", method: "manual" },
    ],
    platformPayments: [
      { _id: uid(), centerId: centerDemoId, planId: planProId, amount: 499000, months: 1, method: "transfer", note: "Asosiy obuna", paidAt: new Date(Date.now() - 65 * DAY).toISOString(), periodEnd: new Date(Date.now() - 35 * DAY).toISOString() },
      { _id: uid(), centerId: centerDemoId, planId: planProId, amount: 499000, months: 1, method: "click", note: "Uzaytirish", paidAt: new Date(Date.now() - 34 * DAY).toISOString(), periodEnd: new Date(Date.now() - 4 * DAY).toISOString() },
      { _id: uid(), centerId: centerSamId, planId: planProId, amount: 499000, months: 1, method: "cash", paidAt: new Date(Date.now() - 26 * DAY).toISOString(), periodEnd: new Date(Date.now() + 4 * DAY).toISOString() },
      { _id: uid(), centerId: centerDemoId, planId: planProId, amount: 499000, months: 1, method: "payme", paidAt: new Date(Date.now() - 4 * DAY).toISOString(), periodEnd: new Date(Date.now() + 26 * DAY).toISOString() },
    ],
    auditLogs: [
      { _id: uid(), centerId: centerDemoId, userId: demoAdminId, action: "login", entity: "user", entityId: demoAdminId, ip: "127.0.0.1", createdAt: new Date(Date.now() - 3600000).toISOString() },
      { _id: uid(), centerId: centerDemoId, userId: madinaId, action: "attendance", entity: "group", entityId: g1Id, ip: "127.0.0.1", createdAt: new Date(Date.now() - 1800000).toISOString() },
      { _id: uid(), centerId: centerDemoId, userId: demoManagerId, action: "create", entity: "payment", ip: "127.0.0.1", createdAt: new Date(Date.now() - 900000).toISOString() },
    ],
    trialRequests: [],
    globalSettings: {
      platformName: "EduManager",
      supportPhone: "+998 88 260 71 51",
      supportTelegram: "@lazizshavkatov712",
      trialDays: 14,
    },
    smsLogs: [
      {
        _id: uid(),
        centerId: centerDemoId,
        studentId: sIds[3],
        studentName: "Zilola Qodirova",
        phone: "+998 93 504 00 04",
        groupId: g1Id,
        groupName: "Ingliz tili B1",
        dateKey: todayStr(),
        trigger: "attendance",
        message: `Hurmatli ota-ona, Zilola Qodirova bugun (${todayStr()}) «Ingliz tili B1» darsiga kelmadi. — Nur ziyo (demo)`,
        status: "queued",
        createdAt: new Date(Date.now() - 3600000 * 3).toISOString(),
      },
      {
        _id: uid(),
        centerId: centerDemoId,
        studentId: sIds[0],
        studentName: "Aziz Rahimov",
        phone: "+998 90 501 00 01",
        groupId: g1Id,
        groupName: "Ingliz tili B1",
        trigger: "payment",
        message: `Nur ziyo (demo): Aziz Rahimov uchun 850 000 so'm to'lov (${curMonth}) qabul qilindi. Rahmat!`,
        status: "queued",
        createdAt: new Date(Date.now() - 4 * DAY).toISOString(),
      },
    ],
    studentScores: [
      { _id: uid(), centerId: centerDemoId, studentId: sIds[0], groupId: g1Id, title: "Unit 4 Grammar Test", score: 94, maxScore: 100, date: new Date(Date.now() - 5 * DAY).toISOString().slice(0, 10), note: "A'lo natija", createdAt: new Date(Date.now() - 5 * DAY).toISOString() },
      { _id: uid(), centerId: centerDemoId, studentId: sIds[0], groupId: g1Id, title: "Speaking Practice", score: 90, maxScore: 100, date: new Date(Date.now() - 2 * DAY).toISOString().slice(0, 10), createdAt: new Date(Date.now() - 2 * DAY).toISOString() },
      { _id: uid(), centerId: centerDemoId, studentId: sIds[1], groupId: g1Id, title: "Unit 4 Grammar Test", score: 88, maxScore: 100, date: new Date(Date.now() - 5 * DAY).toISOString().slice(0, 10), createdAt: new Date(Date.now() - 5 * DAY).toISOString() },
      { _id: uid(), centerId: centerDemoId, studentId: sIds[1], groupId: g3Id, title: "IELTS Reading Mock", score: 86, maxScore: 100, date: new Date(Date.now() - 1 * DAY).toISOString().slice(0, 10), createdAt: new Date(Date.now() - 1 * DAY).toISOString() },
      { _id: uid(), centerId: centerDemoId, studentId: sIds[2], groupId: g2Id, title: "React Hooks Loyihasi", score: 92, maxScore: 100, date: new Date(Date.now() - 4 * DAY).toISOString().slice(0, 10), note: "Toza kod", createdAt: new Date(Date.now() - 4 * DAY).toISOString() },
      { _id: uid(), centerId: centerDemoId, studentId: sIds[2], groupId: g1Id, title: "Unit 4 Grammar Test", score: 78, maxScore: 100, date: new Date(Date.now() - 5 * DAY).toISOString().slice(0, 10), createdAt: new Date(Date.now() - 5 * DAY).toISOString() },
      { _id: uid(), centerId: centerDemoId, studentId: sIds[4], groupId: g2Id, title: "React Hooks Loyihasi", score: 84, maxScore: 100, date: new Date(Date.now() - 4 * DAY).toISOString().slice(0, 10), createdAt: new Date(Date.now() - 4 * DAY).toISOString() },
      { _id: uid(), centerId: centerDemoId, studentId: sIds[4], groupId: g3Id, title: "IELTS Reading Mock", score: 76, maxScore: 100, date: new Date(Date.now() - 1 * DAY).toISOString().slice(0, 10), createdAt: new Date(Date.now() - 1 * DAY).toISOString() },
      { _id: uid(), centerId: centerDemoId, studentId: sIds[3], groupId: g1Id, title: "Unit 4 Grammar Test", score: 71, maxScore: 100, date: new Date(Date.now() - 5 * DAY).toISOString().slice(0, 10), createdAt: new Date(Date.now() - 5 * DAY).toISOString() },
    ],
  };
}

function loadStore(): StoreData {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoreData;
      if (!Array.isArray(parsed.smsLogs)) parsed.smsLogs = [];
      if (!Array.isArray(parsed.studentScores)) parsed.studentScores = [];
      if (Array.isArray(parsed.centers)) {
        for (const c of parsed.centers) {
          c.settings ||= { faceId: { enabled: true, threshold: 0.38, requireBlink: true } };
          if (!c.settings.sms) c.settings.sms = defaultSmsSettings();
        }
      }
      if (
        Array.isArray(parsed.users) &&
        !parsed.users.some((u) => u.role === "student") &&
        Array.isArray(parsed.students) &&
        parsed.students.some((s) => s._id === "st_1") &&
        !parsed.users.some((u) => normalizeLogin(u.login) === "aziz")
      ) {
        parsed.users.push({
          _id: "user_student_aziz",
          name: "Aziz Rahimov",
          login: "aziz",
          phone: "+998 90 501 11 22",
          password: "demo12345",
          role: "student",
          centerId: "center_demo",
          studentId: "st_1",
          active: true,
          createdAt: new Date().toISOString(),
        });
      }
      return parsed;
    }
  } catch {
    // Fallback to initial seed
  }
  const init = createInitialStore();
  localStorage.setItem(STORE_KEY, JSON.stringify(init));
  return init;
}

function saveStore(s: StoreData) {
  localStorage.setItem(STORE_KEY, JSON.stringify(s));
}

export function exportLocalStoreJson(): string {
  return JSON.stringify(loadStore(), null, 2);
}

export function importLocalStoreJson(raw: string): void {
  const parsed = JSON.parse(raw) as Partial<StoreData>;
  if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.centers)) {
    throw new Error("Fayl formati noto'g'ri");
  }
  const base = createInitialStore();
  const merged: StoreData = {
    ...base,
    ...parsed,
    globalSettings: { ...base.globalSettings, ...(parsed.globalSettings || {}) },
  };
  saveStore(merged);
}

function encodeToken(payload: { sub: string; imp?: string }) {
  return "local." + btoa(unescape(encodeURIComponent(JSON.stringify({ ...payload, iat: Date.now() }))));
}

function decodeToken(token: string | null): { sub: string; imp?: string } | null {
  if (!token || !token.startsWith("local.")) return null;
  try {
    return JSON.parse(decodeURIComponent(escape(atob(token.slice(6))))) as { sub: string; imp?: string };
  } catch {
    return null;
  }
}

function addAudit(
  store: StoreData,
  userId: string | undefined,
  centerId: string | null | undefined,
  action: string,
  entity: string,
  entityId?: string
) {
  store.auditLogs.unshift({
    _id: uid(),
    centerId: centerId ?? undefined,
    userId,
    action,
    entity,
    entityId,
    ip: "browser",
    createdAt: new Date().toISOString(),
  });
}

function calcDebtors(store: StoreData, centerId: string, month: string) {
  const activeGroups = store.groups.filter((g) => g.centerId === centerId && g.status === "active");
  const sMap = new Map(
    store.students.filter((s) => s.centerId === centerId && s.status === "active").map((s) => [s._id, s])
  );
  const pMap = new Map<string, number>();
  for (const p of store.payments) {
    if (p.centerId === centerId && p.month === month && p.groupId) {
      const k = `${p.studentId}|${p.groupId}`;
      pMap.set(k, (pMap.get(k) || 0) + p.amount);
    }
  }
  const out: Array<{
    studentId: string;
    fullName: string;
    phone?: string;
    parentPhone?: string;
    groupId: string;
    groupName: string;
    owed: number;
  }> = [];
  for (const g of activeGroups) {
    for (const sid of g.students) {
      const s = sMap.get(sid);
      if (!s) continue;
      const owed = (g.monthlyPrice || 0) - (pMap.get(`${sid}|${g._id}`) || 0);
      if (owed > 0) {
        out.push({
          studentId: s._id,
          fullName: s.fullName,
          phone: s.phone,
          parentPhone: s.parentPhone,
          groupId: g._id,
          groupName: g.name,
          owed,
        });
      }
    }
  }
  return out;
}

export async function handleLocalApi<T>(
  pathWithQuery: string,
  opts: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown } = {}
): Promise<T> {
  const method = opts.method || "GET";
  const body = (opts.body || {}) as Record<string, unknown>;
  const [pathname, rawQs = ""] = pathWithQuery.split("?");
  const qs = new URLSearchParams(rawQs);
  const store = loadStore();

  const authHeader = localStorage.getItem("at");
  const tokenPayload = decodeToken(authHeader);

  const requireAuth = () => {
    if (!tokenPayload) throw new ApiError("Kirish talab qilinadi", 401);
    const user = store.users.find((u) => u._id === tokenPayload.sub);
    if (!user || !user.active) throw new ApiError("Foydalanuvchi topilmadi", 401);
    const impersonating = !!tokenPayload.imp;
    const centerId = user.role === "superadmin" ? tokenPayload.imp || null : user.centerId || null;
    const role = impersonating ? "admin" : user.role;
    let center = centerId ? store.centers.find((c) => c._id === centerId) : undefined;
    if (centerId && !center) throw new ApiError("Markaz topilmadi", 403);
    if (center && !impersonating && center.status === "blocked") {
      throw new ApiError("Markaz bloklangan. Qo'llab-quvvatlashga murojaat qiling", 403);
    }
    return { user, impersonating, centerId, role, center };
  };

  // Public routes
  if (method === "GET" && pathname === "/public/settings") {
    return store.globalSettings as unknown as T;
  }

  if (method === "POST" && pathname === "/public/trial-request") {
    const centerName = String(body.centerName || "").trim();
    const phone = String(body.phone || "").trim();
    const city = String(body.city || "").trim();
    if (!centerName || phone.replace(/\s+/g, "").length < 9) {
      throw new ApiError("Iltimos, markaz nomi va to'g'ri telefon raqamini kiriting.", 400);
    }
    const item = {
      _id: uid(),
      centerName,
      phone,
      city,
      status: "new" as const,
      createdAt: new Date().toISOString(),
    };
    store.trialRequests.unshift(item);
    saveStore(store);
    return { ok: true, id: item._id } as unknown as T;
  }

  // Auth routes
  if (method === "POST" && pathname === "/auth/login") {
    const login = normalizeLogin(body.login);
    const password = String(body.password || "");
    const u = store.users.find((x) => normalizeLogin(x.login) === login);
    if (!u || !u.active || u.password !== password) {
      throw new ApiError("Login yoki parol noto'g'ri", 401);
    }
    if (u.centerId) {
      const c = store.centers.find((x) => x._id === u.centerId);
      if (c?.status === "blocked") {
        throw new ApiError("Markaz bloklangan. Qo'llab-quvvatlashga murojaat qiling", 403);
      }
    }
    const accessToken = encodeToken({ sub: u._id });
    const refreshToken = encodeToken({ sub: u._id });
    u.lastLoginAt = new Date().toISOString();
    u.refreshToken = refreshToken;
    addAudit(store, u._id, u.centerId || null, "login", "user", u._id);
    saveStore(store);
    return { accessToken, refreshToken } as unknown as T;
  }

  if (method === "POST" && pathname === "/auth/refresh") {
    const rt = String(body.refreshToken || "");
    const p = decodeToken(rt);
    const u = p ? store.users.find((x) => x._id === p.sub) : undefined;
    if (!u || !u.active || u.refreshToken !== rt) {
      throw new ApiError("Sessiya tugagan", 401);
    }
    const accessToken = encodeToken({ sub: u._id });
    const refreshToken = encodeToken({ sub: u._id });
    u.refreshToken = refreshToken;
    saveStore(store);
    return { accessToken, refreshToken } as unknown as T;
  }

  if (method === "POST" && pathname === "/auth/logout") {
    if (tokenPayload) {
      const u = store.users.find((x) => x._id === tokenPayload.sub);
      if (u) u.refreshToken = undefined;
      saveStore(store);
    }
    return { ok: true } as unknown as T;
  }

  const ctx = requireAuth();

  if (method === "GET" && pathname === "/auth/me") {
    return {
      user: {
        _id: ctx.user._id,
        name: ctx.user.name,
        login: ctx.user.login,
        phone: ctx.user.phone,
        role: ctx.role,
        realRole: ctx.user.role,
        studentId: ctx.user.studentId,
      },
      impersonating: ctx.impersonating,
      center: ctx.center ? { _id: ctx.center._id, name: ctx.center.name, status: ctx.center.status } : null,
    } as unknown as T;
  }

  if (method === "POST" && pathname === "/auth/password") {
    const newPassword = String(body.newPassword || "");
    const oldPassword = String(body.oldPassword || "");
    const minLen = ctx.user.role === "student" ? 6 : 8;
    if (newPassword.length < minLen) {
      throw new ApiError(`Yangi parol kamida ${minLen} belgi bo'lsin`, 400);
    }
    if (ctx.user.password !== oldPassword) {
      throw new ApiError("Eski parol noto'g'ri", 400);
    }
    ctx.user.password = newPassword;
    saveStore(store);
    return { ok: true } as unknown as T;
  }

  // SuperAdmin routes
  if (pathname.startsWith("/super")) {
    if (ctx.user.role !== "superadmin" || ctx.impersonating) {
      throw new ApiError("Faqat SuperAdmin uchun", 403);
    }

    if (method === "GET" && pathname === "/super/stats") {
      const now = Date.now();
      const monthPrefix = monthStr();
      const counts = { trial: 0, active: 0, blocked: 0 };
      let mrr = 0;
      for (const c of store.centers) {
        counts[c.status] += 1;
        if (c.status === "active" && c.plan) {
          const p = store.plans.find((x) => x._id === c.plan);
          mrr += p?.price || 0;
        }
      }
      const expiring = store.centers
        .filter((c) => {
          if (c.status === "blocked") return false;
          const dt = c.status === "trial" ? c.trialEndsAt : c.subscriptionEndsAt;
          return dt && new Date(dt).getTime() <= now + 7 * DAY;
        })
        .map((c) => ({
          _id: c._id,
          name: c.name,
          status: c.status,
          trialEndsAt: c.trialEndsAt,
          subscriptionEndsAt: c.subscriptionEndsAt,
          phone: c.phone,
        }));
      const revMap = new Map<string, number>();
      for (const p of store.platformPayments) {
        const k = p.paidAt.slice(0, 7);
        revMap.set(k, (revMap.get(k) || 0) + p.amount);
      }
      const revenue = Array.from(revMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([_id, sum]) => ({ _id, sum }));

      return {
        centers: counts,
        students: store.students.length,
        users: store.users.filter((u) => u.role !== "superadmin").length,
        newCenters: store.centers.filter((c) => c.createdAt.startsWith(monthPrefix)).length,
        mrr,
        expiring,
        revenue,
        trialRequestsNew: store.trialRequests.filter((r) => r.status === "new").length,
      } as unknown as T;
    }

    if (method === "GET" && pathname === "/super/trial-requests") {
      const q = (qs.get("q") || "").toLowerCase();
      const st = qs.get("status") || "";
      const items = store.trialRequests.filter(
        (r) =>
          (!st || r.status === st) &&
          (!q || [r.centerName, r.phone, r.city, r.note].some((v) => v?.toLowerCase().includes(q)))
      );
      return {
        items,
        total: items.length,
        unreadCount: store.trialRequests.filter((r) => r.status === "new").length,
      } as unknown as T;
    }

    if (method === "PUT" && pathname.startsWith("/super/trial-requests/")) {
      const id = pathname.split("/").pop()!;
      const item = store.trialRequests.find((r) => r._id === id);
      if (!item) throw new ApiError("Ariza topilmadi", 404);
      if (body.status && ["new", "contacted", "approved", "rejected"].includes(String(body.status))) {
        item.status = body.status as "new" | "contacted" | "approved" | "rejected";
      }
      if (body.note !== undefined) item.note = String(body.note);
      addAudit(store, ctx.user._id, null, "update", "trial_request", item._id);
      saveStore(store);
      return item as unknown as T;
    }

    if (method === "DELETE" && pathname.startsWith("/super/trial-requests/")) {
      const id = pathname.split("/").pop()!;
      const idx = store.trialRequests.findIndex((r) => r._id === id);
      if (idx === -1) throw new ApiError("Ariza topilmadi", 404);
      const [removed] = store.trialRequests.splice(idx, 1);
      addAudit(store, ctx.user._id, null, "delete", "trial_request", removed._id);
      saveStore(store);
      return { ok: true } as unknown as T;
    }

    if (method === "GET" && pathname === "/super/centers") {
      const q = (qs.get("q") || "").toLowerCase();
      const st = qs.get("status") || "";
      const filtered = store.centers
        .filter((c) => (!st || c.status === st) && (!q || [c.name, c.ownerName, c.phone, c.city].some((v) => v?.toLowerCase().includes(q))))
        .map((c) => ({
          ...c,
          plan: store.plans.find((p) => p._id === c.plan) || null,
          studentCount: store.students.filter((s) => s.centerId === c._id).length,
        }));
      return { items: filtered, total: filtered.length } as unknown as T;
    }

    if (method === "POST" && pathname === "/super/centers") {
      if (!body.name || !body.adminLogin || !body.adminPassword) {
        throw new ApiError("Nom, admin login va parol kerak", 400);
      }
      if (String(body.adminPassword).length < 8) {
        throw new ApiError("Parol kamida 8 belgi bo'lsin", 400);
      }
      const login = normalizeLogin(body.adminLogin);
      if (!login || store.users.some((u) => normalizeLogin(u.login) === login)) {
        throw new ApiError("Bunday login allaqachon mavjud", 409);
      }
      const days = Number(store.globalSettings.trialDays) || 14;
      const newCenter = {
        _id: uid(),
        name: String(body.name),
        ownerName: body.ownerName ? String(body.ownerName) : undefined,
        phone: body.phone ? String(body.phone) : undefined,
        address: body.address ? String(body.address) : undefined,
        city: body.city ? String(body.city) : undefined,
        plan: body.planId ? String(body.planId) : store.plans[0]?._id,
        status: "trial" as const,
        trialEndsAt: new Date(Date.now() + days * DAY).toISOString(),
        createdAt: new Date().toISOString(),
        settings: { faceId: { enabled: true, threshold: 0.38, requireBlink: true }, sms: defaultSmsSettings() },
      };
      store.centers.unshift(newCenter);
      store.users.push({
        _id: uid(),
        name: String(body.adminName || body.ownerName || body.name),
        login,
        phone: body.phone ? String(body.phone) : undefined,
        role: "admin",
        centerId: newCenter._id,
        password: String(body.adminPassword),
        active: true,
        createdAt: new Date().toISOString(),
      });
      addAudit(store, ctx.user._id, null, "create", "center", newCenter._id);
      saveStore(store);
      return newCenter as unknown as T;
    }

    if (pathname.startsWith("/super/centers/")) {
      const parts = pathname.split("/");
      const id = parts[3];
      const sub = parts[4];
      const c = store.centers.find((x) => x._id === id);
      if (!c) throw new ApiError("Markaz topilmadi", 404);

      if (method === "GET" && !sub) {
        const owners = store.users.filter((u) => u.centerId === c._id && u.role === "admin").map(({ password: _p, refreshToken: _r, ...u }) => u);
        const cStudents = store.students.filter((s) => s.centerId === c._id).length;
        const cGroups = store.groups.filter((g) => g.centerId === c._id).length;
        const cTeachers = store.users.filter((u) => u.centerId === c._id && u.role === "teacher").length;
        const cPayments = store.platformPayments.filter((p) => p.centerId === c._id).sort((a, b) => b.paidAt.localeCompare(a.paidAt));
        const cHistory = store.auditLogs
          .filter((h) => h.centerId === c._id)
          .slice(0, 50)
          .map((h) => {
            const u = store.users.find((x) => x._id === h.userId);
            return { ...h, userId: u ? { name: u.name } : null };
          });
        const lastUser = store.users.filter((u) => u.centerId === c._id && u.lastLoginAt).sort((a, b) => (b.lastLoginAt || "").localeCompare(a.lastLoginAt || ""))[0];
        return {
          center: { ...c, plan: store.plans.find((p) => p._id === c.plan) || null },
          owners,
          counts: { students: cStudents, groups: cGroups, teachers: cTeachers },
          payments: cPayments,
          history: cHistory,
          lastLoginAt: lastUser?.lastLoginAt,
        } as unknown as T;
      }

      if (method === "PUT" && !sub) {
        if (body.name !== undefined) c.name = String(body.name);
        if (body.ownerName !== undefined) c.ownerName = String(body.ownerName);
        if (body.phone !== undefined) c.phone = String(body.phone);
        if (body.address !== undefined) c.address = String(body.address);
        if (body.city !== undefined) c.city = String(body.city);
        if (body.planId) c.plan = String(body.planId);
        addAudit(store, ctx.user._id, c._id, "update", "center", c._id);
        saveStore(store);
        return c as unknown as T;
      }

      if (method === "DELETE" && !sub) {
        const idx = store.centers.findIndex((x) => x._id === id);
        if (idx !== -1) store.centers.splice(idx, 1);
        addAudit(store, ctx.user._id, null, "delete", "center", id);
        saveStore(store);
        return { ok: true } as unknown as T;
      }

      if (method === "POST" && sub === "block") {
        c.status = "blocked";
        c.blockReason = String(body.reason || "");
        addAudit(store, ctx.user._id, c._id, "block", "center", c._id);
        saveStore(store);
        return c as unknown as T;
      }

      if (method === "POST" && sub === "unblock") {
        c.status = "active";
        c.blockReason = undefined;
        addAudit(store, ctx.user._id, c._id, "unblock", "center", c._id);
        saveStore(store);
        return c as unknown as T;
      }

      if (method === "POST" && sub === "impersonate") {
        addAudit(store, ctx.user._id, c._id, "impersonate", "center", c._id);
        saveStore(store);
        return { accessToken: encodeToken({ sub: ctx.user._id, imp: c._id }) } as unknown as T;
      }
    }

    if (method === "GET" && pathname === "/super/plans") {
      const items = [...store.plans].sort((a, b) => a.price - b.price);
      return { items, total: items.length } as unknown as T;
    }

    if (method === "POST" && pathname === "/super/plans") {
      const p = {
        _id: uid(),
        name: String(body.name || "Yangi tarif"),
        price: Number(body.price) || 0,
        maxStudents: Number(body.maxStudents) || 100,
        faceId: !!body.faceId,
        active: body.active !== false,
        createdAt: new Date().toISOString(),
      };
      store.plans.push(p);
      addAudit(store, ctx.user._id, null, "create", "plan", p._id);
      saveStore(store);
      return p as unknown as T;
    }

    if (pathname.startsWith("/super/plans/")) {
      const id = pathname.split("/").pop()!;
      if (method === "PUT") {
        const p = store.plans.find((x) => x._id === id);
        if (!p) throw new ApiError("Topilmadi", 404);
        if (body.name !== undefined) p.name = String(body.name);
        if (body.price !== undefined) p.price = Number(body.price);
        if (body.maxStudents !== undefined) p.maxStudents = Number(body.maxStudents);
        if (body.faceId !== undefined) p.faceId = !!body.faceId;
        if (body.active !== undefined) p.active = !!body.active;
        saveStore(store);
        return p as unknown as T;
      }
      if (method === "DELETE") {
        if (store.centers.some((c) => c.plan === id)) {
          throw new ApiError("Bu tarifdan foydalanayotgan markazlar bor", 400);
        }
        const idx = store.plans.findIndex((x) => x._id === id);
        if (idx !== -1) store.plans.splice(idx, 1);
        saveStore(store);
        return { ok: true } as unknown as T;
      }
    }

    if (method === "GET" && pathname === "/super/platform-payments") {
      const cid = qs.get("centerId") || "";
      const items = store.platformPayments
        .filter((p) => !cid || p.centerId === cid)
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt))
        .map((p) => {
          const c = store.centers.find((x) => x._id === p.centerId);
          const pl = store.plans.find((x) => x._id === p.planId);
          return {
            ...p,
            centerId: c ? { _id: c._id, name: c.name } : null,
            planId: pl ? { _id: pl._id, name: pl.name } : null,
          };
        });
      return { items, total: items.length } as unknown as T;
    }

    if (method === "POST" && pathname === "/super/platform-payments") {
      const c = store.centers.find((x) => x._id === body.centerId);
      if (!c) throw new ApiError("Markaz topilmadi", 404);
      const m = Math.max(1, Math.min(24, Number(body.months) || 1));
      const base =
        c.subscriptionEndsAt && new Date(c.subscriptionEndsAt).getTime() > Date.now()
          ? new Date(c.subscriptionEndsAt).getTime()
          : Date.now();
      const periodEnd = new Date(base + m * 30 * DAY).toISOString();
      const p = {
        _id: uid(),
        centerId: c._id,
        planId: body.planId ? String(body.planId) : c.plan,
        amount: Number(body.amount) || 0,
        months: m,
        method: String(body.method || "cash"),
        note: body.note ? String(body.note) : undefined,
        paidAt: new Date().toISOString(),
        periodEnd,
      };
      store.platformPayments.unshift(p);
      c.subscriptionEndsAt = periodEnd;
      c.status = "active";
      if (body.planId) c.plan = String(body.planId);
      addAudit(store, ctx.user._id, c._id, "platform_payment", "center", c._id);
      saveStore(store);
      return p as unknown as T;
    }

    if (method === "GET" && pathname === "/super/users") {
      const q = (qs.get("q") || "").toLowerCase();
      const role = qs.get("role") || "";
      const items = store.users
        .filter((u) => u.role !== "superadmin" && (!role || u.role === role) && (!q || [u.name, u.login, u.phone].some((v) => v?.toLowerCase().includes(q))))
        .map(({ password: _p, refreshToken: _r, ...u }) => {
          const c = store.centers.find((x) => x._id === u.centerId);
          return { ...u, centerId: c ? { _id: c._id, name: c.name } : null };
        });
      return { items, total: items.length } as unknown as T;
    }

    if (method === "PUT" && pathname.startsWith("/super/users/")) {
      const id = pathname.split("/").pop()!;
      const u = store.users.find((x) => x._id === id && x.role !== "superadmin");
      if (!u) throw new ApiError("Topilmadi", 404);
      if (body.active !== undefined) u.active = !!body.active;
      if (body.password) {
        const minLen = u.role === "student" ? 6 : 8;
        if (String(body.password).length < minLen) throw new ApiError(`Parol kamida ${minLen} belgi bo'lsin`, 400);
        u.password = String(body.password);
        u.refreshToken = undefined;
      }
      addAudit(store, ctx.user._id, u.centerId, "update", "user", u._id);
      saveStore(store);
      return { ok: true } as unknown as T;
    }

    if (method === "GET" && pathname === "/super/audit") {
      const cid = qs.get("centerId") || "";
      const items = store.auditLogs
        .filter((h) => !cid || h.centerId === cid)
        .slice(0, 200)
        .map((h) => {
          const u = store.users.find((x) => x._id === h.userId);
          const c = store.centers.find((x) => x._id === h.centerId);
          return {
            ...h,
            userId: u ? { name: u.name, role: u.role } : null,
            centerId: c ? { name: c.name } : null,
          };
        });
      return { items, total: items.length } as unknown as T;
    }

    if (method === "GET" && pathname === "/super/settings") {
      return store.globalSettings as unknown as T;
    }

    if (method === "PUT" && pathname === "/super/settings") {
      if (body.platformName !== undefined) {
        const val = String(body.platformName).trim();
        if (val) store.globalSettings.platformName = val;
      }
      if (body.supportPhone !== undefined) store.globalSettings.supportPhone = String(body.supportPhone).trim();
      if (body.supportTelegram !== undefined) store.globalSettings.supportTelegram = String(body.supportTelegram).trim();
      if (body.trialDays !== undefined) {
        const d = Number(body.trialDays);
        if (Number.isFinite(d) && d >= 1 && d <= 365) store.globalSettings.trialDays = Math.round(d);
      }
      addAudit(store, ctx.user._id, null, "update", "global_settings");
      saveStore(store);
      return store.globalSettings as unknown as T;
    }
  }

  // Tenant routes
  const cid = ctx.centerId;
  if (!cid || !ctx.center) throw new ApiError("Markaz tanlanmagan", 400);

  // Student Personal Portal
  if (method === "GET" && pathname === "/student/me") {
    if (ctx.role !== "student") throw new ApiError("Faqat o'quvchilar uchun", 403);
    const st = store.students.find((s) => s._id === ctx.user.studentId && s.centerId === cid);
    if (!st) throw new ApiError("O'quvchi profili topilmadi", 404);
    const curM = monthStr();
    const myGroups = store.groups.filter((g) => g.centerId === cid && g.status === "active" && g.students.includes(st._id));
    const groupsOut = myGroups.map((g) => {
      const teacher = store.users.find((u) => u._id === g.teacherId);
      const paidThisMonth = store.payments
        .filter((p) => p.centerId === cid && p.studentId === st._id && p.groupId === g._id && p.month === curM)
        .reduce((sum, p) => sum + p.amount, 0);
      const owedThisMonth = st.status === "active" ? Math.max(0, (g.monthlyPrice || 0) - paidThisMonth) : 0;
      return {
        _id: g._id,
        name: g.name,
        course: g.course,
        teacherName: teacher?.name,
        days: g.days,
        time: g.time,
        room: g.room,
        monthlyPrice: g.monthlyPrice || 0,
        paidThisMonth,
        owedThisMonth,
      };
    });

    const stAtt = store.attendances
      .filter((a) => a.centerId === cid && a.studentId === st._id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const present = stAtt.filter((a) => a.status === "present").length;
    const late = stAtt.filter((a) => a.status === "late").length;
    const absent = stAtt.filter((a) => a.status === "absent").length;
    const excused = stAtt.filter((a) => a.status === "excused").length;
    const totalAtt = stAtt.length;
    const attPercent = totalAtt > 0 ? Math.round(((present + late * 0.7 + excused * 0.5) / totalAtt) * 100) : 0;

    const myScores = store.studentScores
      .filter((sc) => sc.centerId === cid && sc.studentId === st._id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((sc) => ({
        ...sc,
        groupName: store.groups.find((g) => g._id === sc.groupId)?.name,
      }));

    const avgScore = myScores.length
      ? Math.round(
          myScores.reduce((sum, sc) => sum + (sc.maxScore > 0 ? (sc.score / sc.maxScore) * 100 : sc.score), 0) /
            myScores.length
        )
      : 0;

    const centerActive = store.students.filter((s) => s.centerId === cid && s.status === "active");
    const ratings = centerActive.map((cs) => {
      const ca = store.attendances.filter((a) => a.centerId === cid && a.studentId === cs._id);
      const cPct = ca.length
        ? Math.round(
            ((ca.filter((a) => a.status === "present").length +
              ca.filter((a) => a.status === "late").length * 0.7 +
              ca.filter((a) => a.status === "excused").length * 0.5) /
              ca.length) *
              100
          )
        : 0;
      const cSc = store.studentScores.filter((sc) => sc.centerId === cid && sc.studentId === cs._id);
      const cAvg = cSc.length
        ? Math.round(
            cSc.reduce((sum, sc) => sum + (sc.maxScore > 0 ? (sc.score / sc.maxScore) * 100 : sc.score), 0) /
              cSc.length
          )
        : 0;
      let r = 0;
      if (cSc.length > 0 && ca.length > 0) r = Math.round(cAvg * 0.6 + cPct * 0.4);
      else if (cSc.length > 0) r = cAvg;
      else if (ca.length > 0) r = cPct;
      return { studentId: cs._id, rating: r, avgScore: cAvg, attPct: cPct };
    });
    ratings.sort((a, b) => b.rating - a.rating || b.avgScore - a.avgScore || b.attPct - a.attPct);
    const rankIdx = ratings.findIndex((x) => x.studentId === st._id);
    const myRating = rankIdx >= 0 ? ratings[rankIdx].rating : 0;
    const tier: "A'lochi" | "Faol" | "O'rta" | "E'tibor kerak" =
      myRating >= 85 ? "A'lochi" : myRating >= 70 ? "Faol" : myRating >= 50 ? "O'rta" : "E'tibor kerak";

    const myPayments = store.payments
      .filter((p) => p.centerId === cid && p.studentId === st._id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((p) => ({
        _id: p._id,
        amount: p.amount,
        method: p.method,
        month: p.month,
        groupName: store.groups.find((g) => g._id === p.groupId)?.name,
        note: p.note,
        createdAt: p.createdAt,
      }));

    const totalPaid = myPayments
      .filter((p) => p.month === curM)
      .reduce((sum, p) => sum + p.amount, 0);
    const totalOwed = groupsOut.reduce((sum, g) => sum + g.owedThisMonth, 0);

    return {
      student: {
        _id: st._id,
        fullName: st.fullName,
        phone: st.phone,
        parentPhone: st.parentPhone,
        birthDate: st.birthDate,
        status: st.status,
        hasFace: st.hasFace,
        login: ctx.user.login,
      },
      center: {
        _id: ctx.center._id,
        name: ctx.center.name,
        phone: ctx.center.phone,
        city: ctx.center.city,
      },
      groups: groupsOut,
      attendance: {
        summary: { total: totalAtt, present, late, absent, excused, percent: attPercent },
        items: stAtt.map((a) => ({
          _id: a._id,
          date: a.date,
          groupName: store.groups.find((g) => g._id === a.groupId)?.name || "Guruh",
          status: a.status,
          method: a.method,
        })),
      },
      grades: {
        avgScore,
        rating: myRating,
        rank: rankIdx >= 0 ? rankIdx + 1 : null,
        totalInCenter: centerActive.length,
        tier,
        items: myScores,
      },
      payments: {
        month: curM,
        totalPaid,
        totalOwed,
        items: myPayments,
      },
    } as unknown as T;
  }

  if (ctx.role === "student") {
    throw new ApiError("Bu bo'lim faqat xodimlar uchun", 403);
  }

  if (method === "GET" && pathname === "/dashboard") {
    const month = monthStr();
    const d = todayStr();
    const wd = weekdayStr();
    const cStudents = store.students.filter((s) => s.centerId === cid && s.status === "active");
    const newStudents = store.students.filter((s) => s.centerId === cid && s.createdAt.startsWith(month)).length;
    const revenue = store.payments.filter((p) => p.centerId === cid && p.month === month).reduce((sum, p) => sum + p.amount, 0);
    const debtors = calcDebtors(store, cid, month);
    const todayGroups = store.groups
      .filter((g) => g.centerId === cid && g.status === "active" && g.days.includes(wd))
      .sort((a, b) => (a.time || "").localeCompare(b.time || ""));
    const todayAtt = store.attendances.filter((a) => a.centerId === cid && a.date === d);

    const per: Record<string, { came: number; marked: number }> = {};
    let came = 0;
    let marked = 0;
    for (const a of todayAtt) {
      per[a.groupId] ||= { came: 0, marked: 0 };
      per[a.groupId].marked += 1;
      marked += 1;
      if (a.status === "present" || a.status === "late") {
        per[a.groupId].came += 1;
        came += 1;
      }
    }

    return {
      students: cStudents.length,
      newStudents,
      revenue,
      debtorsCount: new Set(debtors.map((x) => x.studentId)).size,
      debtorsSum: debtors.reduce((sum, x) => sum + x.owed, 0),
      attendancePercent: marked ? Math.round((came / marked) * 100) : null,
      lessons: todayGroups.map((g) => ({
        _id: g._id,
        name: g.name,
        time: g.time,
        room: g.room,
        teacher: store.users.find((u) => u._id === g.teacherId)?.name,
        total: g.students.length,
        came: per[g._id]?.came ?? null,
      })),
      debtors: debtors.slice(0, 8),
    } as unknown as T;
  }

  // Students
  if (method === "GET" && pathname === "/students") {
    const q = (qs.get("q") || "").toLowerCase();
    const status = qs.get("status") || "";
    const month = monthStr();
    const allowedIds =
      ctx.role === "teacher"
        ? new Set(store.groups.filter((g) => g.centerId === cid && g.teacherId === ctx.user._id).flatMap((g) => g.students))
        : null;
    const activeCenterGroups = store.groups.filter((g) => g.centerId === cid && g.status === "active");
    const items = store.students
      .filter((s) => s.centerId === cid)
      .filter((s) => !allowedIds || allowedIds.has(s._id))
      .filter((s) => (!status || s.status === status) && (!q || [s.fullName, s.phone, s.parentPhone].some((v) => v?.toLowerCase().includes(q))))
      .map(({ faceDescriptor: _f, ...rest }) => {
        const studentGroups = activeCenterGroups.filter((g) => g.students.includes(rest._id));
        const groupDebts = studentGroups.map((g) => {
          const paid = store.payments
            .filter((p) => p.centerId === cid && p.studentId === rest._id && p.groupId === g._id && p.month === month)
            .reduce((sum, p) => sum + p.amount, 0);
          const owed = rest.status === "active" ? Math.max(0, (g.monthlyPrice || 0) - paid) : 0;
          return {
            groupId: g._id,
            groupName: g.name,
            monthlyPrice: g.monthlyPrice || 0,
            paid,
            owed,
          };
        });
        const paidThisMonth = store.payments
          .filter((p) => p.centerId === cid && p.studentId === rest._id && p.month === month)
          .reduce((sum, p) => sum + p.amount, 0);
        const owed = groupDebts.reduce((sum, g) => sum + g.owed, 0);
        const acct = store.users.find((u) => u.role === "student" && u.studentId === rest._id && u.centerId === cid);
        return {
          ...rest,
          login: acct?.login,
          hasAccount: !!acct,
          owed,
          paidThisMonth,
          groupDebts,
        };
      });
    return { items, total: items.length } as unknown as T;
  }

  if (method === "POST" && pathname === "/students") {
    const fullName = String(body.fullName || "").trim();
    if (!fullName) throw new ApiError("F.I.Sh. kiritilishi shart", 400);
    const reqLogin = normalizeLogin(body.login);
    const reqPassword = body.password ? String(body.password) : "";
    if (reqLogin) {
      if (store.users.some((u) => normalizeLogin(u.login) === reqLogin)) {
        throw new ApiError("Bu login allaqachon band", 409);
      }
      if (reqPassword.length < 6) {
        throw new ApiError("O'quvchi kabineti paroli kamida 6 belgi bo'lsin", 400);
      }
    }
    const s = {
      _id: uid(),
      centerId: cid,
      fullName,
      phone: body.phone ? String(body.phone) : undefined,
      parentPhone: body.parentPhone ? String(body.parentPhone) : undefined,
      birthDate: body.birthDate ? String(body.birthDate) : undefined,
      status: (body.status as "active" | "frozen" | "left") || "active",
      note: body.note ? String(body.note) : undefined,
      faceConsent: false,
      hasFace: false,
      createdAt: new Date().toISOString(),
    };
    store.students.unshift(s);
    if (reqLogin && reqPassword) {
      store.users.push({
        _id: uid(),
        name: s.fullName,
        login: reqLogin,
        phone: s.phone,
        role: "student",
        centerId: cid,
        studentId: s._id,
        password: reqPassword,
        active: s.status === "active",
        createdAt: new Date().toISOString(),
      });
    }
    addAudit(store, ctx.user._id, cid, "create", "student", s._id);
    saveStore(store);
    return { ...s, login: reqLogin || undefined, hasAccount: Boolean(reqLogin && reqPassword) } as unknown as T;
  }

  if (pathname.startsWith("/students/")) {
    const parts = pathname.split("/");
    const id = parts[2];
    const sub = parts[3];
    const s = store.students.find((x) => x._id === id && x.centerId === cid);
    if (!s) throw new ApiError("O'quvchi topilmadi", 404);

    if (method === "PUT" && !sub) {
      const reqLogin = body.login !== undefined ? normalizeLogin(body.login) : undefined;
      const reqPassword = body.password ? String(body.password) : "";
      let acct = store.users.find((u) => u.role === "student" && u.studentId === s._id && u.centerId === cid);
      if (reqLogin !== undefined && reqLogin) {
        if (store.users.some((u) => normalizeLogin(u.login) === reqLogin && u._id !== acct?._id)) {
          throw new ApiError("Bu login allaqachon band", 409);
        }
        if (!acct && reqPassword.length < 6) {
          throw new ApiError("Yangi kabinet ochish uchun parol kamida 6 belgi bo'lsin", 400);
        }
      }
      if (reqPassword && reqPassword.length < 6) {
        throw new ApiError("Parol kamida 6 belgi bo'lsin", 400);
      }
      for (const k of ["fullName", "phone", "parentPhone", "birthDate", "status", "note"] as const) {
        if (body[k] !== undefined) (s as unknown as Record<string, unknown>)[k] = body[k];
      }
      if (acct) {
        acct.name = s.fullName;
        acct.phone = s.phone;
        acct.active = s.status === "active";
        if (reqLogin) acct.login = reqLogin;
        if (reqPassword) {
          acct.password = reqPassword;
          acct.refreshToken = undefined;
        }
      } else if (reqLogin && reqPassword) {
        acct = {
          _id: uid(),
          name: s.fullName,
          login: reqLogin,
          phone: s.phone,
          role: "student",
          centerId: cid,
          studentId: s._id,
          password: reqPassword,
          active: s.status === "active",
          createdAt: new Date().toISOString(),
        };
        store.users.push(acct);
      }
      addAudit(store, ctx.user._id, cid, "update", "student", s._id);
      saveStore(store);
      return { ...s, login: acct?.login, hasAccount: !!acct } as unknown as T;
    }

    if (method === "DELETE" && !sub) {
      const idx = store.students.findIndex((x) => x._id === id && x.centerId === cid);
      if (idx !== -1) store.students.splice(idx, 1);
      store.users = store.users.filter((u) => !(u.role === "student" && u.studentId === id));
      addAudit(store, ctx.user._id, cid, "delete", "student", id);
      saveStore(store);
      return { ok: true } as unknown as T;
    }

    if (method === "POST" && sub === "face") {
      const plan = store.plans.find((p) => p._id === ctx.center?.plan);
      if (!(plan?.faceId && ctx.center?.settings.faceId.enabled)) {
        throw new ApiError("Face ID tarifingizda yoqilmagan", 403);
      }
      if (body.consent !== true) throw new ApiError("Ota-onaning roziligi kerak", 400);
      if (!Array.isArray(body.descriptor) || body.descriptor.length !== 128) {
        throw new ApiError("Yuz ma'lumoti noto'g'ri", 400);
      }
      s.faceDescriptor = body.descriptor.map(Number);
      s.faceConsent = true;
      s.hasFace = true;
      addAudit(store, ctx.user._id, cid, "face_enroll", "student", s._id);
      saveStore(store);
      return { ok: true } as unknown as T;
    }

    if (method === "DELETE" && sub === "face") {
      s.faceDescriptor = undefined;
      s.faceConsent = false;
      s.hasFace = false;
      addAudit(store, ctx.user._id, cid, "face_delete", "student", s._id);
      saveStore(store);
      return { ok: true } as unknown as T;
    }
  }

  // Groups
  if (method === "GET" && pathname === "/groups") {
    const q = (qs.get("q") || "").toLowerCase();
    const status = qs.get("status") || "";
    const items = store.groups
      .filter((g) => g.centerId === cid)
      .filter((g) => ctx.role !== "teacher" || g.teacherId === ctx.user._id)
      .filter((g) => (!status || g.status === status) && (!q || [g.name, g.course].some((v) => v?.toLowerCase().includes(q))))
      .map((g) => {
        const t = store.users.find((u) => u._id === g.teacherId);
        return { ...g, teacherId: t ? { _id: t._id, name: t.name } : null };
      });
    return { items, total: items.length } as unknown as T;
  }

  if (method === "POST" && pathname === "/groups") {
    const name = String(body.name || "").trim();
    if (!name) throw new ApiError("Guruh nomi kiritilishi shart", 400);
    const g = {
      _id: uid(),
      centerId: cid,
      name,
      course: body.course ? String(body.course) : undefined,
      teacherId: body.teacherId ? String(body.teacherId) : undefined,
      days: Array.isArray(body.days) ? body.days.map(String) : [],
      time: body.time ? String(body.time) : undefined,
      room: body.room ? String(body.room) : undefined,
      monthlyPrice: Number(body.monthlyPrice) || 0,
      students: Array.isArray(body.students) ? body.students.map(String) : [],
      status: (body.status as "active" | "closed") || "active",
      createdAt: new Date().toISOString(),
    };
    store.groups.unshift(g);
    addAudit(store, ctx.user._id, cid, "create", "group", g._id);
    saveStore(store);
    return g as unknown as T;
  }

  if (pathname.startsWith("/groups/")) {
    const id = pathname.split("/").pop()!;
    const g = store.groups.find((x) => x._id === id && x.centerId === cid);
    if (!g) throw new ApiError("Topilmadi", 404);
    if (method === "PUT") {
      for (const k of ["name", "course", "teacherId", "days", "time", "room", "monthlyPrice", "students", "status"] as const) {
        if (body[k] !== undefined) (g as unknown as Record<string, unknown>)[k] = body[k];
      }
      addAudit(store, ctx.user._id, cid, "update", "group", g._id);
      saveStore(store);
      return g as unknown as T;
    }
    if (method === "DELETE") {
      const idx = store.groups.findIndex((x) => x._id === id && x.centerId === cid);
      if (idx !== -1) store.groups.splice(idx, 1);
      addAudit(store, ctx.user._id, cid, "delete", "group", id);
      saveStore(store);
      return { ok: true } as unknown as T;
    }
  }

  // Staff
  if (method === "GET" && pathname === "/staff") {
    const q = (qs.get("q") || "").toLowerCase();
    const role = qs.get("role") || "";
    const items = store.users
      .filter((u) => u.centerId === cid && (u.role === "manager" || u.role === "teacher"))
      .filter((u) => (!role || u.role === role) && (!q || u.name.toLowerCase().includes(q)))
      .map(({ password: _p, refreshToken: _r, ...rest }) => rest);
    return { items, total: items.length } as unknown as T;
  }

  if (method === "POST" && pathname === "/staff") {
    const role = String(body.role || "");
    if (role !== "manager" && role !== "teacher") throw new ApiError("Rol noto'g'ri", 400);
    if (!body.password || String(body.password).length < 8) throw new ApiError("Parol kamida 8 belgi bo'lsin", 400);
    const cleanLogin = normalizeLogin(body.login);
    if (!cleanLogin || store.users.some((u) => normalizeLogin(u.login) === cleanLogin)) throw new ApiError("Bu login band", 409);
    const u = {
      _id: uid(),
      name: String(body.name || "").trim(),
      login: cleanLogin,
      phone: body.phone ? String(body.phone) : undefined,
      role: role as "manager" | "teacher",
      centerId: cid,
      password: String(body.password),
      active: body.active !== false,
      createdAt: new Date().toISOString(),
    };
    store.users.push(u);
    addAudit(store, ctx.user._id, cid, "create", "staff", u._id);
    saveStore(store);
    return { _id: u._id } as unknown as T;
  }

  if (pathname.startsWith("/staff/")) {
    const id = pathname.split("/").pop()!;
    const u = store.users.find((x) => x._id === id && x.centerId === cid && (x.role === "manager" || x.role === "teacher"));
    if (!u) throw new ApiError("Topilmadi", 404);
    if (method === "PUT") {
      if (body.name !== undefined) u.name = String(body.name);
      if (body.phone !== undefined) u.phone = String(body.phone);
      if (body.role === "manager" || body.role === "teacher") u.role = body.role;
      if (body.active !== undefined) u.active = !!body.active;
      if (body.password) {
        if (String(body.password).length < 8) throw new ApiError("Parol kamida 8 belgi bo'lsin", 400);
        u.password = String(body.password);
      }
      addAudit(store, ctx.user._id, cid, "update", "staff", u._id);
      saveStore(store);
      return { ok: true } as unknown as T;
    }
    if (method === "DELETE") {
      const idx = store.users.findIndex((x) => x._id === id && x.centerId === cid);
      if (idx !== -1) store.users.splice(idx, 1);
      addAudit(store, ctx.user._id, cid, "delete", "staff", id);
      saveStore(store);
      return { ok: true } as unknown as T;
    }
  }

  // Payments & Debtors
  if (method === "GET" && pathname === "/payments/debtors") {
    const month = qs.get("month") || monthStr();
    const items = calcDebtors(store, cid, month);
    return { items, total: items.length } as unknown as T;
  }

  if (method === "GET" && pathname === "/payments/stats") {
    const month = qs.get("month") || monthStr();
    const monthPayments = store.payments.filter((p) => p.centerId === cid && p.month === month);
    const totalCollected = monthPayments.reduce((s, p) => s + p.amount, 0);
    const activeStudentIds = new Set(
      store.students.filter((s) => s.centerId === cid && s.status === "active").map((s) => s._id)
    );
    const totalExpected = store.groups
      .filter((g) => g.centerId === cid && g.status === "active")
      .reduce((sum, g) => sum + (g.monthlyPrice || 0) * g.students.filter((sid) => activeStudentIds.has(sid)).length, 0);
    const debtors = calcDebtors(store, cid, month);
    const totalDebt = debtors.reduce((s, d) => s + d.owed, 0);
    const debtorsCount = new Set(debtors.map((d) => d.studentId)).size;
    const collectionRate = totalExpected > 0 ? Math.min(100, Math.round((totalCollected / totalExpected) * 100)) : 0;

    const methods: Array<"cash" | "card" | "click" | "payme" | "transfer"> = ["cash", "card", "click", "payme", "transfer"];
    const byMethod = methods.map((m) => {
      const filtered = monthPayments.filter((p) => p.method === m);
      return {
        method: m,
        amount: filtered.reduce((s, p) => s + p.amount, 0),
        count: filtered.length,
      };
    });

    const trendMap = new Map<string, { amount: number; count: number }>();
    for (const p of store.payments.filter((x) => x.centerId === cid)) {
      const cur = trendMap.get(p.month) || { amount: 0, count: 0 };
      cur.amount += p.amount;
      cur.count += 1;
      trendMap.set(p.month, cur);
    }
    const monthlyTrend = Array.from(trendMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6)
      .map(([m, v]) => ({ month: m, amount: v.amount, count: v.count }));

    return {
      month,
      totalCollected,
      totalExpected,
      totalDebt,
      debtorsCount,
      paymentsCount: monthPayments.length,
      collectionRate,
      byMethod,
      monthlyTrend,
    } as unknown as T;
  }

  if (method === "GET" && pathname === "/payments") {
    const month = qs.get("month") || "";
    const methodFilter = qs.get("method") || "";
    const studentId = qs.get("studentId") || "";
    const q = (qs.get("q") || "").toLowerCase();
    const items = store.payments
      .filter(
        (p) =>
          p.centerId === cid &&
          (!month || p.month === month) &&
          (!methodFilter || p.method === methodFilter) &&
          (!studentId || p.studentId === studentId)
      )
      .map((p) => {
        const s = store.students.find((x) => x._id === p.studentId);
        const g = store.groups.find((x) => x._id === p.groupId);
        return {
          ...p,
          studentId: s ? { _id: s._id, fullName: s.fullName } : null,
          groupId: g ? { _id: g._id, name: g.name } : null,
        };
      })
      .filter(
        (p) =>
          !q ||
          p.studentId?.fullName?.toLowerCase().includes(q) ||
          p.groupId?.name?.toLowerCase().includes(q) ||
          p.note?.toLowerCase().includes(q)
      );
    return { items, total: items.length } as unknown as T;
  }

  if (method === "POST" && pathname === "/payments") {
    const amount = Number(body.amount) || 0;
    if (amount <= 0) throw new ApiError("Summa 0 dan katta bo'lishi kerak", 400);
    const p = {
      _id: uid(),
      centerId: cid,
      studentId: String(body.studentId),
      groupId: body.groupId ? String(body.groupId) : undefined,
      amount,
      method: (body.method as "cash" | "card" | "click" | "payme" | "transfer") || "cash",
      month: String(body.month || monthStr()),
      note: body.note ? String(body.note) : undefined,
      createdAt: new Date().toISOString(),
    };
    store.payments.unshift(p);
    addAudit(store, ctx.user._id, cid, "create", "payment", p._id);

    let smsSent = false;
    const smsCfg = ctx.center.settings.sms || defaultSmsSettings();
    if (smsCfg.enabled && smsCfg.autoOnPayment) {
      const st = store.students.find((s) => s._id === p.studentId && s.centerId === cid);
      const phone = st?.parentPhone || st?.phone;
      if (st && phone) {
        const grp = store.groups.find((g) => g._id === p.groupId);
        const msg = renderSmsTemplate(smsCfg.paymentTemplate, {
          center: ctx.center.name,
          student: st.fullName,
          group: grp?.name || "O'quv kursi",
          amount: formatSomLocal(p.amount),
          month: p.month,
        });
        store.smsLogs.unshift({
          _id: uid(),
          centerId: cid,
          studentId: st._id,
          studentName: st.fullName,
          phone,
          groupId: grp?._id,
          groupName: grp?.name,
          trigger: "payment",
          message: msg,
          status: "queued",
          createdAt: new Date().toISOString(),
        });
        smsSent = true;
      }
    }

    saveStore(store);
    return { ...p, smsSent } as unknown as T;
  }

  if (pathname.startsWith("/payments/")) {
    const id = pathname.split("/").pop()!;
    const p = store.payments.find((x) => x._id === id && x.centerId === cid);
    if (!p) throw new ApiError("Topilmadi", 404);
    if (method === "PUT") {
      for (const k of ["studentId", "groupId", "amount", "method", "month", "note"] as const) {
        if (body[k] !== undefined) (p as unknown as Record<string, unknown>)[k] = body[k];
      }
      addAudit(store, ctx.user._id, cid, "update", "payment", p._id);
      saveStore(store);
      return p as unknown as T;
    }
    if (method === "DELETE") {
      const idx = store.payments.findIndex((x) => x._id === id && x.centerId === cid);
      if (idx !== -1) store.payments.splice(idx, 1);
      addAudit(store, ctx.user._id, cid, "delete", "payment", id);
      saveStore(store);
      return { ok: true } as unknown as T;
    }
  }

  // Attendance
  if (method === "GET" && pathname === "/attendance") {
    const gid = qs.get("groupId") || "";
    const g = store.groups.find((x) => x._id === gid && x.centerId === cid);
    if (!g) throw new ApiError("Guruh topilmadi", 404);
    if (ctx.role === "teacher" && g.teacherId !== ctx.user._id) throw new ApiError("Bu guruh sizniki emas", 403);
    const d = qs.get("date") || todayStr();
    return {
      items: store.attendances.filter((a) => a.centerId === cid && a.groupId === gid && a.date === d),
    } as unknown as T;
  }

  if (method === "GET" && pathname === "/attendance/faces") {
    const gid = qs.get("groupId") || "";
    const g = store.groups.find((x) => x._id === gid && x.centerId === cid);
    if (!g) throw new ApiError("Guruh topilmadi", 404);
    if (ctx.role === "teacher" && g.teacherId !== ctx.user._id) throw new ApiError("Bu guruh sizniki emas", 403);
    const plan = store.plans.find((p) => p._id === ctx.center?.plan);
    const faceEnabled = !!(plan?.faceId && ctx.center?.settings.faceId.enabled);
    const groupStudents = store.students
      .filter((s) => g.students.includes(s._id) && s.centerId === cid && s.status === "active")
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .map((s) => ({
        _id: s._id,
        fullName: s.fullName,
        hasFace: s.hasFace,
        descriptor: faceEnabled && s.faceConsent && s.faceDescriptor ? s.faceDescriptor : null,
      }));
    return {
      faceEnabled,
      settings: ctx.center.settings.faceId,
      students: groupStudents,
    } as unknown as T;
  }

  if (method === "POST" && pathname === "/attendance/bulk") {
    const gid = String(body.groupId || "");
    const date = String(body.date || todayStr());
    const records = body.records as Array<{ studentId: string; status: string; method?: string }>;
    const g = store.groups.find((x) => x._id === gid && x.centerId === cid);
    if (!g) throw new ApiError("Guruh topilmadi", 404);
    if (ctx.role === "teacher" && g.teacherId !== ctx.user._id) throw new ApiError("Bu guruh sizniki emas", 403);
    if (!Array.isArray(records)) throw new ApiError("Ro'yxat noto'g'ri", 400);

    const smsCfg = ctx.center.settings.sms || defaultSmsSettings();
    let saved = 0;
    let smsSent = 0;

    for (const rec of records) {
      if (!g.students.includes(rec.studentId) || !["present", "late", "absent", "excused"].includes(rec.status)) continue;
      const existing = store.attendances.find((a) => a.groupId === g._id && a.studentId === rec.studentId && a.date === date);
      if (existing) {
        existing.status = rec.status as "present" | "late" | "absent" | "excused";
        existing.method = rec.method === "face" ? "face" : "manual";
      } else {
        store.attendances.push({
          _id: uid(),
          centerId: cid,
          groupId: g._id,
          studentId: rec.studentId,
          date,
          status: rec.status as "present" | "late" | "absent" | "excused",
          method: rec.method === "face" ? "face" : "manual",
        });
      }
      saved += 1;

      const shouldNotify =
        smsCfg.enabled &&
        ((rec.status === "absent" && smsCfg.autoOnAbsent) ||
          (rec.status === "late" && smsCfg.autoOnLate));
      if (shouldNotify) {
        const alreadySent = store.smsLogs.some(
          (l) =>
            l.centerId === cid &&
            l.studentId === rec.studentId &&
            l.groupId === g._id &&
            l.dateKey === date &&
            l.trigger === "attendance"
        );
        if (!alreadySent) {
          const st = store.students.find((s) => s._id === rec.studentId && s.centerId === cid);
          const phone = st?.parentPhone || st?.phone;
          if (st && phone) {
            const statusLabel = rec.status === "late" ? "kech qoldi" : "kelmadi";
            const msg = renderSmsTemplate(smsCfg.absentTemplate, {
              center: ctx.center.name,
              student: st.fullName,
              group: g.name,
              date,
              status: statusLabel,
            });
            store.smsLogs.unshift({
              _id: uid(),
              centerId: cid,
              studentId: st._id,
              studentName: st.fullName,
              phone,
              groupId: g._id,
              groupName: g.name,
              dateKey: date,
              trigger: "attendance",
              message: msg,
              status: "queued",
              createdAt: new Date().toISOString(),
            });
            smsSent += 1;
          }
        }
      }
    }
    addAudit(store, ctx.user._id, cid, "attendance", "group", g._id);
    saveStore(store);
    return { saved, smsSent } as unknown as T;
  }

  // SMS Notifications
  if (method === "GET" && pathname === "/sms") {
    if (ctx.role !== "admin" && ctx.role !== "manager") throw new ApiError("Ruxsat yo'q", 403);
    if (!ctx.center.settings.sms) ctx.center.settings.sms = defaultSmsSettings();
    const trigger = qs.get("trigger") || "";
    const q = (qs.get("q") || "").toLowerCase();
    const logs = store.smsLogs.filter(
      (l) =>
        l.centerId === cid &&
        (!trigger || l.trigger === trigger) &&
        (!q ||
          l.studentName.toLowerCase().includes(q) ||
          l.phone.toLowerCase().includes(q) ||
          l.message.toLowerCase().includes(q))
    );
    return {
      settings: ctx.center.settings.sms,
      logs,
      gatewayConfigured: false,
    } as unknown as T;
  }

  if (method === "PUT" && pathname === "/sms/settings") {
    if (ctx.role !== "admin" && ctx.role !== "manager") throw new ApiError("Ruxsat yo'q", 403);
    const cur = ctx.center.settings.sms || defaultSmsSettings();
    ctx.center.settings.sms = {
      enabled: body.enabled !== undefined ? !!body.enabled : cur.enabled,
      autoOnAbsent: body.autoOnAbsent !== undefined ? !!body.autoOnAbsent : cur.autoOnAbsent,
      autoOnLate: body.autoOnLate !== undefined ? !!body.autoOnLate : cur.autoOnLate,
      autoOnPayment: body.autoOnPayment !== undefined ? !!body.autoOnPayment : cur.autoOnPayment,
      absentTemplate: body.absentTemplate ? String(body.absentTemplate) : cur.absentTemplate,
      paymentTemplate: body.paymentTemplate ? String(body.paymentTemplate) : cur.paymentTemplate,
      debtTemplate: body.debtTemplate ? String(body.debtTemplate) : cur.debtTemplate,
    };
    addAudit(store, ctx.user._id, cid, "update", "sms_settings", cid);
    saveStore(store);
    return ctx.center.settings.sms as unknown as T;
  }

  if (method === "POST" && pathname === "/sms/send") {
    if (ctx.role !== "admin" && ctx.role !== "manager") throw new ApiError("Ruxsat yo'q", 403);
    const messageRaw = String(body.message || "").trim();
    if (!messageRaw) throw new ApiError("Xabar matni kiritilishi shart", 400);

    const targetType = String(body.targetType || "student");
    const recipients: Array<{ studentId?: string; studentName: string; phone: string; groupName?: string }> = [];

    if (targetType === "group" && body.groupId) {
      const grp = store.groups.find((g) => g._id === String(body.groupId) && g.centerId === cid);
      if (!grp) throw new ApiError("Guruh topilmadi", 404);
      for (const sid of grp.students) {
        const st = store.students.find((s) => s._id === sid && s.centerId === cid && s.status === "active");
        const phone = st?.parentPhone || st?.phone;
        if (st && phone) {
          recipients.push({ studentId: st._id, studentName: st.fullName, phone, groupName: grp.name });
        }
      }
    } else if (targetType === "custom" && body.phone) {
      recipients.push({
        studentName: String(body.recipientName || "Qabul qiluvchi"),
        phone: String(body.phone).trim(),
      });
    } else if (body.studentId) {
      const st = store.students.find((s) => s._id === String(body.studentId) && s.centerId === cid);
      const phone = st?.parentPhone || st?.phone;
      if (!st || !phone) throw new ApiError("O'quvchi telefon raqami topilmadi", 400);
      recipients.push({ studentId: st._id, studentName: st.fullName, phone });
    }

    if (recipients.length === 0) {
      throw new ApiError("Telefon raqami mavjud qabul qiluvchilar topilmadi", 400);
    }

    const sentItems = recipients.map((r) => {
      const msg = renderSmsTemplate(messageRaw, {
        center: ctx.center!.name,
        student: r.studentName,
        group: r.groupName || "",
        date: todayStr(),
      });
      const doc = {
        _id: uid(),
        centerId: cid,
        studentId: r.studentId,
        studentName: r.studentName,
        phone: r.phone,
        groupName: r.groupName,
        trigger: "manual" as const,
        message: msg,
        status: "queued" as const,
        createdAt: new Date().toISOString(),
      };
      store.smsLogs.unshift(doc);
      return doc;
    });
    addAudit(store, ctx.user._id, cid, "send", "sms");
    saveStore(store);
    return { count: sentItems.length, items: sentItems } as unknown as T;
  }

  if (method === "POST" && pathname === "/sms/remind-debtors") {
    if (ctx.role !== "admin" && ctx.role !== "manager") throw new ApiError("Ruxsat yo'q", 403);
    const smsCfg = ctx.center.settings.sms || defaultSmsSettings();
    const debtors = calcDebtors(store, cid, monthStr());
    if (debtors.length === 0) return { count: 0 } as unknown as T;
    let count = 0;
    for (const d of debtors) {
      const phone = d.parentPhone || d.phone;
      if (!phone) continue;
      const msg = renderSmsTemplate(smsCfg.debtTemplate, {
        center: ctx.center.name,
        student: d.fullName,
        group: d.groupName,
        debt: formatSomLocal(d.owed),
        date: todayStr(),
      });
      store.smsLogs.unshift({
        _id: uid(),
        centerId: cid,
        studentId: d.studentId,
        studentName: d.fullName,
        phone,
        groupId: d.groupId,
        groupName: d.groupName,
        trigger: "debt",
        message: msg,
        status: "queued",
        createdAt: new Date().toISOString(),
      });
      count += 1;
    }
    addAudit(store, ctx.user._id, cid, "remind_debtors", "sms");
    saveStore(store);
    return { count } as unknown as T;
  }

  if (method === "DELETE" && pathname.startsWith("/sms/")) {
    if (ctx.role !== "admin" && ctx.role !== "manager") throw new ApiError("Ruxsat yo'q", 403);
    const id = pathname.split("/").pop()!;
    const idx = store.smsLogs.findIndex((l) => l._id === id && l.centerId === cid);
    if (idx === -1) throw new ApiError("Topilmadi", 404);
    store.smsLogs.splice(idx, 1);
    saveStore(store);
    return { ok: true } as unknown as T;
  }

  // Student Rating & Scores
  if (method === "GET" && pathname === "/rating") {
    const groupIdFilter = qs.get("groupId") || "";
    const q = (qs.get("q") || "").toLowerCase();
    const sortKey = qs.get("sort") || "rating";

    const centerGroups = store.groups.filter(
      (g) =>
        g.centerId === cid &&
        g.status === "active" &&
        (ctx.role !== "teacher" || g.teacherId === ctx.user._id)
    );
    const allowedStudentIds =
      ctx.role === "teacher" ? new Set(centerGroups.flatMap((g) => g.students)) : null;

    let cStudents = store.students.filter((s) => s.centerId === cid && s.status === "active");
    if (allowedStudentIds) cStudents = cStudents.filter((s) => allowedStudentIds.has(s._id));
    if (groupIdFilter) {
      const grp = centerGroups.find((g) => g._id === groupIdFilter);
      const gSet = new Set(grp?.students || []);
      cStudents = cStudents.filter((s) => gSet.has(s._id));
    }
    if (q) {
      cStudents = cStudents.filter((s) => s.fullName.toLowerCase().includes(q));
    }

    const rows = cStudents.map((st) => {
      const stGroups = centerGroups.filter((g) => g.students.includes(st._id));
      const stAtt = store.attendances.filter(
        (a) => a.centerId === cid && a.studentId === st._id && (!groupIdFilter || a.groupId === groupIdFilter)
      );
      const presentCount = stAtt.filter((a) => a.status === "present").length;
      const lateCount = stAtt.filter((a) => a.status === "late").length;
      const absentCount = stAtt.filter((a) => a.status === "absent").length;
      const excusedCount = stAtt.filter((a) => a.status === "excused").length;
      const totalSessions = stAtt.length;
      const attendancePercent =
        totalSessions > 0
          ? Math.round(((presentCount + lateCount * 0.7 + excusedCount * 0.5) / totalSessions) * 100)
          : 0;

      const stScores = store.studentScores
        .filter(
          (sc) => sc.centerId === cid && sc.studentId === st._id && (!groupIdFilter || sc.groupId === groupIdFilter)
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((sc) => ({
          ...sc,
          groupName: store.groups.find((g) => g._id === sc.groupId)?.name,
        }));

      const scoresCount = stScores.length;
      const avgScore =
        scoresCount > 0
          ? Math.round(
              stScores.reduce((sum, sc) => sum + (sc.maxScore > 0 ? (sc.score / sc.maxScore) * 100 : sc.score), 0) /
                scoresCount
            )
          : 0;

      let rating = 0;
      if (scoresCount > 0 && totalSessions > 0) {
        rating = Math.round(avgScore * 0.6 + attendancePercent * 0.4);
      } else if (scoresCount > 0) {
        rating = avgScore;
      } else if (totalSessions > 0) {
        rating = attendancePercent;
      }

      const tier: "A'lochi" | "Faol" | "O'rta" | "E'tibor kerak" =
        rating >= 85 ? "A'lochi" : rating >= 70 ? "Faol" : rating >= 50 ? "O'rta" : "E'tibor kerak";

      return {
        rank: 0,
        studentId: st._id,
        fullName: st.fullName,
        phone: st.phone || st.parentPhone,
        groupNames: stGroups.map((g) => g.name),
        avgScore,
        scoresCount,
        attendancePercent,
        presentCount,
        lateCount,
        absentCount,
        totalSessions,
        rating,
        tier,
        recentScores: stScores,
      };
    });

    rows.sort((a, b) => {
      if (sortKey === "score") return b.avgScore - a.avgScore || b.rating - a.rating;
      if (sortKey === "attendance") return b.attendancePercent - a.attendancePercent || b.rating - a.rating;
      return b.rating - a.rating || b.avgScore - a.avgScore || b.attendancePercent - a.attendancePercent;
    });

    rows.forEach((r, idx) => {
      r.rank = idx + 1;
    });

    const totalStudents = rows.length;
    const avgRating = totalStudents
      ? Math.round(rows.reduce((s, r) => s + r.rating, 0) / totalStudents)
      : 0;
    const avgAttendance = totalStudents
      ? Math.round(rows.reduce((s, r) => s + r.attendancePercent, 0) / totalStudents)
      : 0;
    const scoredRows = rows.filter((r) => r.scoresCount > 0);
    const avgScore = scoredRows.length
      ? Math.round(scoredRows.reduce((s, r) => s + r.avgScore, 0) / scoredRows.length)
      : 0;

    return {
      items: rows,
      summary: {
        totalStudents,
        avgRating,
        avgAttendance,
        avgScore,
        topStudentName: rows[0]?.fullName,
      },
    } as unknown as T;
  }

  if (method === "POST" && pathname === "/rating/scores") {
    const studentId = String(body.studentId || "");
    const title = String(body.title || "").trim();
    const score = Number(body.score);
    const maxScore = Math.max(1, Number(body.maxScore) || 100);
    const st = store.students.find((s) => s._id === studentId && s.centerId === cid);
    if (!st) throw new ApiError("O'quvchi topilmadi", 404);
    if (!title) throw new ApiError("Mavzu yoki imtihon nomini kiriting", 400);
    if (!Number.isFinite(score) || score < 0 || score > maxScore) {
      throw new ApiError(`Ball 0 va ${maxScore} orasida bo'lishi kerak`, 400);
    }
    const doc = {
      _id: uid(),
      centerId: cid,
      studentId,
      groupId: body.groupId ? String(body.groupId) : undefined,
      title,
      score,
      maxScore,
      date: String(body.date || todayStr()),
      note: body.note ? String(body.note).trim() : undefined,
      createdAt: new Date().toISOString(),
    };
    store.studentScores.unshift(doc);
    addAudit(store, ctx.user._id, cid, "create", "student_score", doc._id);
    saveStore(store);
    return doc as unknown as T;
  }

  if (method === "POST" && pathname === "/rating/scores/bulk") {
    const groupId = String(body.groupId || "");
    const title = String(body.title || "").trim();
    const maxScore = Math.max(1, Number(body.maxScore) || 100);
    const date = String(body.date || todayStr());
    const items = Array.isArray(body.items) ? (body.items as Array<{ studentId?: string; score?: number | string; note?: string }>) : [];
    if (!title) throw new ApiError("Baholash nomini kiriting", 400);
    const grp = store.groups.find((g) => g._id === groupId && g.centerId === cid);
    if (!grp) throw new ApiError("Guruh topilmadi", 404);
    if (ctx.role === "teacher" && grp.teacherId !== ctx.user._id) throw new ApiError("Bu guruh sizniki emas", 403);
    let saved = 0;
    for (const item of items) {
      const val = Number(item.score);
      if (!item.studentId || !Number.isFinite(val) || val < 0 || val > maxScore) continue;
      store.studentScores.unshift({
        _id: uid(),
        centerId: cid,
        studentId: String(item.studentId),
        groupId: grp._id,
        title,
        score: val,
        maxScore,
        date,
        note: item.note ? String(item.note).trim() : undefined,
        createdAt: new Date().toISOString(),
      });
      saved += 1;
    }
    addAudit(store, ctx.user._id, cid, "bulk_score", "group", grp._id);
    saveStore(store);
    return { saved } as unknown as T;
  }

  if (method === "DELETE" && pathname.startsWith("/rating/scores/")) {
    const id = pathname.split("/").pop()!;
    const idx = store.studentScores.findIndex((s) => s._id === id && s.centerId === cid);
    if (idx === -1) throw new ApiError("Topilmadi", 404);
    store.studentScores.splice(idx, 1);
    saveStore(store);
    return { ok: true } as unknown as T;
  }

  // Center Settings
  if (method === "GET" && pathname === "/settings") {
    return { ...ctx.center, plan: store.plans.find((p) => p._id === ctx.center?.plan) || null } as unknown as T;
  }

  if (method === "PUT" && pathname === "/settings") {
    if (body.name !== undefined) ctx.center.name = String(body.name);
    if (body.phone !== undefined) ctx.center.phone = String(body.phone);
    if (body.address !== undefined) ctx.center.address = String(body.address);
    if (body.city !== undefined) ctx.center.city = String(body.city);
    const settingsObj = body.settings as { faceId?: { enabled?: boolean; requireBlink?: boolean; threshold?: number } } | undefined;
    if (settingsObj?.faceId) {
      const f = settingsObj.faceId;
      if (f.enabled !== undefined) ctx.center.settings.faceId.enabled = !!f.enabled;
      if (f.requireBlink !== undefined) ctx.center.settings.faceId.requireBlink = !!f.requireBlink;
      if (f.threshold !== undefined) {
        const t = Number(f.threshold);
        if (!(t >= 0.25 && t <= 0.65)) throw new ApiError("Aniqlik chegarasi 0.25 va 0.65 orasida bo'lsin", 400);
        ctx.center.settings.faceId.threshold = t;
      }
    }
    addAudit(store, ctx.user._id, cid, "update", "settings", cid);
    saveStore(store);
    return { ...ctx.center, plan: store.plans.find((p) => p._id === ctx.center?.plan) || null } as unknown as T;
  }

  throw new ApiError("Topilmadi", 404);
}
