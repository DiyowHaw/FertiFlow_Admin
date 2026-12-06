import { Timestamp } from "firebase-admin/firestore";
import { getDb } from "./firebase-admin.js";
import { toDate } from "./firestore-utils.js";
import { buildScansForUser, jakartaDateKey } from "./sample-data.js";

const SCANS = "data_scanning";
const SCAN_HISTORY = "riwayat_hapus_data_scanning";
const BATCH_LIMIT = 450;
const DAY_MS = 86400000;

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

function formatScan(id, data, nameById) {
  const condition = data.hasil_scan || data.condition || "Sehat";
  const isHealthy =
    data.is_sehat !== undefined
      ? Boolean(data.is_sehat)
      : data.isHealthy !== undefined
        ? Boolean(data.isHealthy)
        : condition === "Sehat";

  return {
    id,
    date: scanDateKey(data),
    user:
      nameById.get(data.id_user) ||
      data.nama_pengguna ||
      data.user ||
      "",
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

function shiftDateKey(key, deltaDays) {
  const date = new Date(`${key}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return key;
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return date.toISOString().slice(0, 10);
}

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

/**
 * Data scanning contoh dibuat sekali saat seed. Supaya tampilan "7 hari
 * terakhir" tetap terisi ketika project dipakai di hari berikutnya, tanggal
 * scan digeser sehingga scan terbaru selalu jatuh pada hari ini.
 */
async function refreshScanDates(existing) {
  const dates = existing
    .map((scan) => scanDateKey(scan))
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date || ""))
    .sort();

  if (dates.length === 0) return existing;

  const latest = dates[dates.length - 1];
  const today = jakartaDateKey(new Date());
  if (latest === today) return existing;

  const deltaDays = Math.round(
    (new Date(`${today}T00:00:00Z`) - new Date(`${latest}T00:00:00Z`)) /
      DAY_MS
  );
  if (!deltaDays) return existing;

  const operations = [];
  const updated = existing.map((scan) => {
    const currentDate = scanDateKey(scan);
    if (!currentDate) return scan;

    const next = { ...scan };
    const nextDate = shiftDateKey(currentDate, deltaDays);
    const currentWhen = toDate(
      scan.waktu_scan || scan.created_at || scan.createdAt
    );
    const nextWhen = currentWhen
      ? new Date(currentWhen.getTime() + deltaDays * DAY_MS)
      : new Date(`${nextDate}T08:00:00+07:00`);
    const nextTimestamp = Timestamp.fromDate(nextWhen);

    next.tanggal_scan = nextDate;
    next.date = nextDate;
    next.waktu_scan = nextTimestamp;
    next.created_at = nextTimestamp;

    operations.push((batch) =>
      batch.update(getDb().collection(SCANS).doc(scan.id), {
        tanggal_scan: nextDate,
        date: nextDate,
        waktu_scan: nextTimestamp,
        created_at: nextTimestamp,
      })
    );

    return next;
  });

  await commitInChunks(operations);
  return updated;
}

export async function ensureScansForUsers(activeUsers) {
  if (activeUsers.length === 0) {
    return { user_count: 0, scans: [] };
  }

  const db = getDb();
  const snapshot = await db.collection(SCANS).get();
  let existing = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  existing = await refreshScanDates(existing);

  const existingUserIds = new Set(
    existing.map((scan) => scan.id_user || scan.userId).filter(Boolean)
  );
  const existingNames = new Set(
    existing.map((scan) => scan.nama_pengguna || scan.user).filter(Boolean)
  );

  const missingUsers = activeUsers.filter(
    (user) =>
      !existingUserIds.has(user.id) &&
      !existingNames.has(user.name)
  );

  if (missingUsers.length > 0) {
    const operations = [];
    const added = [];

    missingUsers.forEach((user) => {
      const userIndex = activeUsers.findIndex((item) => item.id === user.id);
      const generated = buildScansForUser(user, Math.max(0, userIndex));

      generated.forEach((scan) => {
        const ref = db.collection(SCANS).doc();
        const data = buildScanRecord(user, scan, ref.id);
        operations.push((batch) => batch.set(ref, data));
        added.push({ id: ref.id, ...data });
      });
    });

    await commitInChunks(operations);
    existing.push(...added);
  }

  const activeIds = new Set(activeUsers.map((user) => user.id));
  const activeNames = new Set(activeUsers.map((user) => user.name));
  const nameById = new Map(activeUsers.map((user) => [user.id, user.name]));

  const rows = existing
    .filter((scan) => {
      if (scan.id_user) return activeIds.has(scan.id_user);
      if (scan.userId) return activeIds.has(scan.userId);
      return activeNames.has(scan.nama_pengguna || scan.user);
    })
    .sort((a, b) => {
      const left = scanSortValue(a);
      const right = scanSortValue(b);
      if (left.date !== right.date) return left.date < right.date ? 1 : -1;
      return right.created - left.created;
    })
    .map((scan) => formatScan(scan.id, scan, nameById));

  return {
    user_count: activeUsers.length,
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
