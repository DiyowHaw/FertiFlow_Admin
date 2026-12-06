import { useEffect, useMemo, useRef, useState } from "react";
import useAdminTheme from "../hooks/useAdminTheme";
import logo from "../assets/logo.png";
import { apiFetch } from "../lib/api";
import { AdminTabbar } from "./AdminLayout";
import {
  IconGrid,
  IconUsers,
  IconFeedback,
  IconTrend,
  IconChip,
  IconHistory,
  IconUserCheck,
  IconUserOff,
  IconChevron,
  IconMoon,
  IconSun,
  IconLogout,
} from "../components/Icons.jsx";
import "../styles/dashboard.css";

/* ------------------------------------------------------------------ */
/*  Helper tanggal & format                                            */
/* ------------------------------------------------------------------ */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const MONTH_MAP = {
  Jan: 0, Feb: 1, Mar: 2, Apr: 3, Mei: 4, Jun: 5,
  Jul: 6, Agu: 7, Sep: 8, Okt: 9, Nov: 10, Des: 11,
};

const fmtShort = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]}`;
const fmtLong = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const initials = (name) =>
  name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

// Parse tanggal dari backend, contoh: "4 Agu 2026"
const parseJoined = (value) => {
  if (!value) return new Date();
  const parts = String(value).trim().split(/\s+/);
  if (parts.length === 3) {
    const day = parseInt(parts[0], 10);
    const month = MONTH_MAP[parts[1]];
    const year = parseInt(parts[2], 10);
    if (!Number.isNaN(day) && month !== undefined && !Number.isNaN(year)) {
      return new Date(year, month, day);
    }
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
};

function buildSeries(users, days) {
  const today = new Date();
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const baru = users.filter((u) => sameDay(u.date, d)).length;
    const total = users.filter((u) => u.date <= d).length;
    out.push({ date: d, label: fmtShort(d), baru, total });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/*  Grafik registrasi (SVG tanpa library)                              */
/* ------------------------------------------------------------------ */
const W = 720;
const H = 270;
const PAD = { l: 38, r: 22, t: 10, b: 36 };

function RegistrationChart({ data, compact }) {
  const [active, setActive] = useState(null);
  const svgRef = useRef(null);

  const pw = W - PAD.l - PAD.r;
  const ph = H - PAD.t - PAD.b;
  const n = data.length;
  const x = (i) => PAD.l + (i * pw) / (n - 1);

  // Skala sumbu Y mengikuti data terbesar, supaya grafik tidak terpotong
  // ketika jumlah pengguna melewati 8 (nilai tetap sebelumnya).
  const maxValue = data.reduce(
    (max, item) => Math.max(max, item.total, item.baru),
    0
  );
  const tickStep = Math.max(1, Math.ceil(maxValue / 4));
  const yMax = tickStep * 4;
  const yTicks = Array.from({ length: 5 }, (_, index) => index * tickStep);
  const y = (v) => PAD.t + ph - (v / yMax) * ph;

  const path = (key) => data.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d[key])}`).join(" ");

  const labelAt = (i) => (compact ? true : (n - 1 - i) % 5 === 0);

  const handlePointer = (e) => {
    const rect = svgRef.current.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - PAD.l) / pw) * (n - 1));
    setActive(Math.max(0, Math.min(n - 1, i)));
  };

  const act = active !== null ? data[active] : null;
  const leftPct = active !== null ? (x(active) / W) * 100 : 0;
  const flip = active !== null && active > (n - 1) / 2;

  return (
    <div className="chart">
      <div className="chart-legend">
        <span>
          <i className="dot dot--green" /> Pendaftar baru per hari
        </span>
        <span>
          <i className="dot dot--blue" /> Total pengguna terdaftar
        </span>
      </div>

      <div className="chart-area">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="chart-svg"
          role="img"
          aria-label="Grafik registrasi pengguna"
          onPointerMove={handlePointer}
          onPointerDown={handlePointer}
          onPointerLeave={() => setActive(null)}
        >
          {yTicks.map((t) => (
            <g key={t}>
              <line className="grid-line" x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
              <text className="axis-text" x={PAD.l - 12} y={y(t) + 3} textAnchor="end">
                {t}
              </text>
            </g>
          ))}

          {data.map((d, i) =>
            labelAt(i) ? (
              <text key={i} className="axis-text" x={x(i)} y={H - 14} textAnchor="middle">
                {d.label}
              </text>
            ) : null
          )}

          {active !== null && (
            <line className="cursor-line" x1={x(active)} x2={x(active)} y1={PAD.t} y2={PAD.t + ph} />
          )}

          <path className="line line--blue" d={path("total")} />
          <path className="line line--green" d={path("baru")} />

          {/* titik */}
          {compact &&
            data.map((d, i) => (
              <g key={i}>
                <circle className="pt pt--blue pt--open" cx={x(i)} cy={y(d.total)} r="3.5" />
                <circle className="pt pt--green pt--open" cx={x(i)} cy={y(d.baru)} r="3.5" />
              </g>
            ))}

          {/* titik terakhir & titik aktif selalu terisi */}
          {[n - 1, active]
            .filter((v, idx, arr) => v !== null && arr.indexOf(v) === idx)
            .map((i) => (
              <g key={`f${i}`}>
                <circle className="pt pt--blue" cx={x(i)} cy={y(data[i].total)} r="5.5" />
                <circle className="pt pt--green" cx={x(i)} cy={y(data[i].baru)} r="5.5" />
              </g>
            ))}
        </svg>

        {act && (
          <div
            className="tooltip"
            style={{
              left: `${leftPct}%`,
              transform: flip ? "translateX(calc(-100% - 12px))" : "translateX(12px)",
            }}
          >
            <strong className="tooltip-title">{act.label}</strong>
            <div className="tooltip-row">
              <span>
                <i className="dot dot--green" /> Pendaftar baru
              </span>
              <b>{act.baru} pengguna</b>
            </div>
            <div className="tooltip-row">
              <span>
                <i className="dot dot--blue" /> Total pengguna
              </span>
              <b>{act.total} pengguna</b>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Halaman Dashboard                                                  */
/* ------------------------------------------------------------------ */
const NAV = [
  { id: "dashboard", label: "Dashboard", icon: <IconGrid /> },
  { id: "pengguna", label: "Pengguna", icon: <IconUsers /> },
  { id: "saran", label: "Saran & Masukan", icon: <IconFeedback /> },
  { id: "sensor", label: "Aktivitas Sensor", icon: <IconTrend /> },
  { id: "scanning", label: "Data Scanning", icon: <IconChip /> },
];

export default function Dashboard({ onLogout, onNavigate, initialPage = "dashboard" }) {
  const [dark, toggleDark] = useAdminTheme();
  const [range, setRange] = useState("7"); // "7" | "30"
  const [page, setPage] = useState(initialPage);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState(null);
  const [deletedUsers, setDeletedUsers] = useState(0);

  // Ambil data dinamis dari API Next.js + Firestore
  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const res = await apiFetch("/admin/dashboard");
        if (!res.ok) throw new Error("Gagal mengambil data dashboard");
        const data = await res.json();

        const mappedUsers = (data.users || []).map((u, index) => ({
          id: u.id ?? index + 1,
          name: u.name,
          email: u.email,
          date: parseJoined(u.joined),
          status: u.status,
          moisture: u.moisture,
          updated: u.updated,
        }));

        // Selalu pakai data API saat berhasil, termasuk ketika daftar kosong.
        setUsers(mappedUsers);
        if (data.stats) {
          setStats(data.stats);
          setDeletedUsers(Number(data.stats.deleted_users) || 0);
        }
      } catch (err) {
        console.warn("Gagal memuat data dashboard:", err);
      }
    };

    fetchDashboard();
  }, []);

  const series = useMemo(() => buildSeries(users, range === "7" ? 7 : 30), [users, range]);
  const newCount = series.reduce((s, d) => s + d.baru, 0);

  const total = stats?.total_users ?? users.length;
  const aktif = stats?.active_nodes ?? users.length;
  const nonaktif = stats?.inactive_count ?? Math.max(0, total - aktif);
  const latest = [...users].sort((a, b) => b.date - a.date).slice(0, 5);

  const statsData = [
    {
      label: "Total pengguna",
      value: total,
      tone: "sky",
      icon: <IconUsers />,
      note: "terdaftar",
    },
    {
      label: "Akses aktif",
      value: aktif,
      tone: "green",
      icon: <IconUserCheck />,
      note: "pengguna dapat memakai FertiFlow",
    },
    {
      label: "Akses nonaktif",
      value: nonaktif,
      tone: "red",
      icon: <IconUserOff />,
      note: "dinonaktifkan admin",
    },
  ];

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
              className={`nav-item ${page === item.id ? "is-active" : ""}`}
              onClick={() => {
                setPage(item.id);
                if (onNavigate) onNavigate(item.id);
              }}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}

          <button
            type="button"
            className={`nav-item ${page === "riwayat-pengguna" ? "is-active" : ""}`}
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
                className={`nav-sub-item ${page === "riwayat-pengguna" ? "is-active" : ""}`}
                onClick={() => {
                  setPage("riwayat-pengguna");
                  if (onNavigate) onNavigate("riwayat-pengguna");
                }}
              >
                Pengguna dihapus
              </button>
            </div>
          )}
        </nav>

        <div className="sidebar-foot">
          <i className="foot-dot" /> Terhubung API · {total} pengguna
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
          <h2 className="topbar-title">Dashboard</h2>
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

        <section className="content">
          <p className="page-eyebrow">Informasi singkat pengguna FertiFlow</p>
          <h1 className="page-title">Dashboard Admin</h1>

          <div className="stats">
            {statsData.map((s) => (
              <article className={`card stat stat--${s.tone}`} key={s.label}>
                <span className="stat-icon">{s.icon}</span>
                <span className="stat-label">{s.label}</span>
                <strong className="stat-value">{s.value}</strong>
                <span className="stat-note">
                  {s.label === "Total pengguna" && deletedUsers > 0 ? (
                    <>
                      {deletedUsers} dihapus ·{" "}
                      <button
                        type="button"
                        className="stat-link"
                        onClick={() => onNavigate && onNavigate("riwayat-pengguna")}
                      >
                        lihat Riwayat
                      </button>
                    </>
                  ) : (
                    s.note
                  )}
                </span>
              </article>
            ))}
          </div>

          <div className="panels">
            <article className="card panel">
              <div className="panel-head">
                <div>
                  <h3 className="panel-title">Pengguna yang registrasi</h3>
                  <p className="panel-sub">
                    {newCount} pendaftar baru · {range === "7" ? "7 hari" : "1 bulan"} terakhir
                  </p>
                </div>
                <div className="segmented" role="tablist" aria-label="Rentang waktu">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={range === "7"}
                    className={range === "7" ? "is-active" : ""}
                    onClick={() => setRange("7")}
                  >
                    7 hari
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={range === "30"}
                    className={range === "30" ? "is-active" : ""}
                    onClick={() => setRange("30")}
                  >
                    1 bulan
                  </button>
                </div>
              </div>

              <RegistrationChart key={range} data={series} compact={range === "7"} />
            </article>

            <article className="card panel">
              <h3 className="panel-title">Pengguna terbaru</h3>
              <p className="panel-sub">{latest.length} pendaftar terakhir</p>

              <ul className="user-list">
                {latest.map((u) => (
                  <li className="user-row" key={u.email}>
                    <span className="avatar">{initials(u.name)}</span>
                    <div className="user-info">
                      <strong>{u.name}</strong>
                      <span>{u.email}</span>
                    </div>
                    <time className="user-date">{fmtLong(u.date)}</time>
                  </li>
                ))}
              </ul>
            </article>
          </div>
        </section>
      </div>

      <AdminTabbar active="dashboard" onNavigate={onNavigate} />
    </div>
  );
}
