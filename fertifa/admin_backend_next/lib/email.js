import nodemailer from "nodemailer";

/**
 * Pengiriman email tanggapan admin lewat SMTP (Nodemailer).
 *
 * Konfigurasi hanya dibaca dari environment server (`.env.local`), tidak
 * pernah dari frontend maupun Firestore:
 *   EMAIL_ENABLED   - "true" untuk mengaktifkan pengiriman
 *   EMAIL_DRY_RUN   - "true" untuk hanya mencatat payload, tanpa kirim
 *   EMAIL_FROM      - alamat pengirim, mis. "FertiFlow <noreply@domain.id>"
 *   EMAIL_REPLY_TO  - (opsional) alamat Reply-To
 *   APP_NAME        - (opsional) nama aplikasi di isi email
 *   SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS
 *
 * Mode ketat: kalau email penerima kosong/tidak valid, email TIDAK dikirim.
 */

const APP_NAME = () => process.env.APP_NAME || "FertiFlow";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value) {
  const text = String(value || "").trim();
  if (!text) return null;
  return EMAIL_PATTERN.test(text) ? text : null;
}

const isEnabled = () =>
  String(process.env.EMAIL_ENABLED || "").trim().toLowerCase() === "true";

const isDryRun = () =>
  String(process.env.EMAIL_DRY_RUN || "").trim().toLowerCase() === "true";

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

let cachedTransporter = null;

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;

  const host = process.env.SMTP_HOST;
  if (!host) throw new Error("SMTP_HOST belum diatur.");

  const port = Number(process.env.SMTP_PORT || 587);
  const secure =
    String(process.env.SMTP_SECURE || "").trim().toLowerCase() === "true" ||
    port === 465;

  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || "" }
      : undefined,
  });

  return cachedTransporter;
}

function buildSubject(subject) {
  const clean = String(subject || "").replace(/\s+/g, " ").trim();
  return clean ? `Re: ${clean}` : `Re: Saran & Masukan ${APP_NAME()}`;
}

function buildText({ name, reply, originalMessage }) {
  return [
    `Halo ${name || "Pengguna"},`,
    "",
    "Terima kasih telah mengirim saran & masukan kepada kami. Berikut tanggapan admin:",
    "",
    reply,
    "",
    "----- Pesan Anda -----",
    originalMessage || "-",
    "",
    `Email ini dikirim otomatis oleh ${APP_NAME()}. Mohon tidak membalas langsung ke alamat ini.`,
  ].join("\n");
}

function buildHtml({ name, reply, originalMessage }) {
  const safeReply = escapeHtml(reply).replace(/\r?\n/g, "<br>");
  const safeOriginal = escapeHtml(originalMessage || "-").replace(
    /\r?\n/g,
    "<br>"
  );

  return `<!doctype html>
<html lang="id">
  <body style="margin:0;padding:24px;background:#f3f9f6;font-family:Arial,Helvetica,sans-serif;color:#0f2a22;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #d9ebe3;border-radius:16px;padding:24px;">
      <p style="margin:0 0 12px;font-size:15px;">Halo <strong>${escapeHtml(
        name || "Pengguna"
      )}</strong>,</p>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">
        Terima kasih telah mengirim saran &amp; masukan kepada kami. Berikut tanggapan admin:
      </p>
      <div style="margin:0 0 18px;padding:14px 16px;border-left:3px solid #10b981;background:#f3f9f6;border-radius:10px;font-size:14px;line-height:1.6;">
        ${safeReply}
      </div>
      <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#587067;">Pesan Anda</p>
      <div style="margin:0 0 18px;padding:12px 14px;border:1px solid #d9ebe3;border-radius:10px;font-size:13px;line-height:1.6;color:#587067;">
        ${safeOriginal}
      </div>
      <p style="margin:0;font-size:12px;color:#587067;">
        Email ini dikirim otomatis oleh ${escapeHtml(APP_NAME())}. Mohon tidak membalas langsung ke alamat ini.
      </p>
    </div>
  </body>
</html>`;
}

function buildInvitationText({ name, resetLink }) {
  return [
    `Halo ${name || "Pengguna"},`,
    "",
    "Admin FertiFlow telah mendaftarkan akun Anda.",
    "Buat kata sandi baru melalui tautan berikut:",
    resetLink,
    "",
    "Tautan dapat kedaluwarsa. Jika tautan sudah tidak berlaku, gunakan fitur lupa kata sandi pada aplikasi.",
    "",
    `Email ini dikirim otomatis oleh ${APP_NAME()}. Mohon tidak membalas langsung ke alamat ini.`,
  ].join("\n");
}

function buildInvitationHtml({ name, resetLink }) {
  return `<!doctype html>
<html lang="id">
  <body style="margin:0;padding:24px;background:#f3f9f6;font-family:Arial,Helvetica,sans-serif;color:#0f2a22;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #d9ebe3;border-radius:16px;padding:24px;">
      <p style="margin:0 0 12px;font-size:15px;">Halo <strong>${escapeHtml(
        name || "Pengguna"
      )}</strong>,</p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;">
        Admin FertiFlow telah mendaftarkan akun Anda. Buat kata sandi baru untuk mulai menggunakan aplikasi.
      </p>
      <p style="margin:0 0 20px;">
        <a href="${escapeHtml(resetLink)}" style="display:inline-block;padding:12px 18px;border-radius:10px;background:#10b981;color:#ffffff;text-decoration:none;font-weight:700;">
          Buat Kata Sandi
        </a>
      </p>
      <p style="margin:0 0 18px;font-size:12px;line-height:1.6;color:#587067;">
        Jika tombol tidak berfungsi, buka tautan berikut:<br>
        <a href="${escapeHtml(resetLink)}" style="color:#087f5b;word-break:break-all;">${escapeHtml(resetLink)}</a>
      </p>
      <p style="margin:0;font-size:12px;color:#587067;">
        Tautan dapat kedaluwarsa. Jika sudah tidak berlaku, gunakan fitur lupa kata sandi pada aplikasi.
      </p>
    </div>
  </body>
</html>`;
}

/**
 * Kirim tanggapan admin ke email pengirim saran.
 *
 * @returns {Promise<{
 *   sent: boolean,
 *   skipped: boolean,
 *   reason?: string,
 *   to?: string|null,
 *   messageId?: string,
 *   error?: string,
 *   dryRun?: boolean
 * }>}
 */
export async function sendReplyEmail({
  to,
  name,
  subject,
  originalMessage,
  reply,
} = {}) {
  // Mode ketat: tidak ada email valid -> jangan pernah mencoba kirim.
  const recipient = normalizeEmail(to);
  if (!recipient) {
    console.warn(
      "[email] dilewati: pengguna tidak mengisi email yang valid (mode ketat)."
    );
    return {
      sent: false,
      skipped: true,
      reason: "no-email",
      to: null,
    };
  }

  if (!isEnabled()) {
    console.warn(
      "[email] dilewati: EMAIL_ENABLED belum 'true'. Email tidak dikirim."
    );
    return {
      sent: false,
      skipped: true,
      reason: "disabled",
      to: recipient,
    };
  }

  const from = String(process.env.EMAIL_FROM || "").trim();
  if (!from) {
    console.error("[email] gagal: EMAIL_FROM belum diatur.");
    return {
      sent: false,
      skipped: false,
      reason: "config-error",
      to: recipient,
      error: "EMAIL_FROM belum diatur.",
    };
  }

  const mail = {
    from,
    to: recipient,
    subject: buildSubject(subject),
    text: buildText({ name, reply, originalMessage }),
    html: buildHtml({ name, reply, originalMessage }),
  };

  const replyTo = String(process.env.EMAIL_REPLY_TO || "").trim();
  if (replyTo) mail.replyTo = replyTo;

  if (isDryRun()) {
    console.info("[email] DRY RUN, tidak dikirim:", {
      to: mail.to,
      subject: mail.subject,
    });
    return {
      sent: false,
      skipped: true,
      dryRun: true,
      reason: "dry-run",
      to: recipient,
      messageId: `dry-run-${Date.now()}`,
    };
  }

  try {
    const info = await getTransporter().sendMail(mail);
    let previewUrl = null;
    try {
      // Hanya terisi untuk akun uji Ethereal (nodemailer). Null untuk SMTP biasa.
      previewUrl = nodemailer.getTestMessageUrl(info) || null;
    } catch {
      previewUrl = null;
    }
    return {
      sent: true,
      skipped: false,
      to: recipient,
      messageId: info?.messageId || null,
      previewUrl,
    };
  } catch (error) {
    console.error("[email] gagal mengirim tanggapan:", error?.message);
    return {
      sent: false,
      skipped: false,
      to: recipient,
      error: error?.message || "Gagal mengirim email.",
    };
  }
}

export async function sendInvitationEmail({ to, name, resetLink } = {}) {
  const recipient = normalizeEmail(to);
  if (!recipient) {
    return { sent: false, skipped: true, reason: "no-email", to: null };
  }

  if (!String(resetLink || "").trim()) {
    return {
      sent: false,
      skipped: false,
      reason: "missing-reset-link",
      to: recipient,
      error: "Tautan buat kata sandi tidak tersedia.",
    };
  }

  if (!isEnabled()) {
    return {
      sent: false,
      skipped: true,
      reason: "disabled",
      to: recipient,
    };
  }

  const from = String(process.env.EMAIL_FROM || "").trim();
  if (!from) {
    return {
      sent: false,
      skipped: false,
      reason: "config-error",
      to: recipient,
      error: "EMAIL_FROM belum diatur.",
    };
  }

  const mail = {
    from,
    to: recipient,
    subject: `Buat kata sandi akun ${APP_NAME()}`,
    text: buildInvitationText({ name, resetLink }),
    html: buildInvitationHtml({ name, resetLink }),
  };

  const replyTo = String(process.env.EMAIL_REPLY_TO || "").trim();
  if (replyTo) mail.replyTo = replyTo;

  if (isDryRun()) {
    return {
      sent: false,
      skipped: true,
      dryRun: true,
      reason: "dry-run",
      to: recipient,
      messageId: `dry-run-${Date.now()}`,
    };
  }

  try {
    const info = await getTransporter().sendMail(mail);
    return {
      sent: true,
      skipped: false,
      to: recipient,
      messageId: info?.messageId || null,
      previewUrl: nodemailer.getTestMessageUrl(info) || null,
    };
  } catch (error) {
    console.error("[email] gagal mengirim undangan:", error?.message);
    return {
      sent: false,
      skipped: false,
      to: recipient,
      error: error?.message || "Gagal mengirim email undangan.",
    };
  }
}
