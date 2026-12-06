import { Timestamp } from "firebase-admin/firestore";
import { getDb } from "./firebase-admin.js";
import { toDate } from "./firestore-utils.js";
import { sendReplyEmail } from "./email.js";

/**
 * Halaman Saran & Masukan membaca collection `saran` (pesan dari landing
 * page). Isi `saran` bersifat read-only: admin tidak pernah mengubah atau
 * menghapus dokumen di collection ini.
 *
 * Status baca & tanggapan admin disimpan terpisah di `saran_admin` dengan
 * id dokumen yang sama, lalu digabung saat dibaca.
 */
const FEEDBACK = "saran";
const FEEDBACK_ADMIN = "saran_admin";
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const formatDate = (value) => {
  const date = toDate(value);
  if (!date) return "-";
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
};

const makeExcerpt = (text, max = 70) => {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max)}...` : clean;
};

const makeSubject = (text, max = 60) => {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "Saran & Masukan";

  const firstSentence = clean.split(/[.!?]/)[0].trim() || clean;
  return firstSentence.length > max
    ? `${firstSentence.slice(0, max).trim()}...`
    : firstSentence;
};

const normalizeStatus = (value) => {
  const text = String(value || "").trim().toLowerCase();

  if (["unread", "belum dibaca", "belum_dibaca", "baru", "new", "pending"].includes(text)) {
    return "unread";
  }
  if (["read", "sudah dibaca", "sudah_dibaca", "dibaca"].includes(text)) {
    return "read";
  }
  if (
    ["replied", "sudah ditanggapi", "sudah_ditanggapi", "ditanggapi", "selesai"].includes(
      text
    )
  ) {
    return "replied";
  }
  return "unread";
};

export function formatFeedback(doc, admin = null) {
  const data = doc.data() || {};
  const adminData = admin || {};
  const fullText = data.pesan || data.kritik_saran || data.pesan_masuk || "";
  const reply = adminData.tanggapan ?? data.tanggapan ?? data.reply ?? "";

  // Status dari `saran_admin` menang; kalau belum ada, pakai status asli
  // dari `saran`. Tanggapan yang sudah ada otomatis dianggap "replied".
  const status = normalizeStatus(
    adminData.status || (reply ? "replied" : data.status)
  );

  const subject =
    data.subjek || data.subject || makeSubject(fullText);
  let excerpt = data.excerpt || makeExcerpt(fullText);
  if (excerpt.toLowerCase().startsWith(subject.toLowerCase())) excerpt = "";

  return {
    id: doc.id,
    user: data.nama || data.user || "Pengguna",
    email: data.email || "",
    subject,
    excerpt,
    fullText,
    date: formatDate(
      data.dibuat || data.pesan_dikirim || data.created_at || data.create_at
    ),
    status,
    reply,
    source: data.sumber || "",
  };
}

export async function getFeedbackMessages() {
  const [snapshot, adminSnapshot] = await Promise.all([
    getDb().collection(FEEDBACK).get(),
    getDb().collection(FEEDBACK_ADMIN).get(),
  ]);

  const adminMap = new Map(
    adminSnapshot.docs.map((doc) => [doc.id, doc.data()])
  );

  const docs = snapshot.docs;
  docs.sort((a, b) => {
    const aTime =
      toDate(
        a.data().dibuat ||
          a.data().pesan_dikirim ||
          a.data().created_at ||
          a.data().create_at
      )?.getTime() || 0;
    const bTime =
      toDate(
        b.data().dibuat ||
          b.data().pesan_dikirim ||
          b.data().created_at ||
          b.data().create_at
      )?.getTime() || 0;
    return bTime - aTime;
  });

  return docs.map((doc) =>
    formatFeedback(doc, adminMap.get(doc.id) || null)
  );
}

export async function updateFeedback(id, { status, reply } = {}) {
  const feedbackRef = getDb().collection(FEEDBACK).doc(String(id));
  const feedbackDoc = await feedbackRef.get();
  if (!feedbackDoc.exists) return null;

  const now = Timestamp.now();
  const nextStatus = status || (reply ? "replied" : "read");
  const updates = {
    status: nextStatus,
    update_at: now,
  };

  if (reply !== undefined) updates.tanggapan = reply;
  if (nextStatus === "read" || nextStatus === "replied") updates.dibaca_pada = now;
  if (nextStatus === "replied") updates.ditanggapi_pada = now;

  // Tulis ke `saran_admin`, BUKAN ke `saran`, supaya isi saran tetap utuh.
  const adminRef = getDb().collection(FEEDBACK_ADMIN).doc(String(id));
  await adminRef.set(updates, { merge: true });

  const feedback = formatFeedback(feedbackDoc, updates);
  const replyText = String(updates.tanggapan || "").trim();

  // Hanya status "replied" dengan isi tanggapan yang memicu email.
  // "read" (dibuka otomatis) tidak pernah mengirim email.
  if (nextStatus !== "replied" || !replyText) {
    return { feedback, email: null };
  }

  // Mode ketat: kalau `saran.email` kosong/tidak valid, sendReplyEmail
  // langsung mengembalikan skipped tanpa mencoba menghubungi SMTP.
  const email = await sendReplyEmail({
    to: feedback.email,
    name: feedback.user,
    subject: feedback.subject,
    originalMessage: feedback.fullText,
    reply: replyText,
  });

  // Simpan metadata pengiriman di `saran_admin` saja. Kegagalan email TIDAK
  // membatalkan tanggapan/status yang sudah tersimpan.
  try {
    await adminRef.set(
      {
        email_sent: email.sent === true,
        email_sent_at: email.sent ? now : null,
        email_message_id: email.messageId || null,
        email_to: email.to || null,
        email_error: email.error || (email.skipped ? email.reason : null),
        email_dry_run: email.dryRun === true,
      },
      { merge: true }
    );
  } catch (error) {
    // Jangan gagalkan request hanya karena metadata email gagal disimpan;
    // tanggapan admin sudah tersimpan dan email mungkin sudah terkirim.
    console.warn("[feedback] gagal menyimpan metadata email:", error?.message);
  }

  return { feedback, email };
}
