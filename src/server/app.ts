import "dotenv/config";
import crypto from "crypto";
import express, { type Request, type Response, type NextFunction } from "express";
import { MongoClient, type Db } from "mongodb";

const JWT_SECRET = process.env.JWT_SECRET || "edumanager-preview-access-secret";
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "edumanager-preview-refresh-secret";
const DAY = 86400000;
const TZ = "Asia/Tashkent";

function todayStr() {
  return new Date().toLocaleDateString("en-CA", { timeZone: TZ });
}
function monthStr() {
  return todayStr().slice(0, 7);
}
function weekdayStr() {
  const days = ["Ya", "Du", "Se", "Ch", "Pa", "Ju", "Sh"];
  return days[new Date(todayStr() + "T12:00:00").getDay()];
}
function uid() {
  return crypto.randomBytes(12).toString("hex");
}
function hashPw(pw: string) {
  return crypto.createHash("sha256").update("edu-salt:" + pw).digest("hex");
}
function normalizeLogin(raw: unknown): string {
  return String(raw || "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .toLowerCase()
    .trim();
}

function signJwt(payload: Record<string, unknown>, secret: string, ttlSeconds: number) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

function verifyJwt(token: string, secret: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto.createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  if (sig !== expected) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof parsed.exp === "number" && parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface PlanDoc {
  _id: string;
  name: string;
  price: number;
  maxStudents: number;
  faceId: boolean;
  active: boolean;
  createdAt: string;
}

export interface SmsSettingsDoc {
  enabled: boolean;
  autoOnAbsent: boolean;
  autoOnLate: boolean;
  autoOnPayment: boolean;
  absentTemplate: string;
  paymentTemplate: string;
  debtTemplate: string;
}

function defaultSmsSettings(): SmsSettingsDoc {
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

export interface CenterDoc {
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
    };
    sms?: SmsSettingsDoc;
  };
}

export interface UserDoc {
  _id: string;
  name: string;
  login: string;
  phone?: string;
  passwordHash: string;
  role: "superadmin" | "admin" | "manager" | "teacher" | "student";
  centerId?: string;
  studentId?: string;
  active: boolean;
  refreshToken?: string;
  lastLoginAt?: string;
  createdAt: string;
}

export interface StudentDoc {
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
}

export interface GroupDoc {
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
}

export interface PaymentDoc {
  _id: string;
  centerId: string;
  studentId: string;
  groupId?: string;
  amount: number;
  method: "cash" | "card" | "click" | "payme" | "transfer";
  month: string;
  note?: string;
  createdAt: string;
}

export interface AttendanceDoc {
  _id: string;
  centerId: string;
  groupId: string;
  studentId: string;
  date: string;
  status: "present" | "late" | "absent" | "excused";
  method: "face" | "manual";
}

export interface PlatformPaymentDoc {
  _id: string;
  centerId: string;
  planId?: string;
  amount: number;
  months: number;
  method?: string;
  note?: string;
  paidAt: string;
  periodEnd: string;
}

export interface AuditLogDoc {
  _id: string;
  centerId?: string;
  userId?: string;
  action: string;
  entity: string;
  entityId?: string;
  ip: string;
  createdAt: string;
}

export interface TrialRequestDoc {
  _id: string;
  centerName: string;
  phone: string;
  city?: string;
  status: "new" | "contacted" | "approved" | "rejected";
  note?: string;
  createdAt: string;
}

export interface SmsLogDoc {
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
}

export interface StudentScoreDoc {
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
}

// Initial seed data
const planStartId = "plan_start";
const planStdId = "plan_std";
const planProId = "plan_pro";

let plans: PlanDoc[] = [
  { _id: planStartId, name: "Start", price: 149000, maxStudents: 50, faceId: false, active: true, createdAt: new Date(Date.now() - 90 * DAY).toISOString() },
  { _id: planStdId, name: "Standart", price: 299000, maxStudents: 150, faceId: false, active: true, createdAt: new Date(Date.now() - 90 * DAY).toISOString() },
  { _id: planProId, name: "Pro (Face ID)", price: 499000, maxStudents: 1000, faceId: true, active: true, createdAt: new Date(Date.now() - 90 * DAY).toISOString() },
];

const centerDemoId = "center_demo";
const centerBuxoroId = "center_buxoro";
const centerSamId = "center_sam";

let centers: CenterDoc[] = [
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
    settings: {
      faceId: { enabled: true, threshold: 0.38 },
      sms: defaultSmsSettings(),
    },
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
    settings: {
      faceId: { enabled: false, threshold: 0.38 },
      sms: defaultSmsSettings(),
    },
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
    settings: {
      faceId: { enabled: true, threshold: 0.38 },
      sms: defaultSmsSettings(),
    },
  },
];

const superId = "user_super";
const demoAdminId = "user_demo_admin";
const demoManagerId = "user_demo_mgr";
const madinaId = "user_madina";
const jasurId = "user_jasur";
const sarvarId = "user_sarvar";
const sIds = ["st_1", "st_2", "st_3", "st_4", "st_5", "st_6", "st_7", "st_8"];

let users: UserDoc[] = [
  {
    _id: superId,
    name: "SuperAdmin",
    login: "superadmin",
    phone: "+998 90 000 00 01",
    passwordHash: hashPw("laziz712."),
    role: "superadmin",
    active: true,
    lastLoginAt: new Date().toISOString(),
    createdAt: new Date(Date.now() - 90 * DAY).toISOString(),
  },
  {
    _id: demoAdminId,
    name: "Dilshod Abdullayev",
    login: "demo",
    phone: "+998 90 111 22 33",
    passwordHash: hashPw("demo12345"),
    role: "admin",
    centerId: centerDemoId,
    active: true,
    lastLoginAt: new Date(Date.now() - 3600000).toISOString(),
    createdAt: new Date(Date.now() - 45 * DAY).toISOString(),
  },
  {
    _id: demoManagerId,
    name: "Kamola Saidova",
    login: "kamola",
    phone: "+998 90 222 33 44",
    passwordHash: hashPw("demo12345"),
    role: "manager",
    centerId: centerDemoId,
    active: true,
    lastLoginAt: new Date(Date.now() - 86400000).toISOString(),
    createdAt: new Date(Date.now() - 30 * DAY).toISOString(),
  },
  {
    _id: madinaId,
    name: "Madina Karimova",
    login: "madina",
    phone: "+998 90 333 44 55",
    passwordHash: hashPw("demo12345"),
    role: "teacher",
    centerId: centerDemoId,
    active: true,
    lastLoginAt: new Date(Date.now() - 7200000).toISOString(),
    createdAt: new Date(Date.now() - 40 * DAY).toISOString(),
  },
  {
    _id: jasurId,
    name: "Jasur Toshmatov",
    login: "jasur",
    phone: "+998 90 444 55 66",
    passwordHash: hashPw("demo12345"),
    role: "teacher",
    centerId: centerDemoId,
    active: true,
    lastLoginAt: new Date(Date.now() - 172800000).toISOString(),
    createdAt: new Date(Date.now() - 35 * DAY).toISOString(),
  },
  {
    _id: sarvarId,
    name: "Sarvar Tursunov",
    login: "ziyo_admin",
    phone: "+998 91 404 55 66",
    passwordHash: hashPw("demo12345"),
    role: "admin",
    centerId: centerBuxoroId,
    active: true,
    lastLoginAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    createdAt: new Date(Date.now() - 9 * DAY).toISOString(),
  },
  {
    _id: "user_student_aziz",
    name: "Aziz Rahimov",
    login: "aziz",
    phone: "+998 90 501 11 22",
    passwordHash: hashPw("demo12345"),
    role: "student",
    centerId: centerDemoId,
    studentId: sIds[0],
    active: true,
    createdAt: new Date(Date.now() - 25 * DAY).toISOString(),
  },
];

let students: StudentDoc[] = [
  { _id: sIds[0], centerId: centerDemoId, fullName: "Aziz Rahimov", phone: "+998 90 501 11 22", parentPhone: "+998 90 501 00 01", status: "active", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 25 * DAY).toISOString() },
  { _id: sIds[1], centerId: centerDemoId, fullName: "Malika Nazarova", phone: "+998 90 502 22 33", parentPhone: "+998 90 502 00 02", status: "active", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 20 * DAY).toISOString() },
  { _id: sIds[2], centerId: centerDemoId, fullName: "Bekzod Ismoilov", phone: "+998 91 503 33 44", parentPhone: "+998 91 503 00 03", status: "active", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 12 * DAY).toISOString() },
  { _id: sIds[3], centerId: centerDemoId, fullName: "Zilola Qodirova", phone: "+998 93 504 44 55", parentPhone: "+998 93 504 00 04", status: "active", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 5 * DAY).toISOString() },
  { _id: sIds[4], centerId: centerDemoId, fullName: "Sardor Aliyev", phone: "+998 94 505 55 66", parentPhone: "+998 94 505 00 05", status: "active", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 3 * DAY).toISOString() },
  { _id: sIds[5], centerId: centerDemoId, fullName: "Shahnoza Mahmudova", phone: "+998 99 506 66 77", parentPhone: "+998 99 506 00 06", status: "frozen", note: "Imtihonlar sababli 2 hafta tanaffus", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 32 * DAY).toISOString() },
  { _id: sIds[6], centerId: centerBuxoroId, fullName: "Otabek Ergashev", phone: "+998 91 601 11 22", status: "active", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 7 * DAY).toISOString() },
  { _id: sIds[7], centerId: centerSamId, fullName: "Dildora Sobirova", phone: "+998 93 701 11 22", status: "active", faceConsent: false, hasFace: false, createdAt: new Date(Date.now() - 18 * DAY).toISOString() },
];

const todayWd = weekdayStr();
const g1Id = "grp_1";
const g2Id = "grp_2";
const g3Id = "grp_3";

let groups: GroupDoc[] = [
  {
    _id: g1Id,
    centerId: centerDemoId,
    name: "Ingliz tili B1",
    course: "General English",
    teacherId: madinaId,
    days: Array.from(new Set(["Du", "Ch", "Ju", todayWd])),
    time: "09:00",
    room: "2-xona",
    monthlyPrice: 850000,
    students: [sIds[0], sIds[1], sIds[2], sIds[3]],
    status: "active",
    createdAt: new Date(Date.now() - 40 * DAY).toISOString(),
  },
  {
    _id: g2Id,
    centerId: centerDemoId,
    name: "Frontend React",
    course: "Dasturlash",
    teacherId: jasurId,
    days: Array.from(new Set(["Se", "Pa", "Sh", todayWd])),
    time: "14:30",
    room: "4-xona (Lab)",
    monthlyPrice: 1200000,
    students: [sIds[2], sIds[4]],
    status: "active",
    createdAt: new Date(Date.now() - 28 * DAY).toISOString(),
  },
  {
    _id: g3Id,
    centerId: centerDemoId,
    name: "IELTS Intensive",
    course: "IELTS",
    teacherId: madinaId,
    days: ["Du", "Ch", "Ju"],
    time: "17:00",
    room: "1-xona",
    monthlyPrice: 950000,
    students: [sIds[1], sIds[3], sIds[4]],
    status: "active",
    createdAt: new Date(Date.now() - 15 * DAY).toISOString(),
  },
];

const curMonth = monthStr();
let payments: PaymentDoc[] = [
  { _id: "pay_1", centerId: centerDemoId, studentId: sIds[0], groupId: g1Id, amount: 850000, method: "click", month: curMonth, note: "To'liq to'lov", createdAt: new Date(Date.now() - 4 * DAY).toISOString() },
  { _id: "pay_2", centerId: centerDemoId, studentId: sIds[1], groupId: g1Id, amount: 850000, method: "cash", month: curMonth, createdAt: new Date(Date.now() - 3 * DAY).toISOString() },
  { _id: "pay_3", centerId: centerDemoId, studentId: sIds[2], groupId: g2Id, amount: 600000, method: "payme", month: curMonth, note: "Avans qismi", createdAt: new Date(Date.now() - 2 * DAY).toISOString() },
  { _id: "pay_4", centerId: centerDemoId, studentId: sIds[3], groupId: g3Id, amount: 950000, method: "card", month: curMonth, createdAt: new Date(Date.now() - 1 * DAY).toISOString() },
];

let attendances: AttendanceDoc[] = [
  { _id: "att_1", centerId: centerDemoId, groupId: g1Id, studentId: sIds[0], date: todayStr(), status: "present", method: "manual" },
  { _id: "att_2", centerId: centerDemoId, groupId: g1Id, studentId: sIds[1], date: todayStr(), status: "present", method: "manual" },
  { _id: "att_3", centerId: centerDemoId, groupId: g1Id, studentId: sIds[2], date: todayStr(), status: "late", method: "manual" },
  { _id: "att_4", centerId: centerDemoId, groupId: g1Id, studentId: sIds[3], date: todayStr(), status: "absent", method: "manual" },
];

let platformPayments: PlatformPaymentDoc[] = [
  { _id: "pp_1", centerId: centerDemoId, planId: planProId, amount: 499000, months: 1, method: "transfer", note: "Asosiy obuna", paidAt: new Date(Date.now() - 65 * DAY).toISOString(), periodEnd: new Date(Date.now() - 35 * DAY).toISOString() },
  { _id: "pp_2", centerId: centerDemoId, planId: planProId, amount: 499000, months: 1, method: "click", note: "Uzaytirish", paidAt: new Date(Date.now() - 34 * DAY).toISOString(), periodEnd: new Date(Date.now() - 4 * DAY).toISOString() },
  { _id: "pp_3", centerId: centerSamId, planId: planProId, amount: 499000, months: 1, method: "cash", paidAt: new Date(Date.now() - 26 * DAY).toISOString(), periodEnd: new Date(Date.now() + 4 * DAY).toISOString() },
  { _id: "pp_4", centerId: centerDemoId, planId: planProId, amount: 499000, months: 1, method: "payme", paidAt: new Date(Date.now() - 4 * DAY).toISOString(), periodEnd: new Date(Date.now() + 26 * DAY).toISOString() },
];

let auditLogs: AuditLogDoc[] = [
  { _id: "aud_1", centerId: centerDemoId, userId: demoAdminId, action: "login", entity: "user", entityId: demoAdminId, ip: "192.168.1.10", createdAt: new Date(Date.now() - 3600000).toISOString() },
  { _id: "aud_2", centerId: centerDemoId, userId: madinaId, action: "attendance", entity: "group", entityId: g1Id, ip: "192.168.1.24", createdAt: new Date(Date.now() - 1800000).toISOString() },
  { _id: "aud_3", centerId: centerDemoId, userId: demoManagerId, action: "create", entity: "payment", ip: "192.168.1.14", createdAt: new Date(Date.now() - 900000).toISOString() },
];

let trialRequests: TrialRequestDoc[] = [];

let smsLogs: SmsLogDoc[] = [
  {
    _id: "sms_1",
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
    _id: "sms_2",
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
];

let studentScores: StudentScoreDoc[] = [
  { _id: "sc_1", centerId: centerDemoId, studentId: sIds[0], groupId: g1Id, title: "Unit 4 Grammar Test", score: 94, maxScore: 100, date: new Date(Date.now() - 5 * DAY).toISOString().slice(0, 10), note: "A'lo natija", createdAt: new Date(Date.now() - 5 * DAY).toISOString() },
  { _id: "sc_2", centerId: centerDemoId, studentId: sIds[0], groupId: g1Id, title: "Speaking Practice", score: 90, maxScore: 100, date: new Date(Date.now() - 2 * DAY).toISOString().slice(0, 10), createdAt: new Date(Date.now() - 2 * DAY).toISOString() },
  { _id: "sc_3", centerId: centerDemoId, studentId: sIds[1], groupId: g1Id, title: "Unit 4 Grammar Test", score: 88, maxScore: 100, date: new Date(Date.now() - 5 * DAY).toISOString().slice(0, 10), createdAt: new Date(Date.now() - 5 * DAY).toISOString() },
  { _id: "sc_4", centerId: centerDemoId, studentId: sIds[1], groupId: g3Id, title: "IELTS Reading Mock", score: 86, maxScore: 100, date: new Date(Date.now() - 1 * DAY).toISOString().slice(0, 10), createdAt: new Date(Date.now() - 1 * DAY).toISOString() },
  { _id: "sc_5", centerId: centerDemoId, studentId: sIds[2], groupId: g2Id, title: "React Hooks Loyihasi", score: 92, maxScore: 100, date: new Date(Date.now() - 4 * DAY).toISOString().slice(0, 10), note: "Toza kod", createdAt: new Date(Date.now() - 4 * DAY).toISOString() },
  { _id: "sc_6", centerId: centerDemoId, studentId: sIds[2], groupId: g1Id, title: "Unit 4 Grammar Test", score: 78, maxScore: 100, date: new Date(Date.now() - 5 * DAY).toISOString().slice(0, 10), createdAt: new Date(Date.now() - 5 * DAY).toISOString() },
  { _id: "sc_7", centerId: centerDemoId, studentId: sIds[4], groupId: g2Id, title: "React Hooks Loyihasi", score: 84, maxScore: 100, date: new Date(Date.now() - 4 * DAY).toISOString().slice(0, 10), createdAt: new Date(Date.now() - 4 * DAY).toISOString() },
  { _id: "sc_8", centerId: centerDemoId, studentId: sIds[4], groupId: g3Id, title: "IELTS Reading Mock", score: 76, maxScore: 100, date: new Date(Date.now() - 1 * DAY).toISOString().slice(0, 10), createdAt: new Date(Date.now() - 1 * DAY).toISOString() },
  { _id: "sc_9", centerId: centerDemoId, studentId: sIds[3], groupId: g1Id, title: "Unit 4 Grammar Test", score: 71, maxScore: 100, date: new Date(Date.now() - 5 * DAY).toISOString().slice(0, 10), createdAt: new Date(Date.now() - 5 * DAY).toISOString() },
];

let globalSettings: {
  platformName: string;
  supportPhone: string;
  supportTelegram: string;
  trialDays: number;
} = {
  platformName: "EduManager",
  supportPhone: "+998 88 260 71 51",
  supportTelegram: "@lazizshavkatov712",
  trialDays: 14,
};

// MongoDB persistence layer
const gScope = globalThis as unknown as {
  __eduMongoClient?: MongoClient;
  __eduMongoDb?: Db;
  __eduMongoInitPromise?: Promise<void>;
  __eduMongoLastLoadAt?: number;
  __eduMongoSyncQueue?: Promise<void>;
  __eduMongoError?: string | null;
};

let mongoDb: Db | null = gScope.__eduMongoDb || null;
let mongoError: string | null = gScope.__eduMongoError || null;

async function replaceCollection<T extends { _id: string }>(db: Db, name: string, docs: T[]) {
  const col = db.collection<T>(name);
  if (docs.length === 0) {
    await col.deleteMany({});
    return;
  }
  const ops = docs.map((doc) => ({
    replaceOne: {
      filter: { _id: doc._id } as never,
      replacement: doc as never,
      upsert: true,
    },
  }));
  await col.bulkWrite(ops, { ordered: false });
  const ids = docs.map((d) => d._id);
  await col.deleteMany({ _id: { $nin: ids } } as never);
}

async function loadFromMongo(db: Db) {
  const [
    dbPlans,
    dbCenters,
    dbUsers,
    dbStudents,
    dbGroups,
    dbPayments,
    dbAttendances,
    dbPlatformPayments,
    dbAuditLogs,
    dbTrialRequests,
    dbSmsLogs,
    dbStudentScores,
    dbSettingsDoc,
  ] = await Promise.all([
    db.collection<PlanDoc>("plans").find({}).toArray(),
    db.collection<CenterDoc>("centers").find({}).toArray(),
    db.collection<UserDoc>("users").find({}).toArray(),
    db.collection<StudentDoc>("students").find({}).toArray(),
    db.collection<GroupDoc>("groups").find({}).toArray(),
    db.collection<PaymentDoc>("payments").find({}).toArray(),
    db.collection<AttendanceDoc>("attendances").find({}).toArray(),
    db.collection<PlatformPaymentDoc>("platform_payments").find({}).toArray(),
    db.collection<AuditLogDoc>("audit_logs").find({}).toArray(),
    db.collection<TrialRequestDoc>("trial_requests").find({}).toArray(),
    db.collection<SmsLogDoc>("sms_logs").find({}).toArray(),
    db.collection<StudentScoreDoc>("student_scores").find({}).toArray(),
    db.collection<{ _id: string; platformName: string; supportPhone: string; supportTelegram: string; trialDays: number }>("app_settings").findOne({ _id: "global" }),
  ]);

  plans = dbPlans;
  centers = dbCenters;
  users = dbUsers;
  students = dbStudents;
  groups = dbGroups;
  payments = dbPayments;
  attendances = dbAttendances;
  platformPayments = dbPlatformPayments;
  auditLogs = dbAuditLogs;
  trialRequests = dbTrialRequests;
  smsLogs = dbSmsLogs;
  studentScores = dbStudentScores;
  if (dbSettingsDoc) {
    globalSettings = {
      platformName: dbSettingsDoc.platformName || "EduManager",
      supportPhone: dbSettingsDoc.supportPhone || "+998 88 260 71 51",
      supportTelegram: dbSettingsDoc.supportTelegram || "@lazizshavkatov712",
      trialDays: Number(dbSettingsDoc.trialDays) || 14,
    };
  }
  gScope.__eduMongoLastLoadAt = Date.now();
}

async function syncMongoNow() {
  if (!mongoDb) return;
  const db = mongoDb;
  await Promise.all([
    replaceCollection(db, "plans", plans),
    replaceCollection(db, "centers", centers),
    replaceCollection(db, "users", users),
    replaceCollection(db, "students", students),
    replaceCollection(db, "groups", groups),
    replaceCollection(db, "payments", payments),
    replaceCollection(db, "attendances", attendances),
    replaceCollection(db, "platform_payments", platformPayments),
    replaceCollection(db, "audit_logs", auditLogs.slice(0, 500)),
    replaceCollection(db, "trial_requests", trialRequests),
    replaceCollection(db, "sms_logs", smsLogs.slice(0, 500)),
    replaceCollection(db, "student_scores", studentScores),
    db.collection<{ _id: string }>("app_settings").replaceOne(
      { _id: "global" },
      { _id: "global", ...globalSettings },
      { upsert: true }
    ),
  ]);
  gScope.__eduMongoLastLoadAt = Date.now();
}

function enqueueMongoSync(): Promise<void> {
  if (!mongoDb) return Promise.resolve();
  const prev = gScope.__eduMongoSyncQueue || Promise.resolve();
  const next = prev.then(() => syncMongoNow()).catch((err) => {
    console.error("MongoDB sync error:", err);
  });
  gScope.__eduMongoSyncQueue = next;
  return next;
}

export async function ensureDbReady(forceRefresh = false): Promise<void> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    mongoError = null;
    gScope.__eduMongoError = null;
    return;
  }

  if (!gScope.__eduMongoInitPromise) {
    gScope.__eduMongoInitPromise = (async () => {
      try {
        const client = new MongoClient(uri, {
          maxPoolSize: 10,
          serverSelectionTimeoutMS: 4500,
          connectTimeoutMS: 4500,
        });
        await client.connect();
        const dbName = process.env.MONGODB_DB?.trim() || "edumanager";
        const db = client.db(dbName);
        gScope.__eduMongoClient = client;
        gScope.__eduMongoDb = db;
        gScope.__eduMongoError = null;
        mongoDb = db;
        mongoError = null;

        const existingUsersCount = await db.collection("users").countDocuments();
        if (existingUsersCount === 0) {
          await syncMongoNow();
          console.log(`MongoDB connected (${dbName}) and seeded with initial data.`);
        } else {
          await loadFromMongo(db);
          console.log(`MongoDB connected (${dbName}) and loaded existing data.`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error("MongoDB connection failed, running in memory mode:", msg);
        gScope.__eduMongoInitPromise = undefined;
        gScope.__eduMongoError = msg;
        mongoError = msg;
        mongoDb = null;
      }
    })();
  }

  await gScope.__eduMongoInitPromise;
  if (mongoDb && (forceRefresh || Date.now() - (gScope.__eduMongoLastLoadAt || 0) > 250)) {
    await (gScope.__eduMongoSyncQueue || Promise.resolve());
    await loadFromMongo(mongoDb);
  }
}

let eskizTokenCache: { token: string; expiresAt: number } | null = null;

function formatSomServer(n: number): string {
  return (n || 0).toLocaleString("ru-RU").replace(/\u00a0/g, " ") + " so'm";
}

function renderSmsTemplate(tpl: string, vars: Record<string, string>): string {
  let out = tpl;
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{${k}}`).join(v);
  }
  return out.trim();
}

function isGatewayConfigured(): boolean {
  return Boolean(
    process.env.SMS_WEBHOOK_URL ||
      (process.env.ESKIZ_EMAIL && process.env.ESKIZ_PASSWORD)
  );
}

async function dispatchSmsGateway(phone: string, message: string): Promise<{ status: "sent" | "queued" | "failed"; provider?: string }> {
  const cleanPhone = phone.replace(/[^\d]/g, "");
  if (!cleanPhone || cleanPhone.length < 9) {
    return { status: "failed" };
  }

  if (process.env.SMS_WEBHOOK_URL) {
    try {
      const resp = await fetch(process.env.SMS_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanPhone, message }),
      });
      return { status: resp.ok ? "sent" : "failed", provider: "webhook" };
    } catch {
      return { status: "failed", provider: "webhook" };
    }
  }

  if (process.env.ESKIZ_EMAIL && process.env.ESKIZ_PASSWORD) {
    try {
      if (!eskizTokenCache || Date.now() >= eskizTokenCache.expiresAt) {
        const authRes = await fetch("https://notify.eskiz.uz/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: process.env.ESKIZ_EMAIL,
            password: process.env.ESKIZ_PASSWORD,
          }),
        });
        const authData = (await authRes.json().catch(() => ({}))) as { data?: { token?: string } };
        if (authData?.data?.token) {
          eskizTokenCache = {
            token: authData.data.token,
            expiresAt: Date.now() + 25 * DAY,
          };
        }
      }
      if (!eskizTokenCache?.token) return { status: "failed", provider: "eskiz" };
      const sendRes = await fetch("https://notify.eskiz.uz/api/message/sms/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${eskizTokenCache.token}`,
        },
        body: JSON.stringify({
          mobile_phone: cleanPhone,
          message,
          from: process.env.ESKIZ_FROM || "4546",
        }),
      });
      return { status: sendRes.ok ? "sent" : "failed", provider: "eskiz" };
    } catch {
      return { status: "failed", provider: "eskiz" };
    }
  }

  return { status: "queued" };
}

async function createAndDispatchSms(entry: Omit<SmsLogDoc, "_id" | "status" | "createdAt">): Promise<SmsLogDoc> {
  const res = await dispatchSmsGateway(entry.phone, entry.message);
  const doc: SmsLogDoc = {
    ...entry,
    _id: uid(),
    status: res.status,
    provider: res.provider,
    createdAt: new Date().toISOString(),
  };
  smsLogs.unshift(doc);
  return doc;
}

function addAudit(req: AuthedReq, action: string, entity: string, entityId?: string, centerOverride?: string) {
  auditLogs.unshift({
    _id: uid(),
    centerId: centerOverride ?? req.centerId ?? undefined,
    userId: req.user?._id,
    action,
    entity,
    entityId,
    ip: req.ip || "127.0.0.1",
    createdAt: new Date().toISOString(),
  });
}

interface AuthedReq extends Request {
  user?: UserDoc;
  impersonating?: boolean;
  centerId?: string | null;
  role?: UserDoc["role"];
  center?: CenterDoc;
}

function authMiddleware(req: AuthedReq, res: Response, next: NextFunction) {
  const h = req.headers.authorization || "";
  if (!h.startsWith("Bearer ")) {
    res.status(401).json({ message: "Kirish talab qilinadi" });
    return;
  }
  const p = verifyJwt(h.slice(7), JWT_SECRET);
  if (!p || typeof p.sub !== "string") {
    res.status(401).json({ message: "Token yaroqsiz" });
    return;
  }
  const user = users.find((u) => u._id === p.sub);
  if (!user || !user.active) {
    res.status(401).json({ message: "Foydalanuvchi topilmadi" });
    return;
  }
  req.user = user;
  req.impersonating = !!p.imp;
  const cid = user.role === "superadmin" ? (p.imp as string | undefined) : user.centerId;
  req.centerId = cid || null;
  req.role = req.impersonating ? "admin" : user.role;

  if (req.centerId) {
    const c = centers.find((x) => x._id === req.centerId);
    if (!c) {
      res.status(403).json({ message: "Markaz topilmadi" });
      return;
    }
    if (!req.impersonating) {
      if (c.status === "blocked") {
        res.status(403).json({ message: "Markaz bloklangan. Qo'llab-quvvatlashga murojaat qiling" });
        return;
      }
      const ends = c.status === "trial" ? c.trialEndsAt : c.subscriptionEndsAt;
      if (ends && new Date(ends) < new Date() && req.method !== "GET") {
        res.status(402).json({ message: "Obuna muddati tugagan" });
        return;
      }
    }
    req.center = c;
  }
  next();
}

const allow = (...roles: Array<UserDoc["role"]>) => (req: AuthedReq, res: Response, next: NextFunction) => {
  if (req.role && roles.includes(req.role)) next();
  else res.status(403).json({ message: "Ruxsat yo'q" });
};

const needCenter = (req: AuthedReq, res: Response, next: NextFunction) => {
  if (req.centerId) next();
  else res.status(400).json({ message: "Markaz tanlanmagan" });
};

const superOnly = (req: AuthedReq, res: Response, next: NextFunction) => {
  if (req.user?.role === "superadmin" && !req.impersonating) next();
  else res.status(403).json({ message: "Faqat SuperAdmin uchun" });
};

function calcDebtors(centerId: string, month: string) {
  const activeGroups = groups.filter((g) => g.centerId === centerId && g.status === "active");
  const sMap = new Map(students.filter((s) => s.centerId === centerId && s.status === "active").map((s) => [s._id, s]));
  const pMap = new Map<string, number>();
  for (const p of payments) {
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

export const app = express();
app.use(express.json({ limit: "4mb" }));

// CORS headers in case separate frontend points via VITE_API_URL
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin || "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});

// Ensure MongoDB state is fresh and flush mutations before returning response
app.use("/api", async (req, res, next) => {
  const isMut = ["POST", "PUT", "DELETE"].includes(req.method);
  await ensureDbReady(isMut);
  if (mongoDb && isMut) {
    const origJson = res.json.bind(res);
    res.json = ((payload: unknown) => {
      if (res.statusCode < 400) {
        enqueueMongoSync()
          .then(() => origJson(payload))
          .catch(() => origJson(payload));
      } else {
        origJson(payload);
      }
      return res;
    }) as typeof res.json;
  }
  next();
});

app.get("/api/health", (_req, res) =>
  res.json({ ok: true, database: mongoDb ? "mongodb" : "memory", error: mongoError || undefined })
);

app.get("/api/public/settings", (_req, res) => {
  res.json(globalSettings);
});

app.post("/api/public/trial-request", (req, res) => {
  const centerName = String(req.body.centerName || "").trim();
  const phone = String(req.body.phone || "").trim();
  const city = String(req.body.city || "").trim();
  if (!centerName || phone.replace(/\s+/g, "").length < 9) {
    res.status(400).json({ message: "Iltimos, markaz nomi va to'g'ri telefon raqamini kiriting." });
    return;
  }
  const item: TrialRequestDoc = {
    _id: uid(),
    centerName,
    phone,
    city,
    status: "new",
    createdAt: new Date().toISOString(),
  };
  trialRequests.unshift(item);
  res.status(201).json({ ok: true, id: item._id });
});

// Auth routes
app.post("/api/auth/login", (req, res) => {
  const login = normalizeLogin(req.body.login);
  const password = String(req.body.password || "");
  const u = users.find((x) => normalizeLogin(x.login) === login);
  if (!u || !u.active || u.passwordHash !== hashPw(password)) {
    res.status(401).json({ message: "Login yoki parol noto'g'ri" });
    return;
  }
  if (u.centerId) {
    const c = centers.find((x) => x._id === u.centerId);
    if (c?.status === "blocked") {
      res.status(403).json({ message: "Markaz bloklangan. Qo'llab-quvvatlashga murojaat qiling" });
      return;
    }
  }
  const accessToken = signJwt({ sub: u._id }, JWT_SECRET, 900);
  const refreshToken = signJwt({ sub: u._id }, JWT_REFRESH_SECRET, 7 * 86400);
  u.lastLoginAt = new Date().toISOString();
  u.refreshToken = refreshToken;
  addAudit({ user: u, centerId: u.centerId || null, ip: req.ip } as AuthedReq, "login", "user", u._id);
  res.json({ accessToken, refreshToken });
});

app.post("/api/auth/refresh", (req, res) => {
  const rt = String(req.body.refreshToken || "");
  const p = verifyJwt(rt, JWT_REFRESH_SECRET);
  if (!p || typeof p.sub !== "string") {
    res.status(401).json({ message: "Sessiya tugagan" });
    return;
  }
  const u = users.find((x) => x._id === p.sub);
  if (!u || !u.active || u.refreshToken !== rt) {
    res.status(401).json({ message: "Sessiya tugagan" });
    return;
  }
  const accessToken = signJwt({ sub: u._id }, JWT_SECRET, 900);
  const refreshToken = signJwt({ sub: u._id }, JWT_REFRESH_SECRET, 7 * 86400);
  u.refreshToken = refreshToken;
  res.json({ accessToken, refreshToken });
});

app.post("/api/auth/logout", authMiddleware, (req: AuthedReq, res) => {
  if (req.user) req.user.refreshToken = undefined;
  res.json({ ok: true });
});

app.get("/api/auth/me", authMiddleware, (req: AuthedReq, res) => {
  const u = req.user!;
  res.json({
    user: {
      _id: u._id,
      name: u.name,
      login: u.login,
      phone: u.phone,
      role: req.role,
      realRole: u.role,
      studentId: u.studentId,
    },
    impersonating: !!req.impersonating,
    center: req.center ? { _id: req.center._id, name: req.center.name, status: req.center.status } : null,
  });
});

app.post("/api/auth/password", authMiddleware, (req: AuthedReq, res) => {
  const { oldPassword, newPassword } = req.body;
  const minLen = req.user!.role === "student" ? 6 : 8;
  if (!newPassword || String(newPassword).length < minLen) {
    res.status(400).json({ message: `Yangi parol kamida ${minLen} belgi bo'lsin` });
    return;
  }
  if (req.user!.passwordHash !== hashPw(String(oldPassword || ""))) {
    res.status(400).json({ message: "Eski parol noto'g'ri" });
    return;
  }
  req.user!.passwordHash = hashPw(String(newPassword));
  res.json({ ok: true });
});

// SuperAdmin routes
app.get("/api/super/stats", authMiddleware, superOnly, (_req, res) => {
  const now = Date.now();
  const monthPrefix = monthStr();
  const counts = { trial: 0, active: 0, blocked: 0 };
  let mrr = 0;
  for (const c of centers) {
    counts[c.status] += 1;
    if (c.status === "active" && c.plan) {
      const p = plans.find((x) => x._id === c.plan);
      mrr += p?.price || 0;
    }
  }
  const expiring = centers
    .filter((c) => {
      if (c.status === "blocked") return false;
      const dt = c.status === "trial" ? c.trialEndsAt : c.subscriptionEndsAt;
      return dt && new Date(dt).getTime() <= now + 7 * DAY;
    })
    .map((c) => ({ _id: c._id, name: c.name, status: c.status, trialEndsAt: c.trialEndsAt, subscriptionEndsAt: c.subscriptionEndsAt, phone: c.phone }));

  const revMap = new Map<string, number>();
  for (const p of platformPayments) {
    const k = p.paidAt.slice(0, 7);
    revMap.set(k, (revMap.get(k) || 0) + p.amount);
  }
  const revenue = Array.from(revMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([_id, sum]) => ({ _id, sum }));

  res.json({
    centers: counts,
    students: students.length,
    users: users.filter((u) => u.role !== "superadmin").length,
    newCenters: centers.filter((c) => c.createdAt.startsWith(monthPrefix)).length,
    mrr,
    expiring,
    revenue,
    trialRequestsNew: trialRequests.filter((r) => r.status === "new").length,
  });
});

app.get("/api/super/centers", authMiddleware, superOnly, (req, res) => {
  const q = String(req.query.q || "").toLowerCase();
  const st = String(req.query.status || "");
  const filtered = centers
    .filter((c) => (!st || c.status === st) && (!q || [c.name, c.ownerName, c.phone, c.city].some((v) => v?.toLowerCase().includes(q))))
    .map((c) => ({
      ...c,
      plan: plans.find((p) => p._id === c.plan) || null,
      studentCount: students.filter((s) => s.centerId === c._id).length,
    }));
  res.json({ items: filtered, total: filtered.length });
});

app.get("/api/super/centers/:id", authMiddleware, superOnly, (req, res) => {
  const c = centers.find((x) => x._id === req.params.id);
  if (!c) {
    res.status(404).json({ message: "Markaz topilmadi" });
    return;
  }
  const owners = users.filter((u) => u.centerId === c._id && u.role === "admin").map(({ passwordHash: _p, refreshToken: _r, ...u }) => u);
  const cStudents = students.filter((s) => s.centerId === c._id).length;
  const cGroups = groups.filter((g) => g.centerId === c._id).length;
  const cTeachers = users.filter((u) => u.centerId === c._id && u.role === "teacher").length;
  const cPayments = platformPayments.filter((p) => p.centerId === c._id).sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const cHistory = auditLogs
    .filter((h) => h.centerId === c._id)
    .slice(0, 50)
    .map((h) => ({ ...h, userId: users.find((u) => u._id === h.userId) ? { name: users.find((u) => u._id === h.userId)!.name } : null }));
  const lastUser = users.filter((u) => u.centerId === c._id && u.lastLoginAt).sort((a, b) => (b.lastLoginAt || "").localeCompare(a.lastLoginAt || ""))[0];
  res.json({
    center: { ...c, plan: plans.find((p) => p._id === c.plan) || null },
    owners,
    counts: { students: cStudents, groups: cGroups, teachers: cTeachers },
    payments: cPayments,
    history: cHistory,
    lastLoginAt: lastUser?.lastLoginAt,
  });
});

app.post("/api/super/centers", authMiddleware, superOnly, (req: AuthedReq, res) => {
  const b = req.body;
  if (!b.name || !b.adminLogin || !b.adminPassword) {
    res.status(400).json({ message: "Nom, admin login va parol kerak" });
    return;
  }
  if (String(b.adminPassword).length < 8) {
    res.status(400).json({ message: "Parol kamida 8 belgi bo'lsin" });
    return;
  }
  const login = normalizeLogin(b.adminLogin);
  if (!login || users.some((u) => normalizeLogin(u.login) === login)) {
    res.status(409).json({ message: "Bunday login allaqachon mavjud" });
    return;
  }
  const days = Number(globalSettings.trialDays) || 14;
  const newCenter: CenterDoc = {
    _id: uid(),
    name: String(b.name).trim(),
    ownerName: b.ownerName,
    phone: b.phone,
    address: b.address,
    city: b.city,
    plan: b.planId || planStartId,
    status: "trial",
    trialEndsAt: new Date(Date.now() + days * DAY).toISOString(),
    createdAt: new Date().toISOString(),
    settings: {
      faceId: { enabled: true, threshold: 0.38 },
      sms: defaultSmsSettings(),
    },
  };
  centers.unshift(newCenter);
  users.push({
    _id: uid(),
    name: b.adminName || b.ownerName || b.name,
    login,
    phone: b.phone,
    role: "admin",
    centerId: newCenter._id,
    passwordHash: hashPw(String(b.adminPassword)),
    active: true,
    createdAt: new Date().toISOString(),
  });
  addAudit(req, "create", "center", newCenter._id);
  res.status(201).json(newCenter);
});

app.put("/api/super/centers/:id", authMiddleware, superOnly, (req: AuthedReq, res) => {
  const c = centers.find((x) => x._id === req.params.id);
  if (!c) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  if (req.body.name !== undefined) c.name = req.body.name;
  if (req.body.ownerName !== undefined) c.ownerName = req.body.ownerName;
  if (req.body.phone !== undefined) c.phone = req.body.phone;
  if (req.body.address !== undefined) c.address = req.body.address;
  if (req.body.city !== undefined) c.city = req.body.city;
  if (req.body.planId) c.plan = req.body.planId;
  addAudit(req, "update", "center", c._id, c._id);
  res.json(c);
});

app.post("/api/super/centers/:id/block", authMiddleware, superOnly, (req: AuthedReq, res) => {
  const c = centers.find((x) => x._id === req.params.id);
  if (!c) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  c.status = "blocked";
  c.blockReason = req.body.reason || "";
  addAudit(req, "block", "center", c._id, c._id);
  res.json(c);
});

app.post("/api/super/centers/:id/unblock", authMiddleware, superOnly, (req: AuthedReq, res) => {
  const c = centers.find((x) => x._id === req.params.id);
  if (!c) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  c.status = "active";
  c.blockReason = undefined;
  addAudit(req, "unblock", "center", c._id, c._id);
  res.json(c);
});

app.delete("/api/super/centers/:id", authMiddleware, superOnly, (req: AuthedReq, res) => {
  const idx = centers.findIndex((x) => x._id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  const [removed] = centers.splice(idx, 1);
  const cid = removed._id;
  users = users.filter((u) => u.centerId !== cid);
  students = students.filter((s) => s.centerId !== cid);
  groups = groups.filter((g) => g.centerId !== cid);
  payments = payments.filter((p) => p.centerId !== cid);
  attendances = attendances.filter((a) => a.centerId !== cid);
  platformPayments = platformPayments.filter((p) => p.centerId !== cid);
  smsLogs = smsLogs.filter((s) => s.centerId !== cid);
  studentScores = studentScores.filter((s) => s.centerId !== cid);
  addAudit(req, "delete", "center", removed._id);
  res.json({ ok: true });
});

app.post("/api/super/import-store", authMiddleware, superOnly, (req: AuthedReq, res) => {
  const raw = req.body as Record<string, unknown>;
  if (!raw || !Array.isArray(raw.centers) || !Array.isArray(raw.users)) {
    res.status(400).json({ message: "Ma'lumot formati noto'g'ri" });
    return;
  }
  const activeSuper = req.user!;
  if (Array.isArray(raw.plans)) plans = raw.plans as PlanDoc[];
  centers = (raw.centers as CenterDoc[]).map((c) => ({
    ...c,
    settings: {
      faceId: {
        enabled: c.settings?.faceId?.enabled !== false,
        threshold: Number(c.settings?.faceId?.threshold) || 0.38,
      },
      sms: c.settings?.sms || defaultSmsSettings(),
    },
  }));
  const importedUsers = (raw.users as Array<UserDoc & { password?: string }>).map((u) => {
    const { password, ...rest } = u;
    const passwordHash = rest.passwordHash || (password ? hashPw(String(password)) : hashPw("demo12345"));
    return {
      ...rest,
      login: normalizeLogin(rest.login),
      passwordHash,
      active: rest.active !== false,
    } as UserDoc;
  });
  if (!importedUsers.some((u) => u._id === activeSuper._id)) {
    const existingSuperIdx = importedUsers.findIndex((u) => u.role === "superadmin");
    if (existingSuperIdx !== -1) {
      importedUsers[existingSuperIdx] = { ...importedUsers[existingSuperIdx], _id: activeSuper._id, refreshToken: activeSuper.refreshToken };
    } else {
      importedUsers.unshift(activeSuper);
    }
  }
  users = importedUsers;
  if (Array.isArray(raw.students)) students = raw.students as StudentDoc[];
  if (Array.isArray(raw.groups)) groups = raw.groups as GroupDoc[];
  if (Array.isArray(raw.payments)) payments = raw.payments as PaymentDoc[];
  if (Array.isArray(raw.attendances)) attendances = raw.attendances as AttendanceDoc[];
  if (Array.isArray(raw.platformPayments)) platformPayments = raw.platformPayments as PlatformPaymentDoc[];
  if (Array.isArray(raw.auditLogs)) auditLogs = raw.auditLogs as AuditLogDoc[];
  if (Array.isArray(raw.trialRequests)) trialRequests = raw.trialRequests as TrialRequestDoc[];
  if (Array.isArray(raw.smsLogs)) smsLogs = raw.smsLogs as SmsLogDoc[];
  if (Array.isArray(raw.studentScores)) studentScores = raw.studentScores as StudentScoreDoc[];
  if (raw.globalSettings && typeof raw.globalSettings === "object") {
    const gs = raw.globalSettings as Partial<typeof globalSettings>;
    globalSettings = {
      platformName: gs.platformName || globalSettings.platformName,
      supportPhone: gs.supportPhone || globalSettings.supportPhone,
      supportTelegram: gs.supportTelegram || globalSettings.supportTelegram,
      trialDays: Number(gs.trialDays) || globalSettings.trialDays,
    };
  }
  addAudit(req, "import", "store", activeSuper._id);
  res.json({ ok: true, centers: centers.length, users: users.length });
});

app.post("/api/super/centers/:id/impersonate", authMiddleware, superOnly, (req: AuthedReq, res) => {
  const c = centers.find((x) => x._id === req.params.id);
  if (!c) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  addAudit(req, "impersonate", "center", c._id, c._id);
  res.json({ accessToken: signJwt({ sub: req.user!._id, imp: c._id }, JWT_SECRET, 3600) });
});

app.get("/api/super/plans", authMiddleware, superOnly, (_req, res) => {
  const items = [...plans].sort((a, b) => a.price - b.price);
  res.json({ items, total: items.length });
});
app.post("/api/super/plans", authMiddleware, superOnly, (req: AuthedReq, res) => {
  const p: PlanDoc = {
    _id: uid(),
    name: String(req.body.name || "Yangi tarif"),
    price: Number(req.body.price) || 0,
    maxStudents: Number(req.body.maxStudents) || 100,
    faceId: !!req.body.faceId,
    active: req.body.active !== false,
    createdAt: new Date().toISOString(),
  };
  plans.push(p);
  addAudit(req, "create", "plan", p._id);
  res.status(201).json(p);
});
app.put("/api/super/plans/:id", authMiddleware, superOnly, (req, res) => {
  const p = plans.find((x) => x._id === req.params.id);
  if (!p) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  if (req.body.name !== undefined) p.name = req.body.name;
  if (req.body.price !== undefined) p.price = Number(req.body.price);
  if (req.body.maxStudents !== undefined) p.maxStudents = Number(req.body.maxStudents);
  if (req.body.faceId !== undefined) p.faceId = !!req.body.faceId;
  if (req.body.active !== undefined) p.active = !!req.body.active;
  res.json(p);
});
app.delete("/api/super/plans/:id", authMiddleware, superOnly, (req, res) => {
  if (centers.some((c) => c.plan === req.params.id)) {
    res.status(400).json({ message: "Bu tarifdan foydalanayotgan markazlar bor" });
    return;
  }
  const idx = plans.findIndex((x) => x._id === req.params.id);
  if (idx !== -1) plans.splice(idx, 1);
  res.json({ ok: true });
});

app.get("/api/super/platform-payments", authMiddleware, superOnly, (req, res) => {
  const cid = req.query.centerId ? String(req.query.centerId) : "";
  const items = platformPayments
    .filter((p) => !cid || p.centerId === cid)
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt))
    .map((p) => ({
      ...p,
      centerId: centers.find((c) => c._id === p.centerId) ? { _id: p.centerId, name: centers.find((c) => c._id === p.centerId)!.name } : null,
      planId: plans.find((pl) => pl._id === p.planId) ? { _id: p.planId, name: plans.find((pl) => pl._id === p.planId)!.name } : null,
    }));
  res.json({ items, total: items.length });
});

app.post("/api/super/platform-payments", authMiddleware, superOnly, (req: AuthedReq, res) => {
  const { centerId, planId, amount, months = 1, method, note } = req.body;
  const c = centers.find((x) => x._id === centerId);
  if (!c) {
    res.status(404).json({ message: "Markaz topilmadi" });
    return;
  }
  const m = Math.max(1, Math.min(24, Number(months) || 1));
  const base = c.subscriptionEndsAt && new Date(c.subscriptionEndsAt).getTime() > Date.now()
    ? new Date(c.subscriptionEndsAt).getTime()
    : Date.now();
  const periodEnd = new Date(base + m * 30 * DAY).toISOString();
  const p: PlatformPaymentDoc = {
    _id: uid(),
    centerId: c._id,
    planId: planId || c.plan,
    amount: Number(amount) || 0,
    months: m,
    method: method || "cash",
    note,
    paidAt: new Date().toISOString(),
    periodEnd,
  };
  platformPayments.unshift(p);
  c.subscriptionEndsAt = periodEnd;
  c.status = "active";
  if (planId) c.plan = planId;
  addAudit(req, "platform_payment", "center", c._id, c._id);
  res.status(201).json(p);
});

app.get("/api/super/users", authMiddleware, superOnly, (req, res) => {
  const q = String(req.query.q || "").toLowerCase();
  const role = String(req.query.role || "");
  const items = users
    .filter((u) => u.role !== "superadmin" && (!role || u.role === role) && (!q || [u.name, u.login, u.phone].some((v) => v?.toLowerCase().includes(q))))
    .map(({ passwordHash: _p, refreshToken: _r, ...u }) => ({
      ...u,
      centerId: centers.find((c) => c._id === u.centerId) ? { _id: u.centerId, name: centers.find((c) => c._id === u.centerId)!.name } : null,
    }));
  res.json({ items, total: items.length });
});

app.put("/api/super/users/:id", authMiddleware, superOnly, (req: AuthedReq, res) => {
  const u = users.find((x) => x._id === req.params.id && x.role !== "superadmin");
  if (!u) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  if (req.body.active !== undefined) u.active = !!req.body.active;
  if (req.body.password) {
    const minLen = u.role === "student" ? 6 : 8;
    if (String(req.body.password).length < minLen) {
      res.status(400).json({ message: `Parol kamida ${minLen} belgi bo'lsin` });
      return;
    }
    u.passwordHash = hashPw(String(req.body.password));
    u.refreshToken = undefined;
  }
  addAudit(req, "update", "user", u._id, u.centerId);
  res.json({ ok: true });
});

app.get("/api/super/audit", authMiddleware, superOnly, (req, res) => {
  const cid = req.query.centerId ? String(req.query.centerId) : "";
  const items = auditLogs
    .filter((h) => !cid || h.centerId === cid)
    .slice(0, 200)
    .map((h) => {
      const u = users.find((x) => x._id === h.userId);
      const c = centers.find((x) => x._id === h.centerId);
      return {
        ...h,
        userId: u ? { name: u.name, role: u.role } : null,
        centerId: c ? { name: c.name } : null,
      };
    });
  res.json({ items, total: items.length });
});

app.get("/api/super/settings", authMiddleware, superOnly, (_req, res) => {
  res.json(globalSettings);
});

app.put("/api/super/settings", authMiddleware, superOnly, (req: AuthedReq, res) => {
  if (req.body.platformName !== undefined) {
    const val = String(req.body.platformName).trim();
    if (val) globalSettings.platformName = val;
  }
  if (req.body.supportPhone !== undefined) globalSettings.supportPhone = String(req.body.supportPhone).trim();
  if (req.body.supportTelegram !== undefined) globalSettings.supportTelegram = String(req.body.supportTelegram).trim();
  if (req.body.trialDays !== undefined) {
    const days = Number(req.body.trialDays);
    if (Number.isFinite(days) && days >= 1 && days <= 365) {
      globalSettings.trialDays = Math.round(days);
    }
  }
  addAudit(req, "update", "global_settings");
  res.json(globalSettings);
});

app.get("/api/super/trial-requests", authMiddleware, superOnly, (req, res) => {
  const q = String(req.query.q || "").toLowerCase();
  const status = String(req.query.status || "");
  const items = trialRequests.filter(
    (r) =>
      (!status || r.status === status) &&
      (!q || [r.centerName, r.phone, r.city, r.note].some((v) => v?.toLowerCase().includes(q)))
  );
  res.json({
    items,
    total: items.length,
    unreadCount: trialRequests.filter((r) => r.status === "new").length,
  });
});

app.put("/api/super/trial-requests/:id", authMiddleware, superOnly, (req: AuthedReq, res) => {
  const item = trialRequests.find((r) => r._id === req.params.id);
  if (!item) {
    res.status(404).json({ message: "Ariza topilmadi" });
    return;
  }
  if (req.body.status && ["new", "contacted", "approved", "rejected"].includes(req.body.status)) {
    item.status = req.body.status;
  }
  if (req.body.note !== undefined) item.note = String(req.body.note);
  addAudit(req, "update", "trial_request", item._id);
  res.json(item);
});

app.delete("/api/super/trial-requests/:id", authMiddleware, superOnly, (req: AuthedReq, res) => {
  const idx = trialRequests.findIndex((r) => r._id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ message: "Ariza topilmadi" });
    return;
  }
  const [removed] = trialRequests.splice(idx, 1);
  addAudit(req, "delete", "trial_request", removed._id);
  res.json({ ok: true });
});

// Student Personal Portal route
app.get("/api/student/me", authMiddleware, needCenter, allow("student"), (req: AuthedReq, res) => {
  const cid = req.centerId!;
  const stId = req.user!.studentId;
  const st = students.find((s) => s._id === stId && s.centerId === cid);
  if (!st) {
    res.status(404).json({ message: "O'quvchi profili topilmadi" });
    return;
  }
  const curM = monthStr();
  const myGroups = groups.filter((g) => g.centerId === cid && g.status === "active" && g.students.includes(st._id));
  const groupsOut = myGroups.map((g) => {
    const teacher = users.find((u) => u._id === g.teacherId);
    const paidThisMonth = payments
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

  const stAtt = attendances
    .filter((a) => a.centerId === cid && a.studentId === st._id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const present = stAtt.filter((a) => a.status === "present").length;
  const late = stAtt.filter((a) => a.status === "late").length;
  const absent = stAtt.filter((a) => a.status === "absent").length;
  const excused = stAtt.filter((a) => a.status === "excused").length;
  const totalAtt = stAtt.length;
  const attPercent = totalAtt > 0 ? Math.round(((present + late * 0.7 + excused * 0.5) / totalAtt) * 100) : 0;

  const myScores = studentScores
    .filter((sc) => sc.centerId === cid && sc.studentId === st._id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((sc) => ({
      ...sc,
      groupName: groups.find((g) => g._id === sc.groupId)?.name,
    }));

  const avgScore = myScores.length
    ? Math.round(
        myScores.reduce((sum, sc) => sum + (sc.maxScore > 0 ? (sc.score / sc.maxScore) * 100 : sc.score), 0) /
          myScores.length
      )
    : 0;

  // Compute rank among active students in center
  const centerActive = students.filter((s) => s.centerId === cid && s.status === "active");
  const ratings = centerActive.map((cs) => {
    const ca = attendances.filter((a) => a.centerId === cid && a.studentId === cs._id);
    const cPct = ca.length
      ? Math.round(
          ((ca.filter((a) => a.status === "present").length +
            ca.filter((a) => a.status === "late").length * 0.7 +
            ca.filter((a) => a.status === "excused").length * 0.5) /
            ca.length) *
            100
        )
      : 0;
    const cSc = studentScores.filter((sc) => sc.centerId === cid && sc.studentId === cs._id);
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

  const myPayments = payments
    .filter((p) => p.centerId === cid && p.studentId === st._id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((p) => ({
      _id: p._id,
      amount: p.amount,
      method: p.method,
      month: p.month,
      groupName: groups.find((g) => g._id === p.groupId)?.name,
      note: p.note,
      createdAt: p.createdAt,
    }));

  const totalPaid = myPayments
    .filter((p) => p.month === curM)
    .reduce((sum, p) => sum + p.amount, 0);
  const totalOwed = groupsOut.reduce((sum, g) => sum + g.owedThisMonth, 0);

  res.json({
    student: {
      _id: st._id,
      fullName: st.fullName,
      phone: st.phone,
      parentPhone: st.parentPhone,
      birthDate: st.birthDate,
      status: st.status,
      hasFace: st.hasFace,
      login: req.user!.login,
    },
    center: {
      _id: req.center!._id,
      name: req.center!.name,
      phone: req.center!.phone,
      city: req.center!.city,
    },
    groups: groupsOut,
    attendance: {
      summary: { total: totalAtt, present, late, absent, excused, percent: attPercent },
      items: stAtt.map((a) => ({
        _id: a._id,
        date: a.date,
        groupName: groups.find((g) => g._id === a.groupId)?.name || "Guruh",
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
  });
});

// Tenant dashboard
app.get("/api/dashboard", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const cid = req.centerId!;
  const month = monthStr();
  const d = todayStr();
  const wd = weekdayStr();

  const cStudents = students.filter((s) => s.centerId === cid && s.status === "active");
  const newStudents = students.filter((s) => s.centerId === cid && s.createdAt.startsWith(month)).length;
  const revenue = payments.filter((p) => p.centerId === cid && p.month === month).reduce((s, p) => s + p.amount, 0);
  const debtors = calcDebtors(cid, month);
  const todayGroups = groups.filter((g) => g.centerId === cid && g.status === "active" && g.days.includes(wd)).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  const todayAtt = attendances.filter((a) => a.centerId === cid && a.date === d);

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

  res.json({
    students: cStudents.length,
    newStudents,
    revenue,
    debtorsCount: new Set(debtors.map((x) => x.studentId)).size,
    debtorsSum: debtors.reduce((s, x) => s + x.owed, 0),
    attendancePercent: marked ? Math.round((came / marked) * 100) : null,
    lessons: todayGroups.map((g) => ({
      _id: g._id,
      name: g.name,
      time: g.time,
      room: g.room,
      teacher: users.find((u) => u._id === g.teacherId)?.name,
      total: g.students.length,
      came: per[g._id]?.came ?? null,
    })),
    debtors: debtors.slice(0, 8),
  });
});

// Students CRUD + linked student portal account
app.get("/api/students", authMiddleware, needCenter, allow("admin", "manager", "teacher"), (req: AuthedReq, res) => {
  const cid = req.centerId!;
  const q = String(req.query.q || "").toLowerCase();
  const status = String(req.query.status || "");
  const month = monthStr();
  let allowedIds: Set<string> | null = null;
  if (req.role === "teacher") {
    allowedIds = new Set(groups.filter((g) => g.centerId === cid && g.teacherId === req.user!._id).flatMap((g) => g.students));
  }
  const activeCenterGroups = groups.filter((g) => g.centerId === cid && g.status === "active");
  const items = students
    .filter((s) => s.centerId === cid)
    .filter((s) => !allowedIds || allowedIds.has(s._id))
    .filter((s) => (!status || s.status === status) && (!q || [s.fullName, s.phone, s.parentPhone].some((v) => v?.toLowerCase().includes(q))))
    .map(({ faceDescriptor: _f, ...rest }) => {
      const studentGroups = activeCenterGroups.filter((g) => g.students.includes(rest._id));
      const groupDebts = studentGroups.map((g) => {
        const paid = payments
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
      const paidThisMonth = payments
        .filter((p) => p.centerId === cid && p.studentId === rest._id && p.month === month)
        .reduce((sum, p) => sum + p.amount, 0);
      const owed = groupDebts.reduce((sum, g) => sum + g.owed, 0);
      const acct = users.find((u) => u.role === "student" && u.studentId === rest._id && u.centerId === cid);
      return {
        ...rest,
        login: acct?.login,
        hasAccount: !!acct,
        owed,
        paidThisMonth,
        groupDebts,
      };
    });
  res.json({ items, total: items.length });
});

app.post("/api/students", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const cid = req.centerId!;
  const plan = plans.find((p) => p._id === req.center?.plan);
  if (plan) {
    const activeCount = students.filter((s) => s.centerId === cid && s.status === "active").length;
    if (activeCount >= plan.maxStudents) {
      res.status(402).json({ message: `Tarif limiti tugadi (${plan.maxStudents} o'quvchi). Tarifni oshiring` });
      return;
    }
  }
  const fullName = String(req.body.fullName || "").trim();
  if (!fullName) {
    res.status(400).json({ message: "F.I.Sh. kiritilishi shart" });
    return;
  }

  const reqLogin = normalizeLogin(req.body.login);
  const reqPassword = req.body.password ? String(req.body.password) : "";
  if (reqLogin) {
    if (users.some((u) => normalizeLogin(u.login) === reqLogin)) {
      res.status(409).json({ message: "Bu login allaqachon band" });
      return;
    }
    if (reqPassword.length < 6) {
      res.status(400).json({ message: "O'quvchi kabineti paroli kamida 6 belgi bo'lsin" });
      return;
    }
  }

  const s: StudentDoc = {
    _id: uid(),
    centerId: cid,
    fullName,
    phone: req.body.phone,
    parentPhone: req.body.parentPhone,
    birthDate: req.body.birthDate,
    status: req.body.status || "active",
    note: req.body.note,
    faceConsent: false,
    hasFace: false,
    createdAt: new Date().toISOString(),
  };
  students.unshift(s);

  if (reqLogin && reqPassword) {
    users.push({
      _id: uid(),
      name: s.fullName,
      login: reqLogin,
      phone: s.phone,
      role: "student",
      centerId: cid,
      studentId: s._id,
      passwordHash: hashPw(reqPassword),
      active: s.status === "active",
      createdAt: new Date().toISOString(),
    });
  }

  addAudit(req, "create", "student", s._id);
  res.status(201).json({ ...s, login: reqLogin || undefined, hasAccount: Boolean(reqLogin && reqPassword) });
});

app.put("/api/students/:id", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const s = students.find((x) => x._id === req.params.id && x.centerId === req.centerId);
  if (!s) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }

  const reqLogin = req.body.login !== undefined ? normalizeLogin(req.body.login) : undefined;
  const reqPassword = req.body.password ? String(req.body.password) : "";
  let acct = users.find((u) => u.role === "student" && u.studentId === s._id && u.centerId === req.centerId);

  if (reqLogin !== undefined && reqLogin) {
    if (users.some((u) => normalizeLogin(u.login) === reqLogin && u._id !== acct?._id)) {
      res.status(409).json({ message: "Bu login allaqachon band" });
      return;
    }
    if (!acct && reqPassword.length < 6) {
      res.status(400).json({ message: "Yangi kabinet ochish uchun parol kamida 6 belgi bo'lsin" });
      return;
    }
  }
  if (reqPassword && reqPassword.length < 6) {
    res.status(400).json({ message: "Parol kamida 6 belgi bo'lsin" });
    return;
  }

  for (const k of ["fullName", "phone", "parentPhone", "birthDate", "status", "note"] as const) {
    if (req.body[k] !== undefined) (s as unknown as Record<string, unknown>)[k] = req.body[k];
  }

  if (acct) {
    acct.name = s.fullName;
    acct.phone = s.phone;
    acct.active = s.status === "active";
    if (reqLogin) acct.login = reqLogin;
    if (reqPassword) {
      acct.passwordHash = hashPw(reqPassword);
      acct.refreshToken = undefined;
    }
  } else if (reqLogin && reqPassword) {
    acct = {
      _id: uid(),
      name: s.fullName,
      login: reqLogin,
      phone: s.phone,
      role: "student",
      centerId: req.centerId!,
      studentId: s._id,
      passwordHash: hashPw(reqPassword),
      active: s.status === "active",
      createdAt: new Date().toISOString(),
    };
    users.push(acct);
  }

  addAudit(req, "update", "student", s._id);
  res.json({ ...s, login: acct?.login, hasAccount: !!acct });
});

app.delete("/api/students/:id", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const idx = students.findIndex((x) => x._id === req.params.id && x.centerId === req.centerId);
  if (idx === -1) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  const [removed] = students.splice(idx, 1);
  users = users.filter((u) => !(u.role === "student" && u.studentId === removed._id));
  addAudit(req, "delete", "student", removed._id);
  res.json({ ok: true });
});

app.post("/api/students/:id/face", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const plan = plans.find((p) => p._id === req.center?.plan);
  if (!(plan?.faceId && req.center?.settings.faceId.enabled)) {
    res.status(403).json({ message: "Face ID tarifingizda yoqilmagan" });
    return;
  }
  const { descriptor, consent } = req.body;
  if (consent !== true) {
    res.status(400).json({ message: "Ota-onaning roziligi kerak" });
    return;
  }
  if (!Array.isArray(descriptor) || descriptor.length !== 128) {
    res.status(400).json({ message: "Yuz ma'lumoti noto'g'ri" });
    return;
  }
  const s = students.find((x) => x._id === req.params.id && x.centerId === req.centerId);
  if (!s) {
    res.status(404).json({ message: "O'quvchi topilmadi" });
    return;
  }
  s.faceDescriptor = descriptor.map(Number);
  s.faceConsent = true;
  s.hasFace = true;
  addAudit(req, "face_enroll", "student", s._id);
  res.json({ ok: true });
});

app.delete("/api/students/:id/face", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const s = students.find((x) => x._id === req.params.id && x.centerId === req.centerId);
  if (s) {
    s.faceDescriptor = undefined;
    s.faceConsent = false;
    s.hasFace = false;
  }
  addAudit(req, "face_delete", "student", req.params.id);
  res.json({ ok: true });
});

// Groups
app.get("/api/groups", authMiddleware, needCenter, allow("admin", "manager", "teacher"), (req: AuthedReq, res) => {
  const cid = req.centerId!;
  const q = String(req.query.q || "").toLowerCase();
  const status = String(req.query.status || "");
  const items = groups
    .filter((g) => g.centerId === cid)
    .filter((g) => req.role !== "teacher" || g.teacherId === req.user!._id)
    .filter((g) => (!status || g.status === status) && (!q || [g.name, g.course].some((v) => v?.toLowerCase().includes(q))))
    .map((g) => ({
      ...g,
      teacherId: users.find((u) => u._id === g.teacherId) ? { _id: g.teacherId, name: users.find((u) => u._id === g.teacherId)!.name } : null,
    }));
  res.json({ items, total: items.length });
});

app.post("/api/groups", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const g: GroupDoc = {
    _id: uid(),
    centerId: req.centerId!,
    name: String(req.body.name || "").trim(),
    course: req.body.course,
    teacherId: req.body.teacherId || undefined,
    days: Array.isArray(req.body.days) ? req.body.days : [],
    time: req.body.time,
    room: req.body.room,
    monthlyPrice: Number(req.body.monthlyPrice) || 0,
    students: Array.isArray(req.body.students) ? req.body.students : [],
    status: req.body.status || "active",
    createdAt: new Date().toISOString(),
  };
  if (!g.name) {
    res.status(400).json({ message: "Guruh nomi kiritilishi shart" });
    return;
  }
  groups.unshift(g);
  addAudit(req, "create", "group", g._id);
  res.status(201).json(g);
});

app.put("/api/groups/:id", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const g = groups.find((x) => x._id === req.params.id && x.centerId === req.centerId);
  if (!g) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  for (const k of ["name", "course", "teacherId", "days", "time", "room", "monthlyPrice", "students", "status"] as const) {
    if (req.body[k] !== undefined) (g as unknown as Record<string, unknown>)[k] = req.body[k];
  }
  addAudit(req, "update", "group", g._id);
  res.json(g);
});

app.delete("/api/groups/:id", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const idx = groups.findIndex((x) => x._id === req.params.id && x.centerId === req.centerId);
  if (idx === -1) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  const [removed] = groups.splice(idx, 1);
  addAudit(req, "delete", "group", removed._id);
  res.json({ ok: true });
});

// Staff
app.get("/api/staff", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const q = String(req.query.q || "").toLowerCase();
  const role = String(req.query.role || "");
  const items = users
    .filter((u) => u.centerId === req.centerId && (u.role === "manager" || u.role === "teacher"))
    .filter((u) => (!role || u.role === role) && (!q || u.name.toLowerCase().includes(q)))
    .map(({ passwordHash: _p, refreshToken: _r, ...rest }) => rest);
  res.json({ items, total: items.length });
});

app.post("/api/staff", authMiddleware, needCenter, allow("admin"), (req: AuthedReq, res) => {
  const { name, login, phone, role, password, active } = req.body;
  if (!["manager", "teacher"].includes(role)) {
    res.status(400).json({ message: "Rol noto'g'ri" });
    return;
  }
  if (!password || String(password).length < 8) {
    res.status(400).json({ message: "Parol kamida 8 belgi bo'lsin" });
    return;
  }
  const cleanLogin = normalizeLogin(login);
  if (!cleanLogin || users.some((u) => normalizeLogin(u.login) === cleanLogin)) {
    res.status(409).json({ message: "Bu login band" });
    return;
  }
  const u: UserDoc = {
    _id: uid(),
    name: String(name || "").trim(),
    login: cleanLogin,
    phone,
    role,
    centerId: req.centerId!,
    passwordHash: hashPw(String(password)),
    active: active !== false,
    createdAt: new Date().toISOString(),
  };
  users.push(u);
  addAudit(req, "create", "staff", u._id);
  res.status(201).json({ _id: u._id });
});

app.put("/api/staff/:id", authMiddleware, needCenter, allow("admin"), (req: AuthedReq, res) => {
  const u = users.find((x) => x._id === req.params.id && x.centerId === req.centerId && (x.role === "manager" || x.role === "teacher"));
  if (!u) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  if (req.body.name !== undefined) u.name = req.body.name;
  if (req.body.phone !== undefined) u.phone = req.body.phone;
  if (req.body.role !== undefined && ["manager", "teacher"].includes(req.body.role)) u.role = req.body.role;
  if (req.body.active !== undefined) u.active = !!req.body.active;
  if (req.body.password) {
    if (String(req.body.password).length < 8) {
      res.status(400).json({ message: "Parol kamida 8 belgi bo'lsin" });
      return;
    }
    u.passwordHash = hashPw(String(req.body.password));
  }
  addAudit(req, "update", "staff", u._id);
  res.json({ ok: true });
});

app.delete("/api/staff/:id", authMiddleware, needCenter, allow("admin"), (req: AuthedReq, res) => {
  const idx = users.findIndex((x) => x._id === req.params.id && x.centerId === req.centerId && (x.role === "manager" || x.role === "teacher"));
  if (idx === -1) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  const [removed] = users.splice(idx, 1);
  addAudit(req, "delete", "staff", removed._id);
  res.json({ ok: true });
});

// Payments & Debtors
app.get("/api/payments/debtors", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const month = String(req.query.month || monthStr());
  const items = calcDebtors(req.centerId!, month);
  res.json({ items, total: items.length });
});

app.get("/api/payments/stats", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const cid = req.centerId!;
  const month = String(req.query.month || monthStr());
  const monthPayments = payments.filter((p) => p.centerId === cid && p.month === month);
  const totalCollected = monthPayments.reduce((s, p) => s + p.amount, 0);

  const activeStudentIds = new Set(students.filter((s) => s.centerId === cid && s.status === "active").map((s) => s._id));
  const totalExpected = groups
    .filter((g) => g.centerId === cid && g.status === "active")
    .reduce((sum, g) => sum + (g.monthlyPrice || 0) * g.students.filter((sid) => activeStudentIds.has(sid)).length, 0);

  const debtors = calcDebtors(cid, month);
  const totalDebt = debtors.reduce((s, d) => s + d.owed, 0);
  const debtorsCount = new Set(debtors.map((d) => d.studentId)).size;
  const collectionRate = totalExpected > 0 ? Math.min(100, Math.round((totalCollected / totalExpected) * 100)) : 0;

  const methods: Array<PaymentDoc["method"]> = ["cash", "card", "click", "payme", "transfer"];
  const byMethod = methods.map((m) => {
    const filtered = monthPayments.filter((p) => p.method === m);
    return {
      method: m,
      amount: filtered.reduce((s, p) => s + p.amount, 0),
      count: filtered.length,
    };
  });

  const trendMap = new Map<string, { amount: number; count: number }>();
  for (const p of payments.filter((x) => x.centerId === cid)) {
    const cur = trendMap.get(p.month) || { amount: 0, count: 0 };
    cur.amount += p.amount;
    cur.count += 1;
    trendMap.set(p.month, cur);
  }
  const monthlyTrend = Array.from(trendMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6)
    .map(([m, v]) => ({ month: m, amount: v.amount, count: v.count }));

  res.json({
    month,
    totalCollected,
    totalExpected,
    totalDebt,
    debtorsCount,
    paymentsCount: monthPayments.length,
    collectionRate,
    byMethod,
    monthlyTrend,
  });
});

app.get("/api/payments", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const month = String(req.query.month || "");
  const method = String(req.query.method || "");
  const studentId = String(req.query.studentId || "");
  const q = String(req.query.q || "").toLowerCase();
  const items = payments
    .filter(
      (p) =>
        p.centerId === req.centerId &&
        (!month || p.month === month) &&
        (!method || p.method === method) &&
        (!studentId || p.studentId === studentId)
    )
    .map((p) => {
      const st = students.find((s) => s._id === p.studentId);
      const gr = groups.find((g) => g._id === p.groupId);
      return {
        ...p,
        studentId: st ? { _id: st._id, fullName: st.fullName } : null,
        groupId: gr ? { _id: gr._id, name: gr.name } : null,
      };
    })
    .filter((p) => !q || p.studentId?.fullName?.toLowerCase().includes(q) || p.groupId?.name?.toLowerCase().includes(q) || p.note?.toLowerCase().includes(q));
  res.json({ items, total: items.length });
});

app.post("/api/payments", authMiddleware, needCenter, allow("admin", "manager"), async (req: AuthedReq, res) => {
  const p: PaymentDoc = {
    _id: uid(),
    centerId: req.centerId!,
    studentId: String(req.body.studentId),
    groupId: req.body.groupId || undefined,
    amount: Number(req.body.amount) || 0,
    method: req.body.method || "cash",
    month: req.body.month || monthStr(),
    note: req.body.note,
    createdAt: new Date().toISOString(),
  };
  if (p.amount <= 0) {
    res.status(400).json({ message: "Summa 0 dan katta bo'lishi kerak" });
    return;
  }
  payments.unshift(p);
  addAudit(req, "create", "payment", p._id);

  let smsSent = false;
  const center = req.center!;
  const smsCfg = center.settings.sms || defaultSmsSettings();
  if (smsCfg.enabled && smsCfg.autoOnPayment) {
    const st = students.find((s) => s._id === p.studentId && s.centerId === req.centerId);
    const phone = st?.parentPhone || st?.phone;
    if (st && phone) {
      const grp = groups.find((g) => g._id === p.groupId);
      const msg = renderSmsTemplate(smsCfg.paymentTemplate, {
        center: center.name,
        student: st.fullName,
        group: grp?.name || "O'quv kursi",
        amount: formatSomServer(p.amount),
        month: p.month,
      });
      await createAndDispatchSms({
        centerId: req.centerId!,
        studentId: st._id,
        studentName: st.fullName,
        phone,
        groupId: grp?._id,
        groupName: grp?.name,
        trigger: "payment",
        message: msg,
      });
      smsSent = true;
    }
  }

  res.status(201).json({ ...p, smsSent });
});

app.put("/api/payments/:id", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const p = payments.find((x) => x._id === req.params.id && x.centerId === req.centerId);
  if (!p) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  for (const k of ["studentId", "groupId", "amount", "method", "month", "note"] as const) {
    if (req.body[k] !== undefined) (p as unknown as Record<string, unknown>)[k] = req.body[k];
  }
  addAudit(req, "update", "payment", p._id);
  res.json(p);
});

app.delete("/api/payments/:id", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const idx = payments.findIndex((x) => x._id === req.params.id && x.centerId === req.centerId);
  if (idx === -1) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  const [removed] = payments.splice(idx, 1);
  addAudit(req, "delete", "payment", removed._id);
  res.json({ ok: true });
});

// Attendance
app.get("/api/attendance", authMiddleware, needCenter, allow("admin", "manager", "teacher"), (req: AuthedReq, res) => {
  const gid = String(req.query.groupId || "");
  const g = groups.find((x) => x._id === gid && x.centerId === req.centerId);
  if (!g) {
    res.status(404).json({ message: "Guruh topilmadi" });
    return;
  }
  if (req.role === "teacher" && g.teacherId !== req.user!._id) {
    res.status(403).json({ message: "Bu guruh sizniki emas" });
    return;
  }
  const d = String(req.query.date || todayStr());
  res.json({ items: attendances.filter((a) => a.centerId === req.centerId && a.groupId === gid && a.date === d) });
});

app.get("/api/attendance/faces", authMiddleware, needCenter, allow("admin", "manager", "teacher"), (req: AuthedReq, res) => {
  const gid = String(req.query.groupId || "");
  const g = groups.find((x) => x._id === gid && x.centerId === req.centerId);
  if (!g) {
    res.status(404).json({ message: "Guruh topilmadi" });
    return;
  }
  if (req.role === "teacher" && g.teacherId !== req.user!._id) {
    res.status(403).json({ message: "Bu guruh sizniki emas" });
    return;
  }
  const plan = plans.find((p) => p._id === req.center?.plan);
  const faceEnabled = !!(plan?.faceId && req.center?.settings.faceId.enabled);
  const groupStudents = students
    .filter((s) => g.students.includes(s._id) && s.centerId === req.centerId && s.status === "active")
    .sort((a, b) => a.fullName.localeCompare(b.fullName))
    .map((s) => ({
      _id: s._id,
      fullName: s.fullName,
      hasFace: s.hasFace,
      descriptor: faceEnabled && s.faceConsent && s.faceDescriptor ? s.faceDescriptor : null,
    }));
  res.json({
    faceEnabled,
    settings: req.center!.settings.faceId,
    students: groupStudents,
  });
});

app.post("/api/attendance/bulk", authMiddleware, needCenter, allow("admin", "manager", "teacher"), async (req: AuthedReq, res) => {
  const { groupId, date = todayStr(), records } = req.body;
  const g = groups.find((x) => x._id === groupId && x.centerId === req.centerId);
  if (!g) {
    res.status(404).json({ message: "Guruh topilmadi" });
    return;
  }
  if (req.role === "teacher" && g.teacherId !== req.user!._id) {
    res.status(403).json({ message: "Bu guruh sizniki emas" });
    return;
  }
  if (!Array.isArray(records)) {
    res.status(400).json({ message: "Ro'yxat noto'g'ri" });
    return;
  }
  const center = req.center!;
  const smsCfg = center.settings.sms || defaultSmsSettings();
  let saved = 0;
  let smsSent = 0;

  for (const rec of records) {
    if (!g.students.includes(rec.studentId) || !["present", "late", "absent", "excused"].includes(rec.status)) continue;
    const existing = attendances.find((a) => a.groupId === g._id && a.studentId === rec.studentId && a.date === date);
    if (existing) {
      existing.status = rec.status;
      existing.method = rec.method === "face" ? "face" : "manual";
    } else {
      attendances.push({
        _id: uid(),
        centerId: req.centerId!,
        groupId: g._id,
        studentId: rec.studentId,
        date,
        status: rec.status,
        method: rec.method === "face" ? "face" : "manual",
      });
    }
    saved += 1;

    const shouldNotify =
      smsCfg.enabled &&
      ((rec.status === "absent" && smsCfg.autoOnAbsent) ||
        (rec.status === "late" && smsCfg.autoOnLate));
    if (shouldNotify) {
      const alreadySent = smsLogs.some(
        (l) =>
          l.centerId === req.centerId &&
          l.studentId === rec.studentId &&
          l.groupId === g._id &&
          l.dateKey === date &&
          l.trigger === "attendance"
      );
      if (!alreadySent) {
        const st = students.find((s) => s._id === rec.studentId && s.centerId === req.centerId);
        const phone = st?.parentPhone || st?.phone;
        if (st && phone) {
          const statusLabel = rec.status === "late" ? "kech qoldi" : "kelmadi";
          const msg = renderSmsTemplate(smsCfg.absentTemplate, {
            center: center.name,
            student: st.fullName,
            group: g.name,
            date,
            status: statusLabel,
          });
          await createAndDispatchSms({
            centerId: req.centerId!,
            studentId: st._id,
            studentName: st.fullName,
            phone,
            groupId: g._id,
            groupName: g.name,
            dateKey: date,
            trigger: "attendance",
            message: msg,
          });
          smsSent += 1;
        }
      }
    }
  }
  addAudit(req, "attendance", "group", g._id);
  res.json({ saved, smsSent });
});

// SMS Notifications
app.get("/api/sms", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const cid = req.centerId!;
  const center = req.center!;
  if (!center.settings.sms) center.settings.sms = defaultSmsSettings();
  const trigger = String(req.query.trigger || "");
  const q = String(req.query.q || "").toLowerCase();
  const logs = smsLogs.filter(
    (l) =>
      l.centerId === cid &&
      (!trigger || l.trigger === trigger) &&
      (!q ||
        l.studentName.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        l.message.toLowerCase().includes(q))
  );
  res.json({
    settings: center.settings.sms,
    logs,
    gatewayConfigured: isGatewayConfigured(),
  });
});

app.put("/api/sms/settings", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const center = req.center!;
  const cur = center.settings.sms || defaultSmsSettings();
  center.settings.sms = {
    enabled: req.body.enabled !== undefined ? !!req.body.enabled : cur.enabled,
    autoOnAbsent: req.body.autoOnAbsent !== undefined ? !!req.body.autoOnAbsent : cur.autoOnAbsent,
    autoOnLate: req.body.autoOnLate !== undefined ? !!req.body.autoOnLate : cur.autoOnLate,
    autoOnPayment: req.body.autoOnPayment !== undefined ? !!req.body.autoOnPayment : cur.autoOnPayment,
    absentTemplate: req.body.absentTemplate ? String(req.body.absentTemplate) : cur.absentTemplate,
    paymentTemplate: req.body.paymentTemplate ? String(req.body.paymentTemplate) : cur.paymentTemplate,
    debtTemplate: req.body.debtTemplate ? String(req.body.debtTemplate) : cur.debtTemplate,
  };
  addAudit(req, "update", "sms_settings", center._id);
  res.json(center.settings.sms);
});

app.post("/api/sms/send", authMiddleware, needCenter, allow("admin", "manager"), async (req: AuthedReq, res) => {
  const cid = req.centerId!;
  const center = req.center!;
  const messageRaw = String(req.body.message || "").trim();
  if (!messageRaw) {
    res.status(400).json({ message: "Xabar matni kiritilishi shart" });
    return;
  }

  const targetType = String(req.body.targetType || "student");
  const recipients: Array<{ studentId?: string; studentName: string; phone: string; groupName?: string }> = [];

  if (targetType === "group" && req.body.groupId) {
    const grp = groups.find((g) => g._id === String(req.body.groupId) && g.centerId === cid);
    if (!grp) {
      res.status(404).json({ message: "Guruh topilmadi" });
      return;
    }
    for (const sid of grp.students) {
      const st = students.find((s) => s._id === sid && s.centerId === cid && s.status === "active");
      const phone = st?.parentPhone || st?.phone;
      if (st && phone) {
        recipients.push({ studentId: st._id, studentName: st.fullName, phone, groupName: grp.name });
      }
    }
  } else if (targetType === "custom" && req.body.phone) {
    recipients.push({
      studentName: String(req.body.recipientName || "Qabul qiluvchi"),
      phone: String(req.body.phone).trim(),
    });
  } else if (req.body.studentId) {
    const st = students.find((s) => s._id === String(req.body.studentId) && s.centerId === cid);
    const phone = st?.parentPhone || st?.phone;
    if (!st || !phone) {
      res.status(400).json({ message: "O'quvchi telefon raqami topilmadi" });
      return;
    }
    recipients.push({ studentId: st._id, studentName: st.fullName, phone });
  }

  if (recipients.length === 0) {
    res.status(400).json({ message: "Telefon raqami mavjud qabul qiluvchilar topilmadi" });
    return;
  }

  const sentItems: SmsLogDoc[] = [];
  for (const r of recipients) {
    const msg = renderSmsTemplate(messageRaw, {
      center: center.name,
      student: r.studentName,
      group: r.groupName || "",
      date: todayStr(),
    });
    const doc = await createAndDispatchSms({
      centerId: cid,
      studentId: r.studentId,
      studentName: r.studentName,
      phone: r.phone,
      groupName: r.groupName,
      trigger: "manual",
      message: msg,
    });
    sentItems.push(doc);
  }
  addAudit(req, "send", "sms");
  res.status(201).json({ count: sentItems.length, items: sentItems });
});

app.post("/api/sms/remind-debtors", authMiddleware, needCenter, allow("admin", "manager"), async (req: AuthedReq, res) => {
  const cid = req.centerId!;
  const center = req.center!;
  const smsCfg = center.settings.sms || defaultSmsSettings();
  const debtors = calcDebtors(cid, monthStr());
  if (debtors.length === 0) {
    res.json({ count: 0 });
    return;
  }
  let count = 0;
  for (const d of debtors) {
    const phone = d.parentPhone || d.phone;
    if (!phone) continue;
    const msg = renderSmsTemplate(smsCfg.debtTemplate, {
      center: center.name,
      student: d.fullName,
      group: d.groupName,
      debt: formatSomServer(d.owed),
      date: todayStr(),
    });
    await createAndDispatchSms({
      centerId: cid,
      studentId: d.studentId,
      studentName: d.fullName,
      phone,
      groupId: d.groupId,
      groupName: d.groupName,
      trigger: "debt",
      message: msg,
    });
    count += 1;
  }
  addAudit(req, "remind_debtors", "sms");
  res.status(201).json({ count });
});

app.delete("/api/sms/:id", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const idx = smsLogs.findIndex((l) => l._id === req.params.id && l.centerId === req.centerId);
  if (idx === -1) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  smsLogs.splice(idx, 1);
  res.json({ ok: true });
});

// Student Rating & Scores
app.get("/api/rating", authMiddleware, needCenter, allow("admin", "manager", "teacher"), (req: AuthedReq, res) => {
  const cid = req.centerId!;
  const groupIdFilter = String(req.query.groupId || "");
  const q = String(req.query.q || "").toLowerCase();
  const sortKey = String(req.query.sort || "rating");

  const centerGroups = groups.filter(
    (g) =>
      g.centerId === cid &&
      g.status === "active" &&
      (req.role !== "teacher" || g.teacherId === req.user!._id)
  );
  const allowedStudentIds =
    req.role === "teacher" ? new Set(centerGroups.flatMap((g) => g.students)) : null;

  let cStudents = students.filter((s) => s.centerId === cid && s.status === "active");
  if (allowedStudentIds) cStudents = cStudents.filter((s) => allowedStudentIds.has(s._id));
  if (groupIdFilter) {
    const grp = centerGroups.find((g) => g._id === groupIdFilter);
    const gSet = new Set(grp?.students || []);
    cStudents = cStudents.filter((s) => gSet.has(s._id));
  }
  if (q) cStudents = cStudents.filter((s) => s.fullName.toLowerCase().includes(q));

  const rows = cStudents.map((st) => {
    const stGroups = centerGroups.filter((g) => g.students.includes(st._id));
    const stAtt = attendances.filter(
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

    const stScores = studentScores
      .filter(
        (sc) => sc.centerId === cid && sc.studentId === st._id && (!groupIdFilter || sc.groupId === groupIdFilter)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((sc) => ({
        ...sc,
        groupName: groups.find((g) => g._id === sc.groupId)?.name,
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

  res.json({
    items: rows,
    summary: {
      totalStudents,
      avgRating,
      avgAttendance,
      avgScore,
      topStudentName: rows[0]?.fullName,
    },
  });
});

app.post("/api/rating/scores", authMiddleware, needCenter, allow("admin", "manager", "teacher"), (req: AuthedReq, res) => {
  const cid = req.centerId!;
  const studentId = String(req.body.studentId || "");
  const title = String(req.body.title || "").trim();
  const score = Number(req.body.score);
  const maxScore = Math.max(1, Number(req.body.maxScore) || 100);
  const st = students.find((s) => s._id === studentId && s.centerId === cid);
  if (!st) {
    res.status(404).json({ message: "O'quvchi topilmadi" });
    return;
  }
  if (!title) {
    res.status(400).json({ message: "Mavzu yoki imtihon nomini kiriting" });
    return;
  }
  if (!Number.isFinite(score) || score < 0 || score > maxScore) {
    res.status(400).json({ message: `Ball 0 va ${maxScore} orasida bo'lishi kerak` });
    return;
  }
  const doc: StudentScoreDoc = {
    _id: uid(),
    centerId: cid,
    studentId,
    groupId: req.body.groupId ? String(req.body.groupId) : undefined,
    title,
    score,
    maxScore,
    date: String(req.body.date || todayStr()),
    note: req.body.note ? String(req.body.note).trim() : undefined,
    createdAt: new Date().toISOString(),
  };
  studentScores.unshift(doc);
  addAudit(req, "create", "student_score", doc._id);
  res.status(201).json(doc);
});

app.post("/api/rating/scores/bulk", authMiddleware, needCenter, allow("admin", "manager", "teacher"), (req: AuthedReq, res) => {
  const cid = req.centerId!;
  const groupId = String(req.body.groupId || "");
  const title = String(req.body.title || "").trim();
  const maxScore = Math.max(1, Number(req.body.maxScore) || 100);
  const date = String(req.body.date || todayStr());
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  if (!title) {
    res.status(400).json({ message: "Baholash nomini kiriting" });
    return;
  }
  const grp = groups.find((g) => g._id === groupId && g.centerId === cid);
  if (!grp) {
    res.status(404).json({ message: "Guruh topilmadi" });
    return;
  }
  if (req.role === "teacher" && grp.teacherId !== req.user!._id) {
    res.status(403).json({ message: "Bu guruh sizniki emas" });
    return;
  }
  let saved = 0;
  for (const item of items) {
    const val = Number(item.score);
    if (!item.studentId || !Number.isFinite(val) || val < 0 || val > maxScore) continue;
    studentScores.unshift({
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
  addAudit(req, "bulk_score", "group", grp._id);
  res.status(201).json({ saved });
});

app.delete("/api/rating/scores/:id", authMiddleware, needCenter, allow("admin", "manager", "teacher"), (req: AuthedReq, res) => {
  const idx = studentScores.findIndex((s) => s._id === req.params.id && s.centerId === req.centerId);
  if (idx === -1) {
    res.status(404).json({ message: "Topilmadi" });
    return;
  }
  studentScores.splice(idx, 1);
  res.json({ ok: true });
});

// Center Settings
app.get("/api/settings", authMiddleware, needCenter, allow("admin", "manager"), (req: AuthedReq, res) => {
  const c = req.center!;
  res.json({ ...c, plan: plans.find((p) => p._id === c.plan) || null });
});

app.put("/api/settings", authMiddleware, needCenter, allow("admin"), (req: AuthedReq, res) => {
  const c = req.center!;
  if (req.body.name !== undefined) c.name = req.body.name;
  if (req.body.phone !== undefined) c.phone = req.body.phone;
  if (req.body.address !== undefined) c.address = req.body.address;
  if (req.body.city !== undefined) c.city = req.body.city;
  const f = req.body.settings?.faceId;
  if (f) {
    if (f.enabled !== undefined) c.settings.faceId.enabled = !!f.enabled;
    if (f.threshold !== undefined) {
      const t = Number(f.threshold);
      if (!(t >= 0.25 && t <= 0.65)) {
        res.status(400).json({ message: "Aniqlik chegarasi 0.25 va 0.65 orasida bo'lsin" });
        return;
      }
      c.settings.faceId.threshold = t;
    }
  }
  addAudit(req, "update", "settings", c._id);
  res.json({ ...c, plan: plans.find((p) => p._id === c.plan) || null });
});

app.use("/api", (_req, res) => res.status(404).json({ message: "Topilmadi" }));
