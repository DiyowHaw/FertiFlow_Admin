import { useEffect, useMemo, useRef, useState } from "react";
import AdminLayout from "./AdminLayout";
import AddUserButton from "../components/AddUserButton";
import AddUserDialog from "../components/AddUserDialog";
import { apiFetch } from "../lib/api";
import "../styles/Pengguna.css";
import {
  IconSearch,
  IconEye,
  IconTrash,
  IconClose,
  PinIcon,
  ExtIcon,
} from "../components/Icons.jsx";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const toDate = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date() : date;
};
const fmtDate = (value) => {
  const d = toDate(value);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
const initials = (name) =>
  name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const num = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

// Luas lahan dihitung dari panjang x lebar bila nilai tersimpan kosong.
const landAreaOf = (user) => {
  const stored = num(user.landArea);
  if (stored > 0) return stored;
  const computed = num(user.landLength) * num(user.landWidth);
  return computed > 0 ? computed : 0;
};

const fmtArea = (value) =>
  new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(value);

const mapsUrl = (latitude, longitude) =>
  `https://www.google.com/maps?q=${encodeURIComponent(`${latitude},${longitude}`)}`;

/* ------------------------------------------------------------------ */
/*  Komponen kecil                                                     */
/* ------------------------------------------------------------------ */
function StatusPill({ active }) {
  return (
    <span className={`pill ${active ? "pill--on" : "pill--off"}`}>
      <i className="pill-dot" />
      {active ? "Aktif" : "Nonaktif"}
    </span>
  );
}

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`switch ${checked ? "is-on" : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
    >
      <span className="switch-knob" />
    </button>
  );
}

function Dialog({ label, titleId, onClose, children, wide = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="backdrop" onMouseDown={onClose}>
      <div
        className={`dialog${wide ? " dialog--wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="dialog-top">
          <span className="dialog-label" id={titleId}>
            {label}
          </span>
          <button type="button" className="dialog-close" onClick={onClose} aria-label="Tutup">
            <IconClose />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Halaman Pengguna                                                   */
/* ------------------------------------------------------------------ */
export default function Pengguna({ onNavigate, onLogout }) {
  const [users, setUsers] = useState([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("semua"); // semua | aktif | nonaktif
  const [detailId, setDetailId] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [toastText, setToastText] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const toastTimer = useRef(null);

  // Ambil daftar pengguna dari API Next.js + Firestore
  useEffect(() => {
    let cancelled = false;

    const fetchUsers = async () => {
      try {
        const res = await apiFetch("/admin/users");
        if (!res.ok) throw new Error("Gagal mengambil data pengguna");
        const data = await res.json();
        if (cancelled) return;

        const mapped = (data.users || []).map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          device: u.device || "-",
          date: toDate(u.date),
          akses: Boolean(u.akses),
          address: u.address || "",
          farmAddress: u.farm_address || "",
          latitude: u.latitude ?? "",
          longitude: u.longitude ?? "",
          landId: u.id_lahan || "",
          landLength: u.land_length ?? "",
          landWidth: u.land_width ?? "",
          landArea: u.land_area ?? "",
        }));

        // Jaga-jaga kalau API mengembalikan dokumen ganda: hitung tiap
        // pengguna sekali saja supaya angka di tombol filter tidak dobel.
        const seen = new Set();
        const unique = mapped.filter((u) => {
          const key = String(u.id || u.email).toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });

        setUsers(unique);
        setLoadError("");
      } catch (err) {
        if (cancelled) return;
        console.warn("Gagal mengambil data pengguna:", err);
        setLoadError(
          "Tidak bisa memuat pengguna dari API. Periksa koneksi server lalu muat ulang halaman."
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchUsers();
    return () => {
      cancelled = true;
    };
  }, []);

  const showToast = (message) => {
    setToastText(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastText(""), 3500);
  };

  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current);
    },
    []
  );

  const handleUserSaved = (created, invitation) => {
    if (!created || !created.id) {
      showToast("Pengguna ditambahkan. Muat ulang daftar untuk melihat data terbaru.");
      return;
    }
    const mapped = {
      id: created.id,
      name: created.name,
      email: created.email,
      device: created.device || "-",
      date: toDate(created.date),
      akses: Boolean(created.akses),
      address: created.address || "",
      farmAddress: created.farm_address || "",
      latitude: created.latitude ?? "",
      longitude: created.longitude ?? "",
      landId: created.id_lahan || "",
      landLength: created.land_length ?? "",
      landWidth: created.land_width ?? "",
      landArea: created.land_area ?? "",
    };

    setUsers((list) => [
      mapped,
      ...list.filter(
        (u) =>
          u.id !== mapped.id &&
          String(u.email).toLowerCase() !== String(mapped.email).toLowerCase()
      ),
    ]);
    setFilter("semua");
    setQuery("");
    setAddOpen(false);
    if (invitation?.sent) {
      showToast("Pengguna ditambahkan; undangan kata sandi dikirim ke email");
    } else if (invitation?.skipped && invitation.reason === "disabled") {
      showToast("Pengguna ditambahkan; pengiriman email belum diaktifkan");
    } else if (invitation?.error) {
      showToast("Pengguna ditambahkan; undangan email gagal dikirim");
    } else {
      showToast("Pengguna berhasil ditambahkan");
    }
  };

  const aktifCount = users.filter((u) => u.akses).length;
  const nonaktifCount = users.length - aktifCount;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === "aktif" && !u.akses) return false;
      if (filter === "nonaktif" && u.akses) return false;
      if (!q) return true;
      return [u.name, u.email, u.device, u.id].some((v) => String(v).toLowerCase().includes(q));
    });
  }, [users, query, filter]);

  const detailUser = users.find((u) => u.id === detailId);
  const deleteUser = users.find((u) => u.id === deleteId);

  // Ubah akses ke backend + update optimistis
  const setAkses = async (id, value) => {
    setUsers((list) => list.map((u) => (u.id === id ? { ...u, akses: value } : u)));

    try {
      const res = await apiFetch(`/admin/users/${id}/access`, {
        method: "PATCH",
        body: JSON.stringify({ akses: value }),
      });
      if (!res.ok) throw new Error("Gagal memperbarui akses");
    } catch (err) {
      console.warn(err);
      // Kembalikan state jika request gagal
      setUsers((list) => list.map((u) => (u.id === id ? { ...u, akses: !value } : u)));
      showToast("Gagal memperbarui akses pengguna");
    }
  };

  // Hapus pengguna di backend
  const removeUser = async (id) => {
    try {
      const res = await apiFetch(`/admin/users/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Gagal menghapus pengguna");

      setUsers((list) => list.filter((u) => u.id !== id));
      setDeleteId(null);
      setDetailId(null);
      showToast("Pengguna dipindahkan ke riwayat dihapus");
    } catch (err) {
      console.warn(err);
      showToast("Gagal menghapus pengguna. Coba lagi.");
    }
  };

  const filters = [
    { id: "semua", label: "Semua", count: users.length },
    { id: "aktif", label: "Aktif", count: aktifCount },
    { id: "nonaktif", label: "Nonaktif", count: nonaktifCount },
  ];

  return (
    <AdminLayout
      active="pengguna"
      title="Pengguna"
      userCount={users.length}
      onNavigate={onNavigate}
      onLogout={onLogout}
      defaultHistoryOpen
    >
      <p className="page-eyebrow">Mengelola data dan akses pengguna</p>
      <h1 className="page-title">Pengguna Terdaftar</h1>

      <article className="card pg-card">
        <h3 className="pg-title">
          {users.length} pengguna · {aktifCount} aktif
        </h3>
        <p className="pg-sub">Klik baris untuk melihat detail pengguna</p>

        {loadError && <p className="pg-error">{loadError}</p>}

        <div className="pg-add-row">
          <AddUserButton onClick={() => setAddOpen(true)} />
        </div>

        <div className="pg-toolbar">
          <label className="search">
            <IconSearch />
            <input
              type="search"
              placeholder="Cari nama, email, atau ID"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>

          <div className="pg-filter" role="tablist" aria-label="Filter status">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                className={filter === f.id ? "is-active" : ""}
                onClick={() => setFilter(f.id)}
              >
                {f.label} <span className="pg-filter-count">{f.count}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: "17%" }}>NAMA</th>
                <th style={{ width: "20%" }}>EMAIL</th>
                <th style={{ width: "13%" }}>PERANGKAT</th>
                <th style={{ width: "10%" }}>LUAS LAHAN</th>
                <th style={{ width: "12%" }}>TERDAFTAR</th>
                <th style={{ width: "10%" }}>STATUS</th>
                <th style={{ width: "9%" }}>AKSES</th>
                <th style={{ width: "9%" }} className="th-right">
                  AKSI
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((u) => (
                <tr
                  key={u.id}
                  tabIndex={0}
                  onClick={() => setDetailId(u.id)}
                  onKeyDown={(e) => e.key === "Enter" && setDetailId(u.id)}
                >
                  <td className="cell-name">{u.name}</td>
                  <td className="cell-muted">{u.email}</td>
                  <td className="cell-small">{u.device}</td>
                  <td className="cell-muted">
                    {landAreaOf(u) > 0 ? `${fmtArea(landAreaOf(u))} m²` : "-"}
                  </td>
                  <td className="cell-muted">{fmtDate(u.date)}</td>
                  <td>
                    <StatusPill active={u.akses} />
                  </td>
                  <td>
                    <Switch
                      checked={u.akses}
                      onChange={(v) => setAkses(u.id, v)}
                      label={`Akses ${u.name}`}
                    />
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Lihat detail ${u.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setDetailId(u.id);
                        }}
                      >
                        <IconEye />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Hapus ${u.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteId(u.id);
                        }}
                      >
                        <IconTrash />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {visible.length === 0 && !loadError && (
            <p className="empty">
              {loading
                ? "Memuat pengguna..."
                : users.length === 0
                  ? "Belum ada pengguna terdaftar."
                  : "Tidak ada pengguna yang cocok. Coba kata kunci atau filter lain."}
            </p>
          )}
        </div>
      </article>

      {/* ---------- Dialog detail ---------- */}
      {detailUser && !deleteUser && (
        <Dialog label="DETAIL PENGGUNA" titleId="dlg-detail" onClose={() => setDetailId(null)} wide>
          <div className="ud-profile">
            <span className="ud-avatar">{initials(detailUser.name)}</span>
            <div>
              <strong className="ud-name">{detailUser.name}</strong>
              <span className="ud-email">{detailUser.email}</span>
              <div className="ud-status"><StatusPill active={detailUser.akses} /></div>
            </div>
          </div>

          <section className="ud-sec" aria-label="Data pengguna">
            <h4>Data pengguna</h4>
            <dl className="ud-info ud-info-4">
              <div className="ud-full">
                <dt>Alamat lengkap</dt>
                <dd>{detailUser.address || "-"}</dd>
              </div>
              <div>
                <dt>Perangkat</dt>
                <dd className="ud-mono">{detailUser.device || "-"}</dd>
              </div>
              <div>
                <dt>Terdaftar</dt>
                <dd>{fmtDate(detailUser.date)}</dd>
              </div>
              <div>
                <dt>Akses</dt>
                <dd>{detailUser.akses ? "Aktif" : "Nonaktif"}</dd>
              </div>
            </dl>
          </section>

          <section className="ud-sec" aria-label="Data lahan">
            <h4>Data lahan</h4>
            <div className="ud-land">
              {detailUser.latitude !== "" && detailUser.longitude !== "" ? (
                <a
                  className="ud-map-card"
                  href={mapsUrl(detailUser.latitude, detailUser.longitude)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Buka titik lahan ${detailUser.name} di Google Maps`}
                >
                  <span className="ud-map-pin" aria-hidden="true">
                    <PinIcon />
                  </span>
                  <span className="ud-map-gps">{`${detailUser.latitude}, ${detailUser.longitude}`}</span>
                  <span className="ud-map-link">
                    Buka di Google Maps
                    <ExtIcon />
                  </span>
                </a>
              ) : (
                <div className="ud-map-card ud-map-card--empty" aria-label="Titik lahan belum diatur">
                  <span className="ud-map-pin" aria-hidden="true">
                    <PinIcon />
                  </span>
                  <span className="ud-map-gps">Titik GPS belum diatur</span>
                </div>
              )}

              <dl className="ud-info ud-land-info">
                {detailUser.landId && (
                  <div className="ud-full">
                    <dt>ID lahan</dt>
                    <dd className="ud-mono">{detailUser.landId}</dd>
                  </div>
                )}
                <div className="ud-full">
                  <dt>Alamat lengkap lahan</dt>
                  <dd>{detailUser.farmAddress || "-"}</dd>
                </div>
                <div className="ud-full">
                  <dt>Titik koordinat GPS</dt>
                  <dd className="ud-mono">
                    {detailUser.latitude !== "" && detailUser.longitude !== ""
                      ? `${detailUser.latitude}, ${detailUser.longitude}`
                      : "-"}
                  </dd>
                </div>
                <div>
                  <dt>Panjang</dt>
                  <dd>{num(detailUser.landLength) > 0 ? `${fmtArea(num(detailUser.landLength))} m` : "-"}</dd>
                </div>
                <div>
                  <dt>Lebar</dt>
                  <dd>{num(detailUser.landWidth) > 0 ? `${fmtArea(num(detailUser.landWidth))} m` : "-"}</dd>
                </div>
                <div>
                  <dt>Luas</dt>
                  <dd>
                    {landAreaOf(detailUser) > 0 ? (
                      <>
                        {fmtArea(landAreaOf(detailUser))} m²{" "}
                        <span className="muted">({fmtArea(landAreaOf(detailUser) / 10000)} ha)</span>
                      </>
                    ) : (
                      "-"
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          <div className="ud-actions">
            <button type="button" className="btn ud-btn-danger-ghost" onClick={() => setDeleteId(detailUser.id)}>
              <IconTrash size={16} /> Hapus
            </button>
            <span className="ud-actions-spacer" />
            <button type="button" className="btn btn-outline-solid" onClick={() => setDetailId(null)}>
              Tutup
            </button>
          </div>
        </Dialog>
      )}

      {/* ---------- Dialog hapus ---------- */}
      {deleteUser && (
        <Dialog label="HAPUS PENGGUNA" titleId="dlg-delete" onClose={() => setDeleteId(null)}>
          <h2 className="dialog-title">Hapus {deleteUser.name}?</h2>
          <p className="dialog-text">
            Akun, perangkat <strong>{deleteUser.device}</strong>, dan riwayat sensor milik pengguna ini akan dihapus
            dari daftar pengguna. Datanya tetap tercatat di menu Riwayat dihapus › Pengguna dihapus dan bisa dipulihkan
            dari sana. Kalau hanya ingin menyembunyikan sementara, matikan saja saklar Akses.
          </p>
          <div className="dialog-actions">
            <button type="button" className="btn btn-outline-solid" onClick={() => setDeleteId(null)}>
              Batal
            </button>
            <button type="button" className="btn btn-danger" onClick={() => removeUser(deleteUser.id)}>
              <IconTrash size={16} /> Hapus pengguna
            </button>
          </div>
        </Dialog>
      )}

      {/* ---------- Dialog tambah pengguna ---------- */}
      {addOpen && (
        <AddUserDialog
          users={users}
          onClose={() => setAddOpen(false)}
          onSaved={handleUserSaved}
        />
      )}

      {toastText && (
        <div className="pg-toast" role="status">
          {toastText}
        </div>
      )}
    </AdminLayout>
  );
}
