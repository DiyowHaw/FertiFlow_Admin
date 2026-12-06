import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { getDb } from "./firebase-admin.js";
import { normalizeEmail, toDate, toIso } from "./firestore-utils.js";

const REGISTRATIONS = "registrasi_pengguna";
const USERS = "users";

/**
 * Hash password memakai scrypt bawaan Node.js.
 * Format yang disimpan di field `password`: `scrypt$<salt>$<hash>`.
 * Password asli tidak pernah disimpan sebagai teks biasa.
 */
export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(String(password), salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;

  const [, salt, hash] = parts;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(String(password), salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function formatRegistration(doc) {
  const data = doc.data();
  const createdAt = toDate(data.create_at || data.createdAt || data.created_at);
  const updatedAt = toDate(data.update_at || data.updatedAt || data.updated_at);
  const hasPassword = Boolean(data.password);

  return {
    id: doc.id,
    nama_lengkap: data.nama_lengkap || data.nama || data.name || "",
    email: data.email || "",
    status: data.status || "pending",
    // Password tidak pernah dikirim ke client. Yang tersedia hanya statusnya.
    has_password: hasPassword,
    password: hasPassword ? "••••••••" : "",
    date: toIso(createdAt) || new Date().toISOString(),
    updated_at: toIso(updatedAt),
  };
}

export async function getRegistrationDocs() {
  const snap = await getDb().collection(REGISTRATIONS).get();
  const docs = snap.docs;
  docs.sort((a, b) => {
    const aTime =
      toDate(a.data().create_at || a.data().created_at)?.getTime() || 0;
    const bTime =
      toDate(b.data().create_at || b.data().created_at)?.getTime() || 0;
    return bTime - aTime;
  });
  return docs;
}

export async function getRegistrations() {
  const docs = await getRegistrationDocs();
  return docs.map(formatRegistration);
}

async function emailAlreadyRegistered(email) {
  const normalized = normalizeEmail(email);
  const [registrationSnap, userSnap] = await Promise.all([
    getDb().collection(REGISTRATIONS).get(),
    getDb().collection(USERS).get(),
  ]);

  return (
    registrationSnap.docs.some(
      (doc) => normalizeEmail(doc.data().email) === normalized
    ) ||
    userSnap.docs.some(
      (doc) => normalizeEmail(doc.data().email) === normalized
    )
  );
}

export async function validateRegistrationPayload(body) {
  const errors = {};

  const namaLengkap = String(
    body.nama_lengkap || body.nama || body.name || ""
  ).trim();
  if (!namaLengkap) errors.nama_lengkap = ["Nama lengkap wajib diisi."];
  else if (namaLengkap.length > 255) {
    errors.nama_lengkap = ["Nama lengkap maksimal 255 karakter."];
  }

  const email = String(body.email || "").trim();
  if (!email) errors.email = ["Email wajib diisi."];
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = ["Format email belum valid."];
  } else if (email.length > 255) {
    errors.email = ["Email maksimal 255 karakter."];
  } else if (await emailAlreadyRegistered(email)) {
    errors.email = ["Email sudah terdaftar. Gunakan email lain."];
  }

  const password = String(body.password || "");
  if (!password) errors.password = ["Password wajib diisi."];
  else if (password.length < 6) {
    errors.password = ["Password minimal 6 karakter."];
  }

  return {
    errors,
    values: {
      nama_lengkap: namaLengkap,
      email,
      password,
      status: String(body.status || "pending").trim() || "pending",
    },
  };
}

export async function createRegistration(values) {
  const now = Timestamp.now();
  const ref = getDb().collection(REGISTRATIONS).doc();

  await ref.set({
    id_registrasi: ref.id,
    nama_lengkap: values.nama_lengkap,
    email: values.email,
    password: hashPassword(values.password),
    password_algo: "scrypt",
    status: values.status,
    create_at: now,
    update_at: now,
  });

  const snapshot = await ref.get();
  return formatRegistration(snapshot);
}

export async function deleteRegistration(id) {
  const ref = getDb().collection(REGISTRATIONS).doc(String(id));
  const doc = await ref.get();
  if (!doc.exists) return null;

  const data = formatRegistration(doc);
  await ref.delete();
  return data;
}
