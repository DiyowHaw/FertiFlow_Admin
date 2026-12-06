import { readFileSync } from "fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const serviceAccount = JSON.parse(
  readFileSync(new URL("./serviceAccountKey.json", import.meta.url))
);

initializeApp({
  credential: cert(serviceAccount),
});

const db = getFirestore();
const now = FieldValue.serverTimestamp();

async function seedFertiFlowDatabase() {
  const adminId = "admin_001";
  const userId = "user_001";
  const sensorId = "sensor_001";
  const scanId = "scan_001";

  // 1. Collection: admin
  await db.collection("admin").doc(adminId).set({
    id: adminId,
    email: "admin@fertiflow.id",
    password: "admin123",
  });

  // 2. Collection: users
  await db.collection("users").doc(userId).set({
    id_user: userId,
    nama: "Budi Santoso",
    email: "budi@fertiflow.id",
    password: "user123",
    bahasa: "id",
    tema: "dark",
    create_at: now,
    update_at: now,
  });

  // 3. Collection: aktivitas_sensor
  await db.collection("aktivitas_sensor").doc(sensorId).set({
    id_sensor: sensorId,
    id_user: userId,
    nama_pengguna: "Budi Santoso",
    sensor_tanah: "62%",
    sensor_suhu: "28.5°C",
    sensor_udara: "75%",
    level_tandon: "80%",
  });

  // 4. Collection: data_scanning
  await db.collection("data_scanning").doc(scanId).set({
    id_scan: scanId,
    id_user: userId,
    id_sensor: sensorId,
    hasil_scan: "Defisiensi Nitrogen",
    file_path: "scans/scan_001.jpg",
    waktu_scan: now,x
  });

  // 5. Collection: data_training
  await db.collection("data_training").doc("train_001").set({
    id_training: "train_001",
    id_user: userId,
    nama: "Dataset Daun Cabai",
    file_path: "training/dataset_01.zip",
    create_at: now,
  });

  // 6. Collection: riwayat_hapus_pengguna
  await db.collection("riwayat_hapus_pengguna").doc("del_user_001").set({
    id_riwayat_pengguna: "del_user_001",
    id_user: userId,
    nama_terhapus: "Akun Lama",
    email_terhapus: "lama@fertiflow.id",
    waktu_dihapus: now,
  });

  // 7. Collection: riwayat_hapus_data_scanning
  await db.collection("riwayat_hapus_data_scanning").doc("del_scan_001").set({
    id_riwayat_data_scaning: "del_scan_001",
    id_scan: scanId,
    id_user: userId,
    hasil_scan_terhapus: "Sampel Buram",
    file_terhapus: "scans/old_scan.jpg",
    waktu_dihapus: now,
  });

  // 8. Collection: kritik_saran
  await db.collection("kritik_saran").doc("feedback_001").set({
    id: "feedback_001",
    nama: "Andi",
    email: "andi@mail.com",
    kritik_saran: "Aplikasi berjalan lancar.",
    pesan_dikirim: now,
  });

  console.log("BERHASIL! Semua 8 collection FERTIFLOW sudah masuk ke Firestore.");
  process.exit(0);
}

seedFertiFlowDatabase().catch((err) => {
  console.error("Gagal membuat database:", err);
  process.exit(1);
});