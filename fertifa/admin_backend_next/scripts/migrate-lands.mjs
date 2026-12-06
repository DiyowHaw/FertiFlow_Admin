import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

/**
 * Migrasi data lahan lama dari dokumen `users` ke collection `data_lahan`.
 *
 * Aman dijalankan berulang kali:
 * - Pengguna yang sudah punya dokumen di `data_lahan` dilewati.
 * - Riwayat hapus pengguna yang belum punya `land_data` akan dilengkapi.
 *
 * Jalankan: npm run migrate:lands
 */

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

const serviceAccountPath = path.resolve(
  projectRoot,
  process.env.FIREBASE_SERVICE_ACCOUNT_PATH || "serviceAccountKey.json"
);

let serviceAccount;
try {
  serviceAccount = JSON.parse(readFileSync(serviceAccountPath, "utf8"));
} catch (error) {
  console.error(
    `Tidak bisa membaca service account di ${serviceAccountPath}.`
  );
  console.error(error.message);
  process.exit(1);
}

const app = initializeApp({
  credential: cert(serviceAccount),
  storageBucket:
    process.env.FIREBASE_STORAGE_BUCKET ||
    `${serviceAccount.project_id}.firebasestorage.app`,
});

const db = getFirestore(app);
const LANDS = "data_lahan";

const numberOrNull = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const toTimestamp = (value) => {
  if (!value) return Timestamp.now();
  if (typeof value.toDate === "function") return value;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? Timestamp.now() : Timestamp.fromDate(date);
};

function landFromUser(data = {}, userId) {
  const length = numberOrNull(data.panjang_lahan ?? data.land_length);
  const width = numberOrNull(data.lebar_lahan ?? data.land_width);
  const latitude = numberOrNull(data.latitude);
  const longitude = numberOrNull(data.longitude);
  const kordinat =
    data.kordinat ??
    (latitude !== null && longitude !== null
      ? `${latitude}, ${longitude}`
      : null);

  return {
    id_lahan: `lahan_${userId}`,
    id_user: userId,
    alamat_lengkap:
      data.alamat_lengkap ?? data.alamat_lahan ?? data.farm_address ?? null,
    kordinat,
    latitude,
    longitude,
    panjang_lahan: length,
    lebar_lahan: width,
    luas_lahan:
      numberOrNull(data.luas_lahan ?? data.land_area) ??
      (length !== null && width !== null ? length * width : null),
    create_at: toTimestamp(data.create_at || data.createdAt),
    update_at: Timestamp.now(),
  };
}

async function hasLandForUser(userId) {
  const snap = await db
    .collection(LANDS)
    .where("id_user", "==", userId)
    .limit(1)
    .get();
  return !snap.empty;
}

async function main() {
  console.log(`Project Firebase: ${serviceAccount.project_id}`);

  const usersSnap = await db.collection("users").get();
  let created = 0;
  let skipped = 0;

  for (const doc of usersSnap.docs) {
    if (await hasLandForUser(doc.id)) {
      skipped += 1;
      continue;
    }

    const land = landFromUser(doc.data(), doc.id);
    await db.collection(LANDS).doc(land.id_lahan).set(land);
    created += 1;
  }

  const trashSnap = await db.collection("riwayat_hapus_pengguna").get();
  let trashUpdated = 0;

  for (const doc of trashSnap.docs) {
    const data = doc.data();
    if (Array.isArray(data.land_data) && data.land_data.length > 0) {
      continue;
    }

    const storedUser = data.user_data || {};
    const land = landFromUser(storedUser, doc.id);
    await doc.ref.set({ land_data: [land] }, { merge: true });
    trashUpdated += 1;
  }

  console.log("");
  console.log("Migrasi data lahan selesai.");
  console.log(`${created} dokumen data_lahan dibuat.`);
  console.log(`${skipped} pengguna sudah punya data lahan (dilewati).`);
  console.log(`${trashUpdated} riwayat hapus pengguna dilengkapi land_data.`);
  process.exit(0);
}

main().catch((error) => {
  console.error("Migrasi gagal:", error);
  process.exit(1);
});
