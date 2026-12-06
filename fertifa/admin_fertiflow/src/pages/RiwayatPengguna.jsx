import { useCallback, useEffect, useRef, useState } from "react";
import AdminLayout from "./AdminLayout";
import { apiFetch } from "../lib/api";
import "../styles/Pengguna.css";
import "../styles/RiwayatPengguna.css";
import {
  IconRestore,
  IconTrash,
  IconClockWarning,
  IconClose,
} from "../components/Icons.jsx";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

const toDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const fmtDate = (value) => {
  const date = toDate(value);
  if (!date) return "-";
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
};

const fmtDateTime = (value) => {
  const date = toDate(value);
  if (!date) return "-";
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${fmtDate(date)}, ${hours}.${minutes}`;
};

const autoDeleteLabel = (daysLeft, autoDeleteAt) => {
  let days = daysLeft === null || daysLeft === undefined ? NaN : Number(daysLeft);

  if (!Number.isFinite(days) && autoDeleteAt) {
    const target = toDate(autoDeleteAt);
    if (target) {
      days = Math.ceil((target.getTime() - Date.now()) / 86400000);
    }
  }

  if (!Number.isFinite(days)) return "-";
  if (days <= 0) return "hari ini";
  if (days === 1) return "besok";
  return `dalam ${days} hari`;
};

function Dialog({ label, titleId, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="backdrop" onMouseDown={onClose}>
      <div
        className="dialog"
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

export default function RiwayatPengguna({ onNavigate, onLogout }) {
  const [deletedUsers, setDeletedUsers] = useState([]);
  const [activeCount, setActiveCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [permanentTarget, setPermanentTarget] = useState(null); // user object atau "ALL"
  const [toastText, setToastText] = useState("");
  const toastTimer = useRef(null);

  const showToast = useCallback((message) => {
    setToastText(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastText(""), 4000);
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current);
    },
    []
  );

  useEffect(() => {
    let cancelled = false;

    const fetchHistory = async () => {
      try {
        const res = await apiFetch("/admin/users/trashed");
        if (!res.ok) throw new Error("Gagal mengambil riwayat pengguna");

        const data = await res.json();
        const mapped = (data.users || []).map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          device: u.device || "-",
          registeredAt: fmtDate(u.date),
          deletedAt: fmtDateTime(u.deleted_at),
          autoDelete: autoDeleteLabel(u.days_left, u.auto_delete_at),
        }));

        if (cancelled) return;
        setDeletedUsers(mapped);
        setActiveCount(Number(data.active_count) || 0);
        setError("");
      } catch (err) {
        if (cancelled) return;
        console.warn("Gagal memuat riwayat pengguna:", err);
        setError("Tidak bisa memuat riwayat dari API. Pastikan backend Next.js sedang berjalan.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchHistory();

    return () => {
      cancelled = true;
    };
  }, []);

  const restoreUser = async (user) => {
    if (busy) return;
    setBusy(true);

    try {
      const res = await apiFetch(`/admin/users/${user.id}/restore`, {
        method: "PATCH",
      });
      if (!res.ok) throw new Error("Gagal memulihkan pengguna");

      setDeletedUsers((list) => list.filter((u) => u.id !== user.id));
      setActiveCount((count) => count + 1);
      showToast(`${user.name} dipulihkan`);
    } catch (err) {
      console.warn(err);
      showToast(`Gagal memulihkan ${user.name}`);
    } finally {
      setBusy(false);
    }
  };

  const restoreAll = async () => {
    if (busy || deletedUsers.length === 0) return;
    const count = deletedUsers.length;
    setBusy(true);

    try {
      const res = await apiFetch("/admin/users/restore-all", {
        method: "POST",
      });
      if (!res.ok) throw new Error("Gagal memulihkan semua pengguna");

      setDeletedUsers([]);
      setActiveCount((value) => value + count);
      showToast(`${count} pengguna dipulihkan`);
    } catch (err) {
      console.warn(err);
      showToast("Gagal memulihkan semua pengguna");
    } finally {
      setBusy(false);
    }
  };

  const confirmPermanentDelete = async () => {
    if (!permanentTarget || busy) return;
    const target = permanentTarget;
    setBusy(true);

    try {
      if (target === "ALL") {
        const res = await apiFetch("/admin/users/trashed", {
          method: "DELETE",
        });
        if (!res.ok) throw new Error("Gagal menghapus semua riwayat");

        setDeletedUsers([]);
        showToast("Semua riwayat pengguna dihapus permanen");
      } else {
        const res = await apiFetch(`/admin/users/${target.id}/force`, {
          method: "DELETE",
        });
        if (!res.ok) throw new Error("Gagal menghapus pengguna permanen");

        setDeletedUsers((list) => list.filter((u) => u.id !== target.id));
        showToast(`${target.name} dihapus permanen`);
      }

      setPermanentTarget(null);
    } catch (err) {
      console.warn(err);
      showToast("Gagal menghapus permanen");
    } finally {
      setBusy(false);
    }
  };

  const closePermanentDialog = () => {
    if (!busy) setPermanentTarget(null);
  };

  return (
    <AdminLayout
      active="riwayat-pengguna"
      title="Riwayat Pengguna"
      userCount={activeCount}
      onNavigate={onNavigate}
      onLogout={onLogout}
      defaultHistoryOpen
    >
      <p className="page-eyebrow">Data pengguna yang sudah dihapus</p>
      <h1 className="page-title">Riwayat Pengguna</h1>

      <article className="card pg-card rp-card">
        <div className="rp-card-head">
          <div>
            <h3 className="pg-title">Riwayat pengguna yang dihapus</h3>
            <p className="pg-sub">
              {loading
                ? "Memuat riwayat pengguna..."
                : deletedUsers.length > 0
                  ? `${deletedUsers.length} pengguna · yang terbaru di atas`
                  : "Pengguna yang dihapus akan tercatat di sini"}
            </p>
          </div>

          {!loading && deletedUsers.length > 0 && (
            <div className="rp-actions">
              <button type="button" className="btn btn-outline-solid" onClick={restoreAll} disabled={busy}>
                <IconRestore />
                <span>Pulihkan semua</span>
              </button>
              <button
                type="button"
                className="btn rp-btn-danger-soft"
                onClick={() => setPermanentTarget("ALL")}
                disabled={busy}
              >
                <IconTrash />
                <span>Hapus semua permanen</span>
              </button>
            </div>
          )}
        </div>

        <div className="rp-retention" role="note">
          <IconClockWarning />
          <span>
            Data di riwayat ini <strong>terhapus permanen otomatis 30 hari</strong> setelah dihapus. Pulihkan sebelum
            batas waktunya, atau hapus permanen sekarang.
          </span>
        </div>

        {error && <p className="rp-error">{error}</p>}

        <div className="table-wrap">
          <table className="table rp-table">
            <thead>
              <tr>
                <th style={{ width: "17%" }}>NAMA</th>
                <th style={{ width: "20%" }}>EMAIL</th>
                <th style={{ width: "12%" }}>PERANGKAT</th>
                <th style={{ width: "11%" }}>TERDAFTAR</th>
                <th style={{ width: "15%" }}>DIHAPUS PADA</th>
                <th style={{ width: "14%" }}>TERHAPUS OTOMATIS</th>
                <th style={{ width: "11%" }} className="th-right">
                  AKSI
                </th>
              </tr>
            </thead>
            <tbody>
              {deletedUsers.map((user) => (
                <tr key={user.id} className="rp-row">
                  <td className="cell-name">{user.name}</td>
                  <td className="cell-muted">{user.email}</td>
                  <td className="cell-small">{user.device}</td>
                  <td className="cell-muted">{user.registeredAt}</td>
                  <td className="cell-muted">{user.deletedAt}</td>
                  <td className="rp-auto">{user.autoDelete}</td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => restoreUser(user)}
                        title={`Pulihkan ${user.name}`}
                        aria-label={`Pulihkan ${user.name}`}
                        disabled={busy}
                      >
                        <IconRestore />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => setPermanentTarget(user)}
                        title={`Hapus permanen ${user.name}`}
                        aria-label={`Hapus permanen ${user.name}`}
                        disabled={busy}
                      >
                        <IconTrash />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {loading && <p className="empty">Memuat riwayat pengguna...</p>}

          {!loading && !error && deletedUsers.length === 0 && (
            <p className="empty">
              Belum ada pengguna yang dihapus. Pengguna yang dihapus dari halaman Pengguna akan muncul di sini.
            </p>
          )}
        </div>
      </article>


      {permanentTarget && (
        <Dialog label="HAPUS PERMANEN" titleId="dlg-permanent" onClose={closePermanentDialog}>
          <h2 className="dialog-title">
            {permanentTarget === "ALL"
              ? "Hapus permanen semua pengguna?"
              : `Hapus permanen ${permanentTarget.name}?`}
          </h2>
          <p className="dialog-text">
            {permanentTarget === "ALL"
              ? "Seluruh riwayat pengguna yang dihapus akan dihapus dari database dan tidak bisa dipulihkan lagi."
              : `Riwayat ${permanentTarget.name} akan dihapus dari database dan tidak bisa dipulihkan lagi.`}
          </p>

          <div className="rp-warning">
            <IconTrash />
            <span>
              Data ini akan dihapus dari database dan <strong>tidak bisa dipulihkan lagi.</strong>
            </span>
          </div>

          <div className="dialog-actions">
            <button type="button" className="btn btn-outline-solid" onClick={closePermanentDialog} disabled={busy}>
              Batal
            </button>
            <button type="button" className="btn btn-danger" onClick={confirmPermanentDelete} disabled={busy}>
              <IconTrash />
              <span>{busy ? "Menghapus..." : "Hapus permanen"}</span>
            </button>
          </div>
        </Dialog>
      )}

      {toastText && (
        <div className="rp-toast" role="status">
          {toastText}
        </div>
      )}
    </AdminLayout>
  );
}
