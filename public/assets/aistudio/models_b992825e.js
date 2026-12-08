import mongoose from "mongoose";
const { Schema, model } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const T = { timestamps: true };

export const Plan = model("Plan", new Schema({
  name: { type: String, required: true, trim: true },
  price: { type: Number, default: 0 },
  maxStudents: { type: Number, default: 100 },
  faceId: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
}, T));

export const Center = model("Center", new Schema({
  name: { type: String, required: true, trim: true },
  ownerName: String,
  phone: String,
  address: String,
  city: String,
  plan: ref("Plan"),
  status: { type: String, enum: ["trial", "active", "blocked"], default: "trial" },
  trialEndsAt: Date,
  subscriptionEndsAt: Date,
  blockReason: String,
  settings: {
    faceId: {
      enabled: { type: Boolean, default: true },
      threshold: { type: Number, default: 0.5, min: 0.3, max: 0.8 },
      requireBlink: { type: Boolean, default: true },
    },
  },
}, T));

export const User = model("User", new Schema({
  name: { type: String, required: true, trim: true },
  login: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: String,
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ["superadmin", "admin", "manager", "teacher"], required: true },
  centerId: { ...ref("Center"), index: true },
  active: { type: Boolean, default: true },
  refreshHash: { type: String, select: false },
  failed: { type: Number, default: 0 },
  lockUntil: Date,
  lastLoginAt: Date,
}, T));

const studentS = new Schema({
  centerId: { ...ref("Center"), required: true, index: true },
  fullName: { type: String, required: true, trim: true },
  phone: String,
  parentPhone: String,
  birthDate: Date,
  status: { type: String, enum: ["active", "frozen", "left"], default: "active" },
  note: String,
  faceDescriptor: { type: String, select: false },
  faceConsent: { type: Boolean, default: false },
  hasFace: { type: Boolean, default: false },
  createdBy: ref("User"),
}, T);
studentS.index({ centerId: 1, fullName: 1 });
export const Student = model("Student", studentS);

export const Group = model("Group", new Schema({
  centerId: { ...ref("Center"), required: true, index: true },
  name: { type: String, required: true, trim: true },
  course: String,
  teacherId: ref("User"),
  days: [String],
  time: String,
  room: String,
  monthlyPrice: { type: Number, default: 0 },
  students: [ref("Student")],
  status: { type: String, enum: ["active", "closed"], default: "active" },
  createdBy: ref("User"),
}, T));

const payS = new Schema({
  centerId: { ...ref("Center"), required: true },
  studentId: { ...ref("Student"), required: true },
  groupId: ref("Group"),
  amount: { type: Number, required: true, min: 1 },
  method: { type: String, enum: ["cash", "card", "click", "payme", "transfer"], default: "cash" },
  month: { type: String, required: true },
  note: String,
  createdBy: ref("User"),
}, T);
payS.index({ centerId: 1, month: 1 });
export const Payment = model("Payment", payS);

const attS = new Schema({
  centerId: { ...ref("Center"), required: true },
  groupId: { ...ref("Group"), required: true },
  studentId: { ...ref("Student"), required: true },
  date: { type: String, required: true },
  status: { type: String, enum: ["present", "late", "absent", "excused"], default: "present" },
  method: { type: String, enum: ["face", "manual"], default: "manual" },
  markedBy: ref("User"),
}, T);
attS.index({ groupId: 1, studentId: 1, date: 1 }, { unique: true });
attS.index({ centerId: 1, date: 1 });
export const Attendance = model("Attendance", attS);

export const PlatformPayment = model("PlatformPayment", new Schema({
  centerId: { ...ref("Center"), required: true, index: true },
  planId: ref("Plan"),
  amount: { type: Number, required: true },
  months: { type: Number, default: 1 },
  method: String,
  note: String,
  paidAt: { type: Date, default: Date.now },
  periodEnd: Date,
  createdBy: ref("User"),
}, T));

export const AuditLog = model("AuditLog", new Schema({
  centerId: { ...ref("Center"), index: true },
  userId: ref("User"),
  action: String,
  entity: String,
  entityId: Schema.Types.ObjectId,
  meta: Schema.Types.Mixed,
  ip: String,
}, T));

export const Setting = model("Setting", new Schema({
  key: { type: String, unique: true },
  value: Schema.Types.Mixed,
}));
