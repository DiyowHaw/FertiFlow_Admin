import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

/**
 * Backfill field `password` (teks biasa) ke dokumen `admin` dan `users`
 * yang belum memilikinya.
 *
 * Pemakaian:
 *   npm run backfill:passwords
 *   npm run backfill:passwords -- --admin-password=rahasia --user-password=rahasia
 *   npm run backfill:passwords -- --force
 *
 * Peringatan: password disimpan TANPA enkripsi. Script ini hanya bisa
 * menebak nilai default yang dipakai aplikasi; kalau sebuah akun pernah
 * mengganti password lewat Firebase Auth, nilai di field ini bisa berbeda
 * dari password aslinya.
 */

const serviceAccount = JSON.parse(readFileSync("serviceAccountKey.json", "utf8"));
initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const prefix = `--${name}=`;
  const found = args.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
};

const adminPassword = getArg(
  "admin-password",
  process.env.ADMIN_PASSWORD || "password123"
);
const userPassword = getArg(
  "user-password",
  process.env.SEED_USER_PASSWORD || "password123"
);
const force = args.includes("--force");
const dryRun = args.includes("--dry-run");

async function backfill(collectionName, password) {
  const snapshot = await db.collection(collectionName).get();
  let updated = 0;
  let skipped = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();
    if (data.password && !force) {
      skipped += 1;
      continue;
    }

    updated += 1;
    if (!dryRun) {
      await doc.ref.set({ password }, { merge: true });
    }
  }

  console.log(
    `${collectionName}: total=${snapshot.size} updated=${updated} skipped=${skipped}` +
      (dryRun ? " (dry-run, tidak ditulis)" : "")
  );
}

async function main() {
  console.log(
    `Backfill password${dryRun ? " (dry-run)" : ""} | admin="${adminPassword}" user="${userPassword}" force=${force}`
  );
  await backfill("admin", adminPassword);
  await backfill("users", userPassword);
  console.log("Selesai.");
  process.exit(0);
}

main().catch((error) => {
  console.error("Gagal backfill password:", error);
  process.exit(1);
});
