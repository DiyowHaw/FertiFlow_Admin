import { Timestamp } from "firebase-admin/firestore";
import { getDb } from "./firebase-admin.js";
import { toDate } from "./firestore-utils.js";
import { jakartaDateKey } from "./sample-data.js";

const SCANS = "data_scanning";
const SCAN_HISTORY = "riwayat_hapus_data_scanning";
const BATCH_LIMIT = 450;

async function commitInChunks(operations) {
  const db = getDb();
  for (let index = 0; index < operations.length; index += BATCH_LIMIT) {
    const batch = db.batch();
    const chunk = operations.slice(index, index + BATCH_LIMIT);
    for (const operation of chunk) operation(batch);
    await batch.commit();
  }
}

function scanDateKey(scan) {
  const raw = scan?.tanggal_scan ?? scan?.date;

  // Data lama bisa menyimpan tanggal sebagai Timestamp, Date, atau string
  // ISO penuh. Normalisasi semuanya menjadi kunci YYYY-MM-DD.
  if (typeof raw === "string") {
    const match = raw.match(/^\d{4}-\d{2}-\d{2}/);
    if (match) return match[0];
  }

  const date =
    toDate(raw) ||
    toDate(scan?.waktu_scan || scan?.created_at || scan?.createdAt);
  return date ? jakartaDateKey(date) : "";
}

function formatScan(id, data) {
  const condition = data.hasil_scan || data.condition || "Tidak diketahui";
  const rawHealthy = data.is_sehat ?? data.isHealthy;
  const isHealthy =
    typeof rawHealthy === "string"
      ? rawHealthy.toLowerCase() === "true"
      : rawHealthy === undefined || rawHealthy === null
        ? condition === "Sehat"
        : Boolean(rawHealthy);

  return {
    id,
    date: scanDateKey(data),
    user:
      data.nama_pengguna ||
      data.user ||
      data.id_user ||
      data.userId ||
      "",
    user_id: data.id_user || data.userId || "",
    soil: Number(data.kelembapan_tanah ?? data.soil) || 0,
    temp: Number(data.suhu ?? data.temp) || 0,
    hum: Number(data.kelembapan_udara ?? data.hum) || 0,
    condition,
    isHealthy,
  };
}

const scanSortValue = (scan) => {
  const date = scanDateKey(scan);
  const created = toDate(
    scan.waktu_scan || scan.created_at || scan.createdAt
  );
  return { date, created: created ? created.getTime() : 0 };
};

export function buildScanRecord(user, scan, id) {
  const when = Timestamp.fromDate(
    scan.createdAt || new Date(`${scan.date}T08:00:00+07:00`)
  );

  return {
    id_scan: id,
    id_user: user.id,
    id_sensor: user.device || `sensor_${user.id}`,
    nama_pengguna: user.name,
    hasil_scan: scan.condition,
    file_path: `scans/${id}.jpg`,
    waktu_scan: when,
    tanggal_scan: scan.date,
    date: scan.date,
    kelembapan_tanah: scan.soil,
    suhu: scan.temp,
    kelembapan_udara: scan.hum,
    is_sehat: Boolean(scan.isHealthy),
    created_at: when,
  };
}

export async function getScans() {
  const db = getDb();
  const snapshot = await db.collection(SCANS).get();
  const documents = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
  const rows = documents
    .sort((a, b) => {
      const left = scanSortValue(a);
      const right = scanSortValue(b);
      if (left.date !== right.date) return left.date < right.date ? 1 : -1;
      return right.created - left.created;
    })
    .map((scan) => formatScan(scan.id, scan));
  const userIds = new Set(
    rows.map((scan) => scan.user_id || scan.user).filter(Boolean)
  );

  return {
    user_count: userIds.size,
    scans: rows,
  };
}

export async function getScansForUser(userId) {
  const snapshot = await getDb()
    .collection(SCANS)
    .where("id_user", "==", userId)
    .get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

export async function deleteScanEntries(entries) {
  await commitInChunks(
    entries.map((entry) => (batch) =>
      batch.delete(getDb().collection(SCANS).doc(entry.id))
    )
  );
  return entries.length;
}

export async function deleteScan(id) {
  const ref = getDb().collection(SCANS).doc(String(id));
  const doc = await ref.get();
  if (!doc.exists) return false;

  const data = doc.data();
  const historyRef = getDb().collection(SCAN_HISTORY).doc();
  await historyRef.set({
    id_riwayat_data_scanning: historyRef.id,
    id_riwayat_data_scaning: historyRef.id,
    id_scan: doc.id,
    id_user: data.id_user || "",
    nama_pengguna: data.nama_pengguna || "",
    hasil_scan_terhapus: data.hasil_scan || data.condition || "",
    file_terhapus: data.file_path || "",
    waktu_dihapus: Timestamp.now(),
    data_scan: data,
  });
  await ref.delete();
  return true;
}

export async function deleteScansForUser(userId, userName) {
  const snapshot = await getDb().collection(SCANS).get();
  const docs = snapshot.docs.filter((doc) => {
    const data = doc.data();
    return (
      (userId && data.id_user === userId) ||
      (!data.id_user && userName && data.nama_pengguna === userName)
    );
  });

  await commitInChunks(docs.map((doc) => (batch) => batch.delete(doc.ref)));
  return docs.length;
}

export async function restoreScans(userId, scanEntries = []) {
  if (!scanEntries.length) return 0;

  const operations = scanEntries
    .filter((entry) => entry?.id)
    .map((entry) => {
      const { id, ...data } = entry;
      return (batch) =>
        batch.set(getDb().collection(SCANS).doc(id), {
          ...data,
          id_scan: data.id_scan || id,
          id_user: data.id_user || userId,
        });
    });

  await commitInChunks(operations);
  return operations.length;
}
