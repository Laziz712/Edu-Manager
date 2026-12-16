import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { MotionConfig } from "motion/react";
import Layout from "./components/Layout";
import { useAuth } from "./context/AuthContext";
import Attendance from "./pages/Attendance";
import Dashboard from "./pages/Dashboard";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Rating from "./pages/Rating";
import Settings from "./pages/Settings";
import SmsNotifications from "./pages/SmsNotifications";
import StudentPortal from "./pages/StudentPortal";
import {
  Audit,
  Centers,
  Plans,
  PlatformPayments,
  SuperDashboard,
  SuperSettings,
  TrialRequests,
  Users,
} from "./pages/SuperPages";
import { Debtors, Groups, Payments, Staff, Students } from "./pages/TenantPages";
import type { UserRole } from "./types/edumanager";

function LoadingScreen() {
  return (
    <div className="grid h-screen place-items-center bg-[#f8faff] text-sm font-medium text-[#0a1330]">
      Yuklanmoqda…
    </div>
  );
}

function Guard({ roles, children }: { roles?: UserRole[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function RootRoute() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Landing />;
  return <Layout />;
}

function Home() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/" replace />;
  if (user.role === "superadmin") return <Navigate to="/super" replace />;
  if (user.role === "student") return <StudentPortal section="overview" />;
  if (user.role === "teacher") return <Navigate to="/attendance" replace />;
  return <Dashboard />;
}

const A: UserRole[] = ["admin"];
const AM: UserRole[] = ["admin", "manager"];
const ALL: UserRole[] = ["admin", "manager", "teacher"];
const ST: UserRole[] = ["student"];
const S: UserRole[] = ["superadmin"];

const guard = (roles: UserRole[], el: ReactNode) => <Guard roles={roles}>{el}</Guard>;

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/asosiy" element={<Landing />} />
        <Route path="/" element={<RootRoute />}>
          <Route index element={<Home />} />
          <Route path="students" element={guard(ALL, <Students />)} />
          <Route path="groups" element={guard(ALL, <Groups />)} />
          <Route path="staff" element={guard(A, <Staff />)} />
          <Route path="attendance" element={guard(ALL, <Attendance />)} />
          <Route path="rating" element={guard(ALL, <Rating />)} />
          <Route path="payments" element={guard(AM, <Payments />)} />
          <Route path="debtors" element={guard(AM, <Debtors />)} />
          <Route path="sms" element={guard(AM, <SmsNotifications />)} />
          <Route path="settings" element={guard(A, <Settings />)} />
          <Route path="student/attendance" element={guard(ST, <StudentPortal section="attendance" />)} />
          <Route path="student/grades" element={guard(ST, <StudentPortal section="grades" />)} />
          <Route path="student/payments" element={guard(ST, <StudentPortal section="payments" />)} />
          <Route path="student/password" element={guard(ST, <StudentPortal section="password" />)} />
          <Route path="super" element={guard(S, <SuperDashboard />)} />
          <Route path="super/requests" element={guard(S, <TrialRequests />)} />
          <Route path="super/centers" element={guard(S, <Centers />)} />
          <Route path="super/plans" element={guard(S, <Plans />)} />
          <Route path="super/payments" element={guard(S, <PlatformPayments />)} />
          <Route path="super/users" element={guard(S, <Users />)} />
          <Route path="super/audit" element={guard(S, <Audit />)} />
          <Route path="super/settings" element={guard(S, <SuperSettings />)} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </MotionConfig>
  );
}
