export type UserRole = "superadmin" | "admin" | "manager" | "teacher" | "student";

export interface AuthUser {
  _id: string;
  name: string;
  login: string;
  phone?: string;
  role: UserRole;
  realRole: UserRole;
  studentId?: string;
}

export interface AuthCenterSummary {
  _id: string;
  name: string;
  status: "trial" | "active" | "blocked";
}

export interface MeResponse {
  user: AuthUser;
  impersonating: boolean;
  center: AuthCenterSummary | null;
}

export interface Plan {
  _id: string;
  name: string;
  price: number;
  maxStudents: number;
  faceId: boolean;
  active: boolean;
}

export interface Center {
  _id: string;
  name: string;
  ownerName?: string;
  phone?: string;
  address?: string;
  city?: string;
  plan?: Plan | null;
  status: "trial" | "active" | "blocked";
  trialEndsAt?: string;
  subscriptionEndsAt?: string;
  blockReason?: string;
  studentCount?: number;
  createdAt?: string;
  settings?: {
    faceId?: {
      enabled: boolean;
      threshold: number;
      requireBlink: boolean;
    };
  };
}

export interface StudentGroupDebt {
  groupId: string;
  groupName: string;
  monthlyPrice: number;
  paid: number;
  owed: number;
}

export interface Student {
  _id: string;
  fullName: string;
  phone?: string;
  parentPhone?: string;
  birthDate?: string;
  status: "active" | "frozen" | "left";
  note?: string;
  hasFace: boolean;
  login?: string;
  hasAccount?: boolean;
  owed?: number;
  paidThisMonth?: number;
  groupDebts?: StudentGroupDebt[];
  createdAt?: string;
}

export interface Group {
  _id: string;
  name: string;
  course?: string;
  teacherId?: { _id: string; name: string } | string | null;
  days: string[];
  time?: string;
  room?: string;
  monthlyPrice: number;
  students: string[];
  status: "active" | "closed";
}

export interface StaffMember {
  _id: string;
  name: string;
  login: string;
  phone?: string;
  role: "manager" | "teacher";
  active: boolean;
  lastLoginAt?: string;
}

export interface Payment {
  _id: string;
  studentId?: { _id: string; fullName: string } | string | null;
  groupId?: { _id: string; name: string } | string | null;
  amount: number;
  method: "cash" | "card" | "click" | "payme" | "transfer";
  month: string;
  note?: string;
  createdAt: string;
}

export interface Debtor {
  studentId: string;
  fullName: string;
  phone?: string;
  parentPhone?: string;
  groupId: string;
  groupName: string;
  owed: number;
}

export interface PaymentStatsData {
  month: string;
  totalCollected: number;
  totalExpected: number;
  totalDebt: number;
  debtorsCount: number;
  paymentsCount: number;
  collectionRate: number;
  byMethod: Array<{
    method: Payment["method"];
    amount: number;
    count: number;
  }>;
  monthlyTrend: Array<{
    month: string;
    amount: number;
    count: number;
  }>;
}

export interface DashboardData {
  students: number;
  newStudents: number;
  revenue: number;
  debtorsCount: number;
  debtorsSum: number;
  attendancePercent: number | null;
  lessons: Array<{
    _id: string;
    name: string;
    time?: string;
    room?: string;
    teacher?: string;
    total: number;
    came: number | null;
  }>;
  debtors: Debtor[];
}

export type AttendanceStatus = "present" | "late" | "absent" | "excused";

export interface AttendanceFacesResponse {
  faceEnabled: boolean;
  settings: {
    enabled: boolean;
    threshold: number;
    requireBlink: boolean;
  };
  students: Array<{
    _id: string;
    fullName: string;
    hasFace: boolean;
    descriptor: number[] | null;
  }>;
}

export interface AttendanceRecord {
  studentId: string;
  status: AttendanceStatus;
  method: "face" | "manual";
}

export interface SuperStatsData {
  centers: { trial: number; active: number; blocked: number };
  students: number;
  users: number;
  newCenters: number;
  mrr: number;
  expiring: Array<{
    _id: string;
    name: string;
    status: "trial" | "active" | "blocked";
    trialEndsAt?: string;
    subscriptionEndsAt?: string;
    phone?: string;
  }>;
  revenue: Array<{ _id: string; sum: number }>;
  trialRequestsNew?: number;
}

export interface TrialRequest {
  _id: string;
  centerName: string;
  phone: string;
  city?: string;
  status: "new" | "contacted" | "approved" | "rejected";
  note?: string;
  createdAt: string;
}

export interface CenterDetailData {
  center: Center;
  owners: Array<{ _id: string; name: string; login: string; phone?: string; lastLoginAt?: string; active: boolean }>;
  counts: { students: number; groups: number; teachers: number };
  payments: Array<{ _id: string; paidAt: string; months: number; method?: string; note?: string; amount: number }>;
  history: Array<{ _id: string; action: string; entity: string; createdAt: string; userId?: { name: string } | null }>;
  lastLoginAt?: string;
}

export interface PlatformPayment {
  _id: string;
  paidAt: string;
  centerId?: { _id: string; name: string } | null;
  planId?: { _id: string; name: string } | null;
  months: number;
  amount: number;
  periodEnd: string;
  method?: string;
  note?: string;
}

export interface PlatformUser {
  _id: string;
  name: string;
  login: string;
  phone?: string;
  centerId?: { _id: string; name: string } | null;
  role: UserRole;
  active: boolean;
  lastLoginAt?: string;
}

export interface AuditItem {
  _id: string;
  createdAt: string;
  userId?: { name: string; role?: string } | null;
  centerId?: { name: string } | null;
  action: string;
  entity: string;
  ip?: string;
}

export interface GlobalSettings {
  platformName?: string;
  supportPhone?: string;
  supportTelegram?: string;
  trialDays?: number | string;
}

export type SmsTrigger = "attendance" | "payment" | "debt" | "manual";
export type SmsStatus = "sent" | "queued" | "failed";

export interface SmsSettings {
  enabled: boolean;
  autoOnAbsent: boolean;
  autoOnLate: boolean;
  autoOnPayment: boolean;
  absentTemplate: string;
  paymentTemplate: string;
  debtTemplate: string;
}

export interface SmsLog {
  _id: string;
  studentId?: string;
  studentName: string;
  phone: string;
  groupName?: string;
  trigger: SmsTrigger;
  message: string;
  status: SmsStatus;
  provider?: string;
  createdAt: string;
}

export interface StudentScoreItem {
  _id: string;
  studentId: string;
  groupId?: string;
  groupName?: string;
  title: string;
  score: number;
  maxScore: number;
  date: string;
  note?: string;
  createdAt: string;
}

export interface StudentRatingRow {
  rank: number;
  studentId: string;
  fullName: string;
  phone?: string;
  groupNames: string[];
  avgScore: number;
  scoresCount: number;
  attendancePercent: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  totalSessions: number;
  rating: number;
  tier: "A'lochi" | "Faol" | "O'rta" | "E'tibor kerak";
  recentScores: StudentScoreItem[];
}

export interface RatingOverview {
  items: StudentRatingRow[];
  summary: {
    totalStudents: number;
    avgRating: number;
    avgAttendance: number;
    avgScore: number;
    topStudentName?: string;
  };
}

export interface StudentPortalData {
  student: {
    _id: string;
    fullName: string;
    phone?: string;
    parentPhone?: string;
    birthDate?: string;
    status: "active" | "frozen" | "left";
    hasFace: boolean;
    login?: string;
  };
  center: {
    _id: string;
    name: string;
    phone?: string;
    city?: string;
  };
  groups: Array<{
    _id: string;
    name: string;
    course?: string;
    teacherName?: string;
    days: string[];
    time?: string;
    room?: string;
    monthlyPrice: number;
    paidThisMonth: number;
    owedThisMonth: number;
  }>;
  attendance: {
    summary: {
      total: number;
      present: number;
      late: number;
      absent: number;
      excused: number;
      percent: number;
    };
    items: Array<{
      _id: string;
      date: string;
      groupName: string;
      status: AttendanceStatus;
      method: "face" | "manual";
    }>;
  };
  grades: {
    avgScore: number;
    rating: number;
    rank: number | null;
    totalInCenter: number;
    tier: "A'lochi" | "Faol" | "O'rta" | "E'tibor kerak";
    items: StudentScoreItem[];
  };
  payments: {
    month: string;
    totalPaid: number;
    totalOwed: number;
    items: Array<{
      _id: string;
      amount: number;
      method: Payment["method"];
      month: string;
      groupName?: string;
      note?: string;
      createdAt: string;
    }>;
  };
}
