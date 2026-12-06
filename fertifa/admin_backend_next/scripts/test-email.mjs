#!/usr/bin/env node
/**
 * Uji pengiriman email tanggapan admin.
 *
 * Mode default (tanpa kredensial):
 *   npm run test:email
 *   -> memakai Ethereal (SMTP uji nyata dari Nodemailer), lalu mencetak
 *      link preview supaya isi email bisa dilihat di browser.
 *
 * Kirim ke email sendiri lewat SMTP di .env.local:
 *   npm run test:email -- --real --to=kamu@contoh.com
 *   -> butuh EMAIL_ENABLED=true, EMAIL_FROM, dan SMTP_* di .env.local.
 *
 * Hanya cek payload tanpa mengirim:
 *   npm run test:email -- --dry
 */

import nodemailer from "nodemailer";
import { sendReplyEmail } from "../lib/email.js";

const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(name);
const getOption = (name, fallback = "") => {
  const prefix = `${name}=`;
  const found = args.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
};

const emailFromHeader = (value) => {
  const text = String(value || "").trim();
  const angle = text.match(/<([^>]+)>/);
  if (angle) return angle[1].trim();
  const plain = text.match(/[^\s<>]+@[^\s<>]+/);
  return plain ? plain[0] : "";
};

const MODE_REAL = hasFlag("--real");
const MODE_DRY = hasFlag("--dry");

const line = (text = "") => console.log(text);
const ok = (text) => console.log(`  [OK]    ${text}`);
const fail = (text) => console.error(`  [GAGAL] ${text}`);

async function main() {
  line("=== Uji email tanggapan admin FertiFlow ===");

  let to = getOption("--to");

  if (MODE_REAL) {
    line("Mode: SMTP nyata dari .env.local");
    to = to || process.env.SMTP_USER || emailFromHeader(process.env.EMAIL_FROM);
    if (!to) {
      fail("Mode --real butuh --to=email@kamu.com atau SMTP_USER di .env.local.");
      line("Contoh: npm run test:email -- --real --to=kamu@gmail.com");
      process.exit(1);
    }
    if (String(process.env.EMAIL_ENABLED || "").toLowerCase() !== "true") {
      fail("EMAIL_ENABLED belum 'true' di .env.local.");
      process.exit(1);
    }
    if (!String(process.env.EMAIL_FROM || "").trim()) {
      fail("EMAIL_FROM belum diisi di .env.local.");
      process.exit(1);
    }
  } else if (MODE_DRY) {
    line("Mode: dry run (tidak benar-benar mengirim)");
    to = to || "petani@contoh.com";
    process.env.EMAIL_ENABLED = "true";
    process.env.EMAIL_DRY_RUN = "true";
    process.env.EMAIL_FROM =
      process.env.EMAIL_FROM || "FertiFlow <noreply@fertiflow.local>";
  } else {
    line("Mode: Ethereal (SMTP uji nyata, tanpa kredensial)");
    const account = await nodemailer.createTestAccount();
    to = to || "petani@contoh.com";
    process.env.EMAIL_ENABLED = "true";
    process.env.EMAIL_DRY_RUN = "false";
    process.env.EMAIL_FROM = `FertiFlow <${account.user}>`;
    process.env.SMTP_HOST = account.smtp.host;
    process.env.SMTP_PORT = String(account.smtp.port);
    process.env.SMTP_SECURE = String(account.smtp.secure);
    process.env.SMTP_USER = account.user;
    process.env.SMTP_PASS = account.pass;
    line(`Akun uji: ${account.user}`);
  }

  line(`Penerima: ${to}`);
  line("");

  const result = await sendReplyEmail({
    to,
    name: "Budi Santoso",
    subject: "Tes pengiriman email tanggapan",
    originalMessage:
      "Mohon tambahkan notifikasi saat air tandon hampir habis, supaya saya bisa segera mengisi ulang.",
    reply:
      "Terima kasih sarannya. Fitur notifikasi tandon sedang kami kembangkan dan akan segera tersedia.",
  });

  line("Hasil pengiriman:");
  line(JSON.stringify(result, null, 2));
  line("");

  let sendOk = false;
  if (MODE_DRY) {
    if (result.dryRun && result.reason === "dry-run") {
      ok("Dry run berhasil. Payload email valid, tidak ada email yang dikirim.");
      sendOk = true;
    } else {
      fail("Dry run tidak sesuai harapan.");
    }
  } else if (result.sent) {
    ok(`Email berhasil diterima SMTP untuk ${result.to}.`);
    if (result.messageId) ok(`Message ID: ${result.messageId}`);
    if (result.previewUrl) {
      line("");
      line("  Buka email hasilnya di browser:");
      line(`  ${result.previewUrl}`);
    }
    sendOk = true;
  } else {
    fail(`Email gagal: ${result.error || result.reason || "penyebab tidak diketahui"}`);
  }

  // Uji mode ketat: email kosong harus langsung berhenti tanpa SMTP.
  line("");
  line("Uji mode ketat (pengguna tidak mengisi email):");
  const strict = await sendReplyEmail({
    to: "",
    name: "Tanpa Email",
    subject: "Tes mode ketat",
    originalMessage: "Pesan tanpa email.",
    reply: "Balasan tidak boleh dikirim.",
  });
  line(JSON.stringify(strict, null, 2));

  const strictOk = !strict.sent && strict.reason === "no-email";
  if (strictOk) {
    ok("Email kosong TIDAK dikirim dan tidak ada percobaan SMTP.");
  } else {
    fail("Mode ketat gagal: email kosong seharusnya menghasilkan reason 'no-email'.");
  }

  line("");
  if (sendOk && strictOk) {
    line("HASIL: SEMUA UJI BERHASIL.");
    process.exit(0);
  }
  line("HASIL: ADA UJI YANG GAGAL.");
  process.exit(1);
}

main().catch((error) => {
  console.error("");
  fail(error?.stack || error?.message || String(error));
  process.exit(1);
});
