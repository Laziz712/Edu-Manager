import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";

const NAV = {
  admin: [["/", "Bosh sahifa"], ["/students", "O'quvchilar"], ["/groups", "Guruhlar"], ["/staff", "Xodimlar"], ["/attendance", "Davomat (Face ID)"], ["/payments", "To'lovlar"], ["/debtors", "Qarzdorlar"], ["/settings", "Sozlamalar"]],
  manager: [["/", "Bosh sahifa"], ["/students", "O'quvchilar"], ["/groups", "Guruhlar"], ["/attendance", "Davomat"], ["/payments", "To'lovlar"], ["/debtors", "Qarzdorlar"]],
  teacher: [["/attendance", "Davomat"], ["/groups", "Guruhlarim"], ["/students", "O'quvchilar"]],
  superadmin: [["/super", "Bosh sahifa"], ["/super/centers", "O'quv markazlar"], ["/super/plans", "Tariflar"], ["/super/payments", "To'lovlar"], ["/super/users", "Foydalanuvchilar"], ["/super/audit", "Tarix (audit)"], ["/super/settings", "Sozlamalar"]],
};

export default function Layout() {
  const { user, center, impersonating, logout, stopImpersonate } = useAuth();
  const nav = useNavigate();
  const isSuper = user.role === "superadmin";
  const items = NAV[user.role] || [];
  const link = (to, label) => (
    <NavLink key={to} to={to} end={to === "/" || to === "/super"} className={({ isActive }) => (isActive ? "active" : "")}>{label}</NavLink>
  );
  const exit = async () => { await stopImpersonate(); nav("/super/centers"); };

  return (
    <>
      {impersonating && (
        <div className="imp">
          <span>Siz «{center?.name}» markazi sifatida kirgansiz (SuperAdmin)</span>
          <button className="btn sm" onClick={exit}>SuperAdminga qaytish</button>
        </div>
      )}
      <div className="app">
        <aside className={isSuper ? "super" : ""}>
          <div className="logo">EduManager<small>{isSuper ? "SuperAdmin panel" : center?.name}</small></div>
          {items.map(([to, l]) => link(to, l))}
          <div className="who">
            {user.name}
            <button className="btn ghost sm" style={{ color: "#C7D2F0", borderColor: "#3B4A7C" }} onClick={async () => { await logout(); nav("/login"); }}>Chiqish</button>
          </div>
        </aside>
        <div style={{ minWidth: 0 }}>
          <nav className={"m" + (isSuper ? " super" : "")}>{items.map(([to, l]) => link(to, l))}</nav>
          <main><Outlet /></main>
        </div>
      </div>
    </>
  );
}
