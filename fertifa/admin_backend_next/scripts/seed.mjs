import { randomBytes, scryptSync } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { buildScansForUser } from "../lib/sample-data.js";
import { buildSensorRecord } from "../lib/sensors.js";
import { buildScanRecord } from "../lib/scans.js";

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
  console.error(
    "Download service account key dari Firebase Console lalu simpan sebagai serviceAccountKey.json."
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

const auth = getAuth(app);
const db = getFirestore(app);

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin2@fertiflow.id";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "password123";
const USER_PASSWORD = process.env.SEED_USER_PASSWORD || "password123";
const BATCH_LIMIT = 450;
const RESET = process.env.SEED_RESET === "true" || process.argv.includes("--reset");
const ONLY =
  process.argv.find((arg) => arg.startsWith("--only="))?.split("=")[1] || null;

const day = (offset, hour = 9) => {
  const date = new Date();
  date.setDate(date.getDate() - offset);
  date.setHours(hour, 0, 0, 0);
  return date;
};

const SAMPLE_USERS = [
  {
    docId: "user_001",
    name: "Ahmad Fauzi",
    email: "ahmad.fauzi@fertiflow.id",
    device: "ESP32-A1F3",
    akses: true,
    createdAt: day(2),
    address: "Jl. Raya Bogor KM 12, Jakarta Timur",
    farmAddress: "Kebun Cabai Blok A, Jakarta Timur",
    latitude: -6.594,
    longitude: 106.789,
    landLength: 20,
    landWidth: 15,
    bahasa: "id",
    tema: "light",
  },
  {
    docId: "user_002",
    name: "Siti Rahmawati",
    email: "siti.rahmawati@fertiflow.id",
    device: "ESP32-B27C",
    akses: true,
    createdAt: day(5),
    address: "Jl. Cibubur Raya No. 8, Jakarta Timur",
    farmAddress: "Lahan Cabai Cibubur",
    latitude: -6.368,
    longitude: 106.895,
    landLength: 18,
    landWidth: 12,
    bahasa: "id",
    tema: "light",
  },
  {
    docId: "user_003",
    name: "Budi Santoso",
    email: "budi.santoso@fertiflow.id",
    device: "ESP32-C904",
    akses: true,
    createdAt: day(9),
    address: "Jl. Raya Tajur, Bogor",
    farmAddress: "Kebun Cabai Tajur",
    latitude: -6.626,
    longitude: 106.814,
    landLength: 25,
    landWidth: 16,
    bahasa: "id",
    tema: "dark",
  },
  {
    docId: "user_004",
    name: "Wayan Putra",
    email: "wayan.putra@fertiflow.id",
    device: "ESP32-D1E8",
    akses: true,
    createdAt: day(14),
    address: "Jl. Raya Tabanan, Bali",
    farmAddress: "Lahan Cabai Tabanan",
    latitude: -8.539,
    longitude: 115.105,
    landLength: 22,
    landWidth: 14,
    bahasa: "id",
    tema: "light",
  },
  {
    docId: "user_005",
    name: "Rina Kusuma",
    email: "rina.kusuma@fertiflow.id",
    device: "ESP32-E55A",
    akses: true,
    createdAt: day(21),
    address: "Jl. Kaliurang KM 10, Sleman",
    farmAddress: "Kebun Cabai Sleman",
    latitude: -7.648,
    longitude: 110.412,
    landLength: 16,
    landWidth: 10,
    bahasa: "id",
    tema: "light",
  },
  {
    docId: "user_006",
    name: "Andi Pratama",
    email: "andi.pratama@fertiflow.id",
    device: "ESP32-F0B2",
    akses: false,
    createdAt: day(27),
    address: "Jl. Ahmad Yani No. 45, Bandung",
    farmAddress: "Lahan Cabai Bandung",
    latitude: -6.917,
    longitude: 107.619,
    landLength: 14,
    landWidth: 9,
    bahasa: "id",
    tema: "light",
  },
  {
    docId: "user_007",
    name: "Dewi Lestari",
    email: "dewi.lestari@fertiflow.id",
    device: "ESP32-G7H9",
    akses: true,
    createdAt: day(40),
    deletedAt: day(4),
    address: "Jl. Raya Solo KM 7, Yogyakarta",
    farmAddress: "Kebun Cabai Yogyakarta",
    latitude: -7.797,
    longitude: 110.368,
    landLength: 12,
    landWidth: 8,
    bahasa: "id",
    tema: "light",
  },
];

const LEGACY_COLLECTIONS = [
  "admin",
  "users",
  "aktivitas_sensor",
  "data_scanning",
  "data_training",
  "data_lahan",
  "riwayat_hapus_pengguna",
  "riwayat_hapus_data_scanning",
  "kritik_saran",
  "saran_admin",
  "registrasi_pengguna",
  "scans",
  "admins",
];

const REGISTRATION_SEED = [
  {
    id: "registrasi_001",
    namaLengkap: "Nabila Putri",
    email: "nabila.putri@contoh.com",
    password: "nabila123",
    status: "pending",
    createdAt: day(1, 8),
  },
  {
    id: "registrasi_002",
    namaLengkap: "Rizky Maulana",
    email: "rizky.maulana@contoh.com",
    password: "rizky123",
    status: "pending",
    createdAt: day(3, 10),
  },
  {
    id: "registrasi_003",
    namaLengkap: "Salsabila Aisyah",
    email: "salsabila.aisyah@contoh.com",
    password: "salsa123",
    status: "aktif",
    createdAt: day(8, 14),
  },
];

const hashRegistrationPassword = (password) => {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(String(password), salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
};

const FEEDBACK_SEED = [
  {
    dayOffset: 6,
    user: "Siti Rahmawati",
    email: "siti.r@contoh.com",
    subject: "Notifikasi saat air tandon hampir habis",
    fullText:
      "Mohon ditambahkan notifikasi ke HP kalau air di tandon tinggal sedikit (misalnya di bawah 20%), supaya saya bisa segera mengisi ulang sebelum jadwal penyiraman otomatis berjalan.",
    status: "unread",
    reply: "",
  },
  {
    dayOffset: 7,
    user: "Budi Santoso",
    email: "budi.s@contoh.com",
    subject: "Grafik kelembapan sulit dibaca di HP",
    fullText:
      "Di layar HP saya angka di grafik kelembapan terlalu kecil dan garisnya agak berdempetan saat dilihat dalam mode potret. Mungkin bisa diperbesar ukuran font sumbunya.",
    status: "unread",
    reply: "",
  },
  {
    dayOffset: 8,
    user: "Andi Pratama",
    email: "andi.p@contoh.com",
    subject: "Ekspor laporan bulanan ke PDF",
    fullText:
      "Akan sangat membantu kalau ada tombol untuk mengunduh laporan rekap sensor dan penyiraman bulanan dalam format PDF untuk arsip kelompok tani.",
    status: "unread",
    reply: "",
  },
  {
    dayOffset: 9,
    user: "Ahmad Fauzi",
    email: "ahmad.f@contoh.com",
    subject: "Jadwal siram berbeda tiap hari",
    fullText:
      "Saya ingin jadwal penyiraman bisa diatur berbeda untuk hari tertentu, karena kebutuhan air saat pemupukan mingguan berbeda dengan hari biasa.",
    status: "read",
    reply: "",
  },
  {
    dayOffset: 10,
    user: "Rina Kusuma",
    email: "rina.k@contoh.com",
    subject: "Hasil scan daun kadang kurang tepat",
    fullText:
      "Beberapa kali daun yang terkena kutu kebul terbaca sebagai keriting daun saat pencahayaan sore hari. Mohon ditingkatkan akurasinya pada kondisi cahaya redup.",
    status: "replied",
    reply:
      "Terima kasih masukannya Bu Rina. Tim kami sedang melatih ulang model dengan dataset pencahayaan sore agar deteksi kutu kebul lebih akurat.",
  },
  {
    dayOffset: 12,
    user: "Wayan Putra",
    email: "wayan.p@contoh.com",
    subject: "Perangkat sering putus saat hujan deras",
    fullText:
      "Ketika hujan deras, data sensor berhenti masuk kira-kira satu jam lalu tersambung lagi otomatis. Apakah data selama offline tetap tersimpan di memori alat?",
    status: "read",
    reply: "",
  },
  {
    dayOffset: 15,
    user: "Siti Rahmawati",
    email: "siti.r@contoh.com",
    subject: "Aplikasi sangat membantu",
    fullText:
      "Sejak memakai FertiFlow, penyiraman jadi lebih teratur dan saya bisa memantau kelembapan tanah kebun cabai dari rumah tanpa harus bolak-balik mengecek.",
    status: "replied",
    reply:
      "Senang mendengarnya Bu Siti! Semoga hasil panen cabainya semakin melimpah.",
  },
  {
    dayOffset: 17,
    user: "Ahmad Fauzi",
    email: "ahmad.f@contoh.com",
    subject: "Mode hemat daya untuk baterai cadangan",
    fullText:
      "Kalau listrik padam dan perangkat memakai baterai cadangan, sebaiknya interval kirim data otomatis berubah jadi per 15 menit supaya baterai lebih awet.",
    status: "read",
    reply: "",
  },
];

async function commitOperations(operations) {
  for (let index = 0; index < operations.length; index += BATCH_LIMIT) {
    const batch = db.batch();
    const chunk = operations.slice(index, index + BATCH_LIMIT);
    for (const operation of chunk) operation(batch);
    await batch.commit();
  }
}

async function clearCollection(name) {
  const snapshot = await db.collection(name).get();
  if (snapshot.empty) return 0;

  await commitOperations(
    snapshot.docs.map((doc) => (batch) => batch.delete(doc.ref))
  );
  return snapshot.size;
}

async function hasExistingData() {
  for (const name of [
    "users",
    "data_scanning",
    "kritik_saran",
    "admin",
    "registrasi_pengguna",
  ]) {
    const snapshot = await db.collection(name).limit(1).get();
    if (!snapshot.empty) return true;
  }
  return false;
}

async function cleanupOldData() {
  for (const collection of LEGACY_COLLECTIONS) {
    await clearCollection(collection);
  }
  await db.doc("settings/accuracy").delete().catch(() => {});
}

async function ensureAuthUser({
  email,
  password,
  displayName,
  disabled,
  isAdmin,
}) {
  let user = null;

  try {
    user = await auth.getUserByEmail(email);
  } catch (error) {
    if (error.code !== "auth/user-not-found") throw error;
  }

  if (!user) {
    user = await auth.createUser({
      email,
      password,
      displayName,
      disabled,
    });
  } else {
    await auth.updateUser(user.uid, {
      password,
      displayName,
      disabled,
    });
  }

  await auth.setCustomUserClaims(user.uid, isAdmin ? { admin: true } : {});

  return user;
}

function legacyUserRecord(sample, authUser) {
  const now = Timestamp.now();
  return {
    id_user: sample.docId,
    nama: sample.name,
    email: sample.email,
    // Disimpan sebagai teks biasa (tanpa enkripsi) sesuai permintaan.
    password: USER_PASSWORD,
    device: sample.device,
    id_sensor: `sensor_${sample.docId}`,
    akses: sample.akses,
    bahasa: sample.bahasa || "id",
    tema: sample.tema || "light",
    alamat: sample.address,
    auth_uid: authUser.uid,
    create_at: Timestamp.fromDate(sample.createdAt),
    update_at: now,
  };
}

// Data lahan disimpan di collection terpisah `data_lahan` dan
// direferensikan ke pengguna lewat `id_user`.
function landRecord(sample) {
  const now = Timestamp.now();
  return {
    id_lahan: `lahan_${sample.docId}`,
    id_user: sample.docId,
    alamat_lengkap: sample.farmAddress,
    kordinat: `${sample.latitude}, ${sample.longitude}`,
    latitude: sample.latitude,
    longitude: sample.longitude,
    panjang_lahan: sample.landLength,
    lebar_lahan: sample.landWidth,
    luas_lahan: sample.landLength * sample.landWidth,
    create_at: Timestamp.fromDate(sample.createdAt),
    update_at: now,
  };
}

function sensorEntry(sample, index) {
  const record = buildSensorRecord(
    {
      id: sample.docId,
      name: sample.name,
      email: sample.email,
      device: sample.device,
      akses: sample.akses,
    },
    index
  );

  return { id: `sensor_${sample.docId}`, ...record };
}

function scanEntries(sample, index, days = 30) {
  const normalized = {
    id: sample.docId,
    name: sample.name,
    email: sample.email,
    device: sample.device,
    akses: sample.akses,
  };

  return buildScansForUser(normalized, index, days).map((scan, scanIndex) => {
    const id = `scan_${sample.docId}_${String(scanIndex + 1).padStart(2, "0")}`;
    return { id, ...buildScanRecord(normalized, scan, id) };
  });
}

async function seedAdmin() {
  const admin = await ensureAuthUser({
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    displayName: "Admin FertiFlow",
    disabled: false,
    isAdmin: true,
  });

  await db.collection("admin").doc("admin_001").set({
    id: "admin_001",
    email: ADMIN_EMAIL,
    nama: "Admin FertiFlow",
    role: "admin",
    // Disimpan sebagai teks biasa (tanpa enkripsi) sesuai permintaan.
    password: ADMIN_PASSWORD,
    auth_uid: admin.uid,
    create_at: Timestamp.fromDate(day(60, 8)),
    update_at: Timestamp.now(),
  });

  return admin;
}

async function seedUsers() {
  const active = [];
  let deleted = null;

  for (let index = 0; index < SAMPLE_USERS.length; index += 1) {
    const sample = SAMPLE_USERS[index];
    const isDeleted = Boolean(sample.deletedAt);
    const authUser = await ensureAuthUser({
      email: sample.email,
      password: USER_PASSWORD,
      displayName: sample.name,
      disabled: isDeleted || !sample.akses,
      isAdmin: false,
    });

    const user = { ...sample, authUid: authUser.uid };

    if (isDeleted) {
      deleted = { ...user, index };
      continue;
    }

    await db
      .collection("users")
      .doc(sample.docId)
      .set(legacyUserRecord(sample, authUser));
    active.push(user);
  }

  return { active, deleted };
}

async function seedLands(users) {
  const operations = users.map((user) => {
    const data = landRecord(user);
    return (batch) =>
      batch.set(db.collection("data_lahan").doc(data.id_lahan), data);
  });

  await commitOperations(operations);
  return users.length;
}

async function seedSensors(users, deleted) {
  const operations = [];

  users.forEach((user, index) => {
    const entry = sensorEntry(user, index);
    const { id, ...data } = entry;
    operations.push((batch) =>
      batch.set(db.collection("aktivitas_sensor").doc(id), data)
    );
  });

  await commitOperations(operations);

  if (deleted) {
    return { sensor: sensorEntry(deleted, deleted.index) };
  }

  return { sensor: null };
}

async function seedScans(users, deleted) {
  const operations = [];
  let scanCount = 0;

  users.forEach((user, index) => {
    const entries = scanEntries(user, index);
    scanCount += entries.length;

    entries.forEach((entry) => {
      const { id, ...data } = entry;
      operations.push((batch) =>
        batch.set(db.collection("data_scanning").doc(id), data)
      );
    });
  });

  await commitOperations(operations);

  if (deleted) {
    return {
      scanCount,
      deletedScans: scanEntries(deleted, deleted.index),
    };
  }

  return { scanCount, deletedScans: [] };
}

async function seedDeletedUser(deleted, sensor, scans) {
  if (!deleted) return null;

  const deletedAt = Timestamp.fromDate(deleted.deletedAt);
  const userData = legacyUserRecord(deleted, {
    uid: deleted.authUid,
  });

  await db
    .collection("riwayat_hapus_pengguna")
    .doc(deleted.docId)
    .set({
      id_riwayat_pengguna: deleted.docId,
      id_user: deleted.docId,
      nama_terhapus: deleted.name,
      email_terhapus: deleted.email,
      device: deleted.device,
      akses: deleted.akses,
      create_at: Timestamp.fromDate(deleted.createdAt),
      waktu_dihapus: deletedAt,
      sensor_data: sensor ? [sensor] : [],
      scan_data: scans,
      land_data: [landRecord(deleted)],
      user_data: userData,
    });

  return deleted.docId;
}

async function seedDeletedScan(users) {
  const user = users[0];
  if (!user) return null;

  const scanId = "scan_deleted_001";
  const normalized = {
    id: user.docId,
    name: user.name,
    email: user.email,
    device: user.device,
    akses: user.akses,
  };
  const baseScan = buildScansForUser(normalized, 0, 1)[0];
  const scanData = buildScanRecord(normalized, baseScan, scanId);
  const historyRef = db
    .collection("riwayat_hapus_data_scanning")
    .doc("del_scan_001");

  await historyRef.set({
    id_riwayat_data_scanning: historyRef.id,
    id_riwayat_data_scaning: historyRef.id,
    id_scan: scanId,
    id_user: user.docId,
    nama_pengguna: user.name,
    hasil_scan_terhapus: "Sampel Buram",
    file_terhapus: "scans/old_scan.jpg",
    waktu_dihapus: Timestamp.fromDate(day(6, 14)),
    data_scan: { ...scanData, hasil_scan: "Sampel Buram" },
  });

  return historyRef.id;
}

async function seedTraining() {
  const operations = [
    (batch) =>
      batch.set(db.collection("data_training").doc("train_001"), {
        id_training: "train_001",
        id_user: "user_001",
        nama: "Dataset Daun Cabai",
        file_path: "training/dataset_01.zip",
        jumlah_gambar: 2400,
        kelas: ["Sehat", "Bercak Daun", "Kutu Kebul", "Keriting Daun", "Virus Kuning"],
        create_at: Timestamp.fromDate(day(45, 10)),
      }),
    (batch) =>
      batch.set(db.collection("data_training").doc("train_002"), {
        id_training: "train_002",
        id_user: "user_002",
        nama: "Dataset Cahaya Sore",
        file_path: "training/dataset_02.zip",
        jumlah_gambar: 1800,
        kelas: ["Sehat", "Bercak Daun", "Kutu Kebul"],
        create_at: Timestamp.fromDate(day(30, 15)),
      }),
    (batch) =>
      batch.set(db.collection("data_training").doc("pengaturan_model"), {
        id_training: "pengaturan_model",
        nama: "Model FertiFlow YOLOv8",
        versi: "v1.0",
        akurasi: 92.5,
        update_at: Timestamp.now(),
      }),
  ];

  await commitOperations(operations);
}

async function seedRegistrations() {
  const operations = REGISTRATION_SEED.map((registration) => (batch) =>
    batch.set(db.collection("registrasi_pengguna").doc(registration.id), {
      id_registrasi: registration.id,
      nama_lengkap: registration.namaLengkap,
      email: registration.email,
      password: hashRegistrationPassword(registration.password),
      password_algo: "scrypt",
      status: registration.status,
      create_at: Timestamp.fromDate(registration.createdAt),
      update_at: Timestamp.now(),
    })
  );

  await commitOperations(operations);
  return REGISTRATION_SEED.length;
}

async function seedFeedback(users) {
  const userIdByName = new Map(users.map((user) => [user.name, user.docId]));
  const operations = FEEDBACK_SEED.map((feedback, index) => {
    const id = `feedback_${String(index + 1).padStart(3, "0")}`;
    const sentAt = day(feedback.dayOffset, 10 + (index % 6));
    const data = {
      id,
      id_user: userIdByName.get(feedback.user) || null,
      nama: feedback.user,
      email: feedback.email,
      subjek: feedback.subject,
      kritik_saran: feedback.fullText,
      status: feedback.status,
      tanggapan: feedback.reply,
      pesan_dikirim: Timestamp.fromDate(sentAt),
      create_at: Timestamp.fromDate(sentAt),
      update_at: Timestamp.now(),
    };

    if (feedback.status === "read" || feedback.status === "replied") {
      data.dibaca_pada = Timestamp.fromDate(sentAt);
    }
    if (feedback.status === "replied") {
      data.ditanggapi_pada = Timestamp.fromDate(sentAt);
    }

    return (batch) =>
      batch.set(db.collection("kritik_saran").doc(id), data);
  });

  await commitOperations(operations);
}

async function main() {
  console.log(`Project Firebase: ${serviceAccount.project_id}`);

  if (ONLY === "registrations") {
    console.log("Membuat registrasi_pengguna (tanpa menghapus data lain)...");
    const count = await seedRegistrations();
    console.log(`${count} registrasi akun contoh dibuat.`);
    process.exit(0);
  }

  if (!RESET && (await hasExistingData())) {
    console.error("Seed dibatalkan: sudah ada data di Firestore.");
    console.error(
      "Kalau memang mau reset dan isi ulang data dummy, jalankan: npm run seed -- --reset"
    );
    process.exit(1);
  }

  console.log("Membersihkan collection lama + schema baru...");
  await cleanupOldData();

  console.log("Membuat akun admin + dokumen admin...");
  await seedAdmin();

  console.log("Membuat pengguna contoh + akun Auth...");
  const { active, deleted } = await seedUsers();

  console.log("Membuat data_lahan...");
  await seedLands(active);

  console.log("Membuat data aktivitas_sensor...");
  const { sensor } = await seedSensors(active, deleted);

  console.log("Membuat data_scanning 30 hari...");
  const { scanCount, deletedScans } = await seedScans(active, deleted);

  console.log("Membuat riwayat pengguna terhapus...");
  await seedDeletedUser(deleted, sensor, deletedScans);

  console.log("Membuat riwayat data scanning terhapus...");
  await seedDeletedScan(active);

  console.log("Membuat data_training + akurasi...");
  await seedTraining();

  console.log("Membuat kritik_saran...");
  await seedFeedback(active);

  console.log("Membuat registrasi_pengguna...");
  const registrationCount = await seedRegistrations();

  console.log("");
  console.log("Seed selesai.");
  console.log(`Login admin: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
  console.log(`${active.length} pengguna aktif + 1 pengguna di riwayat dihapus`);
  console.log(`${scanCount} data scanning aktif dibuat`);
  console.log(`${registrationCount} registrasi akun contoh dibuat`);
  console.log("10 collection FertiFlow siap dipakai.");
  process.exit(0);
}

main().catch((error) => {
  console.error("Seed gagal:", error);
  process.exit(1);
});
