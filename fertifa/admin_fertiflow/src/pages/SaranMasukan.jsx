import { useEffect, useMemo, useRef, useState } from "react";
import AdminLayout from "./AdminLayout";
import { apiFetch } from "../lib/api";
import "../styles/Pengguna.css";
import "../styles/SaranMasukan.css";
import { SearchIcon, EyeIcon, CloseIcon } from "../components/Icons.jsx";

const STATUS_META = {
  unread: { label: "Belum dibaca", className: "badge-unread" },
  read: { label: "Sudah dibaca", className: "badge-read" },
  replied: { label: "Sudah ditanggapi", className: "badge-replied" },
};

export default function SaranMasukan({ onNavigate, onLogout }) {
  const [messages, setMessages] = useState([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // all | unread | read | replied

  // Modal detail/tanggapi pesan
  const [viewMessage, setViewMessage] = useState(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [toastText, setToastText] = useState("");
  const toastTimer = useRef(null);

  const showToast = (message) => {
    setToastText(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastText(""), 4000);
  };

  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current);
    },
    []
  );

  // Ambil saran & masukan dari API Next.js + Firestore (collection saran).
  // Isi `saran` read-only; status baca & tanggapan admin disimpan di `saran_admin`.
  useEffect(() => {
    let cancelled = false;

    const fetchMessages = async () => {
      try {
        const [res, usersRes] = await Promise.all([
          apiFetch("/admin/feedback"),
          apiFetch("/admin/users").catch(() => null),
        ]);
        if (!res.ok) throw new Error("Gagal mengambil saran & masukan");
        const data = await res.json();
        const usersData =
          usersRes && usersRes.ok
            ? await usersRes.json().catch(() => null)
            : null;
        if (cancelled) return;

        if (Array.isArray(data.messages)) {
          setMessages(
            data.messages.map((msg) => ({
              id: msg.id,
              user: msg.user || "Pengguna",
              email: msg.email || "",
              subject: msg.subject || "Saran & Masukan",
              excerpt: msg.excerpt || "",
              fullText: msg.fullText || "",
              date: msg.date || "-",
              status: msg.status || "unread",
              reply: msg.reply || "",
            }))
          );
        }

        // Sidebar menampilkan jumlah seluruh pengguna, bukan hanya pengirim
        // pesan, supaya konsisten dengan halaman admin lain.
        if (usersData && Array.isArray(usersData.users)) {
          setTotalUsers(usersData.users.length);
        }
      } catch (err) {
        console.warn("Gagal memuat saran & masukan:", err);
      }
    };

    fetchMessages();
    return () => {
      cancelled = true;
    };
  }, []);

  // Statistik jumlah pesan
  const counts = useMemo(
    () => ({
      all: messages.length,
      unread: messages.filter((m) => m.status === "unread").length,
      read: messages.filter((m) => m.status === "read").length,
      replied: messages.filter((m) => m.status === "replied").length,
    }),
    [messages]
  );

  // Filter berdasarkan tab status & pencarian
  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((item) => {
      const matchesTab = statusFilter === "all" || item.status === statusFilter;
      const matchesQuery =
        !q ||
        item.user.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.fullText.toLowerCase().includes(q);
      return matchesTab && matchesQuery;
    });
  }, [messages, statusFilter, searchQuery]);

  // Jumlah pengirim unik untuk info di sidebar
  const uniqueUserCount = useMemo(
    () => new Set(messages.map((m) => m.email).filter(Boolean)).size,
    [messages]
  );

  // Tutup modal detail dengan tombol Escape.
  useEffect(() => {
    if (!viewMessage) return;
    const onKey = (event) => {
      if (event.key === "Escape") setViewMessage(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [viewMessage]);

  // Buka detail pesan & tandai otomatis sebagai "Sudah dibaca"
  const handleOpenDetail = async (msg) => {
    if (msg.status === "unread") {
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, status: "read" } : m))
      );
      setViewMessage({ ...msg, status: "read" });

      try {
        const res = await apiFetch(`/admin/feedback/${msg.id}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "read" }),
        });
        if (!res.ok) throw new Error("Gagal menandai pesan sudah dibaca");
      } catch (err) {
        console.warn(err);
        // Kembalikan status kalau backend gagal supaya angka filter tetap akurat.
        setMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, status: msg.status } : m))
        );
        setViewMessage((prev) =>
          prev && prev.id === msg.id ? { ...prev, status: msg.status } : prev
        );
        showToast("Gagal menandai pesan sudah dibaca");
      }
    } else {
      setViewMessage(msg);
    }
    setReplyDraft(msg.reply || "");
  };

  // Simpan balasan admin & ubah status menjadi "Sudah ditanggapi".
  // Backend juga mengirim balasan ke email pengirim (mode ketat: hanya jika
  // pengguna mengisi email yang valid).
  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!viewMessage || !replyDraft.trim() || sendingReply) return;

    const reply = replyDraft.trim();
    setSendingReply(true);

    try {
      const res = await apiFetch(`/admin/feedback/${viewMessage.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "replied", reply }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.message || "Gagal mengirim tanggapan");
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === viewMessage.id
            ? { ...m, status: "replied", reply }
            : m
        )
      );

      const email = data?.email;
      if (email?.sent) {
        showToast(
          `Tanggapan terkirim dan email dikirim ke ${email.to || viewMessage.email}`
        );
      } else if (email?.dryRun) {
        showToast(
          "Tanggapan tersimpan. Email uji (dry run) tidak benar-benar dikirim."
        );
      } else if (email?.reason === "no-email") {
        showToast(
          "Tanggapan tersimpan, tetapi pengguna tidak mengisi email. Email tidak dikirim."
        );
      } else if (email?.reason === "disabled") {
        showToast(
          "Tanggapan tersimpan. Pengiriman email belum diaktifkan di server."
        );
      } else if (email?.error) {
        showToast(
          "Tanggapan tersimpan, tetapi email gagal dikirim ke pengguna."
        );
        console.warn("[saran] email gagal:", email.error);
      } else {
        showToast(`Tanggapan untuk ${viewMessage.user} tersimpan`);
      }

      setViewMessage(null);
      setReplyDraft("");
    } catch (err) {
      console.warn(err);
      showToast("Gagal mengirim tanggapan. Coba lagi.");
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <AdminLayout
      active="saran"
      title="Saran & Masukan"
      userCount={totalUsers || uniqueUserCount}
      onNavigate={onNavigate}
      onLogout={onLogout}
    >
      <p className="page-eyebrow">Masukan dan tanggapan dari pengguna</p>
      <h1 className="page-title">Saran &amp; Masukan Pengguna</h1>

      {/* 3 KARTU RINGKASAN */}
      <div className="stats">
        <article className="card stat">
          <span className="stat-label">Total pesan</span>
          <strong className="stat-value">{counts.all}</strong>
          <span className="stat-note">saran &amp; masukan dari pengguna</span>
        </article>

        <article className="card stat">
          <span className="stat-label">Belum dibaca</span>
          <strong className="stat-value">{counts.unread}</strong>
          <span className="stat-note">pesan baru dari pengguna</span>
        </article>

        <article className="card stat">
          <span className="stat-label">Sudah ditanggapi</span>
          <strong className="stat-value">{counts.replied}</strong>
          <span className="stat-note">dari {counts.all} pesan</span>
        </article>
      </div>

      {/* KARTU DAFTAR PESAN MASUK */}
      <article className="card pg-card sm-list-card">
        <h3 className="pg-title">
          {counts.all} pesan · {counts.unread} belum dibaca
        </h3>
        <p className="pg-sub">Klik baris atau ikon mata untuk melihat detail dan menanggapi pesan.</p>

        {/* BARIS PENCARIAN & FILTER TAB */}
        <div className="pg-toolbar">
          <label className="search">
            <SearchIcon />
            <input
              type="search"
              placeholder="Cari nama, email, atau isi pesan"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </label>

          <div className="pg-filter" role="tablist" aria-label="Filter status pesan">
            {[
              { key: "all", label: "Semua", count: counts.all },
              { key: "unread", label: "Belum dibaca", count: counts.unread },
              { key: "read", label: "Sudah dibaca", count: counts.read },
              { key: "replied", label: "Sudah ditanggapi", count: counts.replied },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.key}
                className={statusFilter === tab.key ? "is-active" : ""}
                onClick={() => setStatusFilter(tab.key)}
              >
                {tab.label} <span className="pg-filter-count">{tab.count}</span>
              </button>
            ))}
          </div>
        </div>

        {/* TABEL PESAN */}
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: "20%" }}>PENGGUNA</th>
                <th style={{ width: "35%" }}>PESAN</th>
                <th style={{ width: "12%" }}>DIKIRIM</th>
                <th style={{ width: "21%" }}>STATUS</th>
                <th style={{ width: "12%" }} className="th-right">
                  AKSI
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredMessages.map((msg) => {
                const badge = STATUS_META[msg.status] || STATUS_META.unread;
                return (
                  <tr
                    key={msg.id}
                    tabIndex={0}
                    onClick={() => handleOpenDetail(msg)}
                    onKeyDown={(e) => e.key === "Enter" && handleOpenDetail(msg)}
                  >
                    <td>
                      <div className="cell-name">{msg.user}</div>
                      <div className="cell-small sm-user-email">{msg.email}</div>
                    </td>
                    <td className="sm-td-message">
                      <div className="cell-name sm-msg-subject">{msg.subject}</div>
                      <div className="sm-msg-excerpt">{msg.excerpt}</div>
                    </td>
                    <td className="cell-muted">{msg.date}</td>
                    <td>
                      <span className={`sm-status-badge ${badge.className}`}>
                        <span className="sm-status-dot" />
                        {badge.label}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="sm-row-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDetail(msg);
                          }}
                          title="Lihat & tanggapi pesan"
                          aria-label={`Lihat pesan dari ${msg.user}`}
                        >
                          <EyeIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {filteredMessages.length === 0 && (
            <p className="empty">
              Tidak ada pesan yang sesuai dengan filter saat ini. Coba kata kunci atau filter lain.
            </p>
          )}
        </div>
      </article>

        {/* MODAL DETAIL & TANGGAPI PESAN */}
        {viewMessage && (
          <div className="sm-scrim" onClick={() => setViewMessage(null)}>
            <div
              className="sm-modal"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
            >
              <div className="sm-modal-top">
                <div>
                  <span className="sm-modal-kicker">DETAIL SARAN &amp; MASUKAN</span>
                  <h2 className="sm-modal-title">{viewMessage.subject}</h2>
                </div>
                <button
                  type="button"
                  className="sm-modal-close"
                  onClick={() => setViewMessage(null)}
                  aria-label="Tutup dialog"
                >
                  <CloseIcon />
                </button>
              </div>

              <div className="sm-detail-sender">
                <div>
                  <strong>{viewMessage.user}</strong> · <span>{viewMessage.email}</span>
                </div>
                <span className="sm-detail-date">{viewMessage.date}</span>
              </div>

              <div className="sm-detail-body">{viewMessage.fullText}</div>

              {viewMessage.email ? (
                <p className="sm-email-note">
                  Balasan akan dikirim ke <strong>{viewMessage.email}</strong>.
                </p>
              ) : (
                <p className="sm-email-note sm-email-note--empty">
                  Pengguna tidak mengisi email, jadi balasan hanya disimpan di admin.
                </p>
              )}

              <form onSubmit={handleSendReply} className="sm-reply-form">
                <label htmlFor="admin-reply" className="sm-reply-label">
                  Tanggapan Admin
                </label>
                <textarea
                  id="admin-reply"
                  rows="3"
                  placeholder="Tulis balasan untuk pengguna ini..."
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                />
                <div className="sm-modal-footer">
                  <button
                    type="button"
                    className="sm-btn-cancel"
                    onClick={() => setViewMessage(null)}
                    disabled={sendingReply}
                  >
                    Tutup
                  </button>
                  <button
                    type="submit"
                    className="sm-btn-primary"
                    disabled={sendingReply || !replyDraft.trim()}
                  >
                    {sendingReply ? "Mengirim..." : "Kirim tanggapan"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* TOAST NOTIFIKASI */}
      {toastText && (
        <div className="sm-toast" role="status">
          {toastText}
        </div>
      )}
    </AdminLayout>
  );
}
