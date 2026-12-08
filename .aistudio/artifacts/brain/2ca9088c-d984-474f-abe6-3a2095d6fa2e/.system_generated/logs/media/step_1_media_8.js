import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./auth.jsx";
import Layout from "./components/Layout.jsx";
import Login from "./pages/Login.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Attendance from "./pages/Attendance.jsx";
import Settings from "./pages/Settings.jsx";
import { Students, Groups, Staff, Payments, Debtors } from "./pages/tenantPages.jsx";
import { SuperDashboard, Centers, Plans, PlatformPayments, Users, Audit, SuperSettings } from "./pages/superPages.jsx";

function Guard({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="center">Yuklanmoqda…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function Home() {
  const { user } = useAuth();
  if (user.role === "superadmin") return <Navigate to="/super" replace />;
  if (user.role === "teacher") return <Navigate to="/attendance" replace />;
  return <Dashboard />;
}

const A = ["admin"], AM = ["admin", "manager"], ALL = ["admin", "manager", "teacher"], S = ["superadmin"];
const g = (roles, el) => <Guard roles={roles}>{el}</Guard>;

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Guard><Layout /></Guard>}>
        <Route path="/" element={<Home />} />
        <Route path="/students" element={g(ALL, <Students />)} />
        <Route path="/groups" element={g(ALL, <Groups />)} />
        <Route path="/staff" element={g(A, <Staff />)} />
        <Route path="/attendance" element={g(ALL, <Attendance />)} />
        <Route path="/payments" element={g(AM, <Payments />)} />
        <Route path="/debtors" element={g(AM, <Debtors />)} />
        <Route path="/settings" element={g(A, <Settings />)} />
        <Route path="/super" element={g(S, <SuperDashboard />)} />
        <Route path="/super/centers" element={g(S, <Centers />)} />
        <Route path="/super/plans" element={g(S, <Plans />)} />
        <Route path="/super/payments" element={g(S, <PlatformPayments />)} />
        <Route path="/super/users" element={g(S, <Users />)} />
        <Route path="/super/audit" element={g(S, <Audit />)} />
        <Route path="/super/settings" element={g(S, <SuperSettings />)} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
