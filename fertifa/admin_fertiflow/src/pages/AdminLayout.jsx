import { useState } from "react";
import useAdminTheme from "../hooks/useAdminTheme";
import logo from "../assets/logo.png";
import "../styles/dashboard.css";
import {
  IconGrid,
  IconUsers,
  IconFeedback,
  IconTrend,
  IconChip,
  IconHistory,
  IconChevron,
  IconMoon,
  IconSun,
  IconLogout,
} from "../components/Icons.jsx";

/* ------------------------------------------------------------------ */
/*  Navigasi                                                           */
/* ------------------------------------------------------------------ */
const NAV = [
  { id: "dashboard", label: "Dashboard", icon: <IconGrid /> },
  { id: "pengguna", label: "Pengguna", icon: <IconUsers /> },
  { id: "saran", label: "Saran & Masukan", icon: <IconFeedback /> },
  { id: "sensor", label: "Aktivitas Sensor", icon: <IconTrend /> },
  { id: "scanning", label: "Data Scanning", icon: <IconChip /> },
];

/* Navigasi bawah khusus layar kecil, sama seperti versi backup admin. */
export function AdminTabbar({ active = "dashboard", onNavigate }) {
  const items = [
    ...NAV,
    { id: "riwayat-pengguna", label: "Riwayat", icon: <IconHistory /> },
  ];

  return (
    <nav className="tabbar" aria-label="Navigasi admin">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`tabbar-item ${active === item.id ? "is-active" : ""}`}
          onClick={() => onNavigate && onNavigate(item.id)}
          aria-current={active === item.id ? "page" : undefined}
          aria-label={item.label}
        >
          {item.icon}
          <span>{item.id === "riwayat-pengguna" ? "Riwayat" : item.label}</span>
        </button>
      ))}
    </nav>
  );
}

export default function AdminLayout({
  active = "dashboard",
  title = "Dashboard",
  userCount = 0,
  onNavigate,
  onLogout,
  defaultHistoryOpen = false,
  children,
}) {
  const [dark, toggleDark] = useAdminTheme();
  const [historyOpen, setHistoryOpen] = useState(defaultHistoryOpen);

  const go = (id) => {
    if (onNavigate) onNavigate(id);
  };

  return (
    <div className="app" data-theme={dark ? "dark" : "light"}>
      {/* ---------- Sidebar ---------- */}
      <aside className="sidebar">
        <div className="brand">
          <img className="brand-logo" src={logo} alt="FertiFlow Admin" />
        </div>

        <p className="nav-section">ADMIN</p>
        <nav className="nav">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${active === item.id ? "is-active" : ""}`}
              onClick={() => go(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}

          <button
            type="button"
            className={`nav-item ${active === "riwayat-pengguna" ? "is-active" : ""}`}
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen((v) => !v)}
          >
            <IconHistory />
            <span>Riwayat dihapus</span>
            <span className="nav-chevron">
              <IconChevron open={historyOpen} />
            </span>
          </button>
          {historyOpen && (
            <div className="nav-sub">
              <button
                type="button"
                className={`nav-sub-item ${active === "riwayat-pengguna" ? "is-active" : ""}`}
                onClick={() => go("riwayat-pengguna")}
              >
                Pengguna dihapus
              </button>
            </div>
          )}
        </nav>

        <div className="sidebar-foot">
          <i className="foot-dot" /> Terhubung API · {userCount} pengguna
        </div>
        <button type="button" className="side-logout" onClick={onLogout}>
          <IconLogout />
          <span>Keluar</span>
        </button>
      </aside>

      {/* ---------- Konten ---------- */}
      <div className="main">
        <header className="topbar">
          <img className="topbar-logo" src={logo} alt="FertiFlow Admin" />
          <h2 className="topbar-title">{title}</h2>
          <div className="topbar-actions">
            <button
              type="button"
              className="btn-outline btn-icon"
              onClick={toggleDark}
              aria-label={dark ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
            >
              {dark ? <IconSun /> : <IconMoon />}
            </button>
            <button type="button" className="btn-outline topbar-logout" onClick={onLogout}>
              Keluar
            </button>
          </div>
        </header>

        <section className="content">{children}</section>
      </div>

      <AdminTabbar active={active} onNavigate={onNavigate} />
    </div>
  );
}
