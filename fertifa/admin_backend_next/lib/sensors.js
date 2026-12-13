import { Timestamp } from "firebase-admin/firestore";
import { getDb } from "./firebase-admin.js";
import {
  formatJoined,
  initials,
  numberOrNull,
} from "./firestore-utils.js";
import { SENSOR_PROFILES, buildHistory } from "./sample-data.js";

export const SENSORS = "aktivitas_sensor";
const BATCH_LIMIT = 450;

const parsePercent = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const match = String(value).match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
};

const parseTemperature = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const match = String(value).match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
};

const sensorDocId = (userId) => `sensor_${userId}`;

const resolveUserName = (user, fallback = "") =>
  user?.name || user?.nama || fallback;

const stripUndefined = (obj) =>
  Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined)
  );

const profileForUser = (user = {}, index = 0) => {
  const userName = resolveUserName(user);
  const known = userName ? SENSOR_PROFILES?.[userName] : null;
  if (known) return known;

  const isActive = user?.akses !== false;
  return {
    device: user?.device || null,
    status: isActive ? "Terhubung" : "Nonaktif",
    moisture: 40 + ((index * 7) % 35),
    temp: 27 + (index % 5),
    humidity: 60 + ((index * 3) % 15),
    tandon: 50 + ((index * 11) % 40),
    water7d: 35 + ((index * 4) % 20),
    alertCount: isActive ? 0 : 1,
    updated: "baru saja",
  };
};

export function buildSensorRecord(user, index = 0) {
  if (!user?.id) {
    throw new Error("User ID tidak valid saat membuat data sensor.");
  }

  const profile = profileForUser(user, index);
  const active = user.akses !== false;
  const moisture = active ? Number(profile.moisture) || 0 : 0;
  const temp = active ? Number(profile.temp) || 0 : 0;
  const humidity = active ? Number(profile.humidity) || 0 : 0;
  const tandon = active ? Number(profile.tandon) || 0 : 0;
  const water7d = active ? Number(profile.water7d) || 0 : 0;
  const status = active ? profile.status || "Terhubung" : "Nonaktif";
  const history = buildHistory({
    moisture,
    temp,
    humidity,
    tandon,
    water7d,
    status,
    alertCount: active ? Number(profile.alertCount) || 0 : 0,
  });
  const now = Timestamp.now();

  return {
    id_sensor: sensorDocId(user.id),
    id_user: user.id,
    nama_pengguna: resolveUserName(user, ""),
    device: user.device || profile.device || null,
    sensor_tanah: `${moisture}%`,
    sensor_suhu: `${temp.toFixed(1)}°C`,
    sensor_udara: `${humidity}%`,
    level_tandon: `${tandon}%`,
    nilai_tanah: moisture,
    nilai_suhu: temp,
    nilai_udara: humidity,
    nilai_tandon: tandon,
    status,
    alert_count: active ? Number(profile.alertCount) || 0 : 0,
    water_7d: water7d,
    updated_label: active ? profile.updated || "baru saja" : "nonaktif",
    history_24h: Array.isArray(history?.history_24h) ? history.history_24h : [],
    history_7d: Array.isArray(history?.history_7d) ? history.history_7d : [],
    create_at: now,
    update_at: now,
  };
}

export function formatSensorEntry(entry, user, index = 0) {
  const data = entry || (user?.id ? buildSensorRecord(user, index) : {});
  const active =
    user?.akses !== false &&
    String(data.status || "Terhubung").toLowerCase() !== "nonaktif";

  const moisture = active
    ? numberOrNull(data.nilai_tanah) ??
      parsePercent(data.sensor_tanah) ??
      0
    : 0;
  const temp = active
    ? numberOrNull(data.nilai_suhu) ??
      parseTemperature(data.sensor_suhu) ??
      0
    : 0;
  const humidity = active
    ? numberOrNull(data.nilai_udara) ??
      parsePercent(data.sensor_udara) ??
      0
    : 0;
  const tandon = active
    ? numberOrNull(data.nilai_tandon) ??
      parsePercent(data.level_tandon) ??
      0
    : 0;

  const fallbackHistory = buildHistory({
    moisture,
    temp,
    humidity,
    tandon,
    status: active ? data.status || "Terhubung" : "Nonaktif",
    alertCount: active ? Number(data.alert_count) || 0 : 0,
  });

  const displayName = resolveUserName(user, data.nama_pengguna || "");

  return {
    id: index + 1,
    initials: initials(displayName),
    name: displayName,
    device: data.device || user?.device || data.id_sensor || "",
    status: active ? data.status || "Terhubung" : "Nonaktif",
    moisture,
    temp,
    humidity,
    tandon,
    water7d: active ? numberOrNull(data.water_7d) ?? 0 : 0,
    alertCount: active ? numberOrNull(data.alert_count) ?? 0 : 0,
    updated: active ? data.updated_label || "baru saja" : "nonaktif",
    history_24h: data.history_24h?.length
      ? data.history_24h
      : fallbackHistory?.history_24h || [],
    history_7d: data.history_7d?.length
      ? data.history_7d
      : fallbackHistory?.history_7d || [],
  };
}

export async function getSensorEntries() {
  const snapshot = await getDb().collection(SENSORS).get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

export async function getSensorEntriesForUser(userId) {
  if (!userId) return [];
  const snapshot = await getDb()
    .collection(SENSORS)
    .where("id_user", "==", userId)
    .get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

async function commitOperations(operations) {
  if (!operations.length) return;
  const db = getDb();
  for (let index = 0; index < operations.length; index += BATCH_LIMIT) {
    const batch = db.batch();
    const chunk = operations.slice(index, index + BATCH_LIMIT);
    for (const operation of chunk) operation(batch);
    await batch.commit();
  }
}

export async function ensureSensorsForUsers(activeUsers = []) {
  const entries = await getSensorEntries();
  const existingUserIds = new Set(
    entries.map((entry) => entry.id_user).filter(Boolean)
  );
  const existingDocIds = new Set(entries.map((entry) => entry.id));

  const missing = activeUsers.filter(
    (user) =>
      user?.id &&
      user?.device &&
      !existingUserIds.has(user.id) &&
      !existingDocIds.has(sensorDocId(user.id))
  );

  if (missing.length > 0) {
    const operations = [];
    const added = [];

    missing.forEach((user, index) => {
      const record = buildSensorRecord(user, index);
      const ref = getDb().collection(SENSORS).doc(sensorDocId(user.id));
      operations.push((batch) => batch.set(ref, record));
      added.push({ id: ref.id, ...record });
    });

    await commitOperations(operations);
    entries.push(...added);
  }

  return entries;
}

export function formatSensors(activeUsers = [], entries = []) {
  const byUser = new Map(
    entries
      .filter((entry) => entry?.id_user)
      .map((entry) => [entry.id_user, entry])
  );

  const sensors = activeUsers
    .filter((user) => user?.device || byUser.get(user?.id)?.device)
    .map((user, index) =>
      formatSensorEntry(byUser.get(user.id), user, index)
    );

  const total = sensors.length;
  const activeSensors = sensors.filter((item) => item.status !== "Nonaktif");
  const avgMoisture =
    activeSensors.length > 0
      ? Math.round(
          activeSensors.reduce((sum, item) => sum + item.moisture, 0) /
            activeSensors.length
        )
      : 0;

  return {
    summary: {
      connected_devices: activeSensors.length,
      total_devices: total,
      dry_soil: activeSensors.filter(
        (item) => item.moisture > 0 && item.moisture < 20
      ).length,
      alerts_24h: sensors.reduce((sum, item) => sum + item.alertCount, 0),
      avg_moisture: avgMoisture,
    },
    sensors,
  };
}

export async function createSensorForUser(user, index = 0) {
  if (!user?.id || !user?.device) return null;
  const record = buildSensorRecord(user, index);
  const ref = getDb().collection(SENSORS).doc(sensorDocId(user.id));
  await ref.set(record);
  return { id: ref.id, ...record };
}

export async function deleteSensorsForUser(userId) {
  if (!userId) return 0;
  const entries = await getSensorEntriesForUser(userId);
  await commitOperations(
    entries.map((entry) => (batch) =>
      batch.delete(getDb().collection(SENSORS).doc(entry.id))
    )
  );
  return entries.length;
}

export async function restoreSensors(userId, sensorEntries = []) {
  if (!sensorEntries?.length) return 0;

  const operations = sensorEntries
    .filter((entry) => entry?.id)
    .map((entry) => {
      const { id, ...data } = entry;
      const cleanData = stripUndefined({
        ...data,
        id_user: data.id_user || userId || null,
        id_sensor: data.id_sensor || id,
      });
      return (batch) =>
        batch.set(getDb().collection(SENSORS).doc(id), cleanData);
    });

  await commitOperations(operations);
  return operations.length;
}

export function buildDashboard(activeUsers = [], sensorEntries = []) {
  const byUser = new Map(
    sensorEntries
      .filter((entry) => entry?.id_user)
      .map((entry) => [entry.id_user, entry])
  );

  const users = activeUsers.map((user, index) => {
    const entry = byUser.get(user.id);
    const sensor = formatSensorEntry(entry, user, index);
    const active = user.akses !== false;
    const displayName = resolveUserName(user, sensor.name);

    return {
      id: user.id,
      initials: initials(displayName),
      name: displayName,
      email: user.email || "",
      joined: formatJoined(user.createdAt || user.created_at || user.create_at),
      status: active ? sensor.status : "Nonaktif",
      moisture: active ? sensor.moisture : 0,
      updated: active ? sensor.updated : "nonaktif",
    };
  });

  const totalUsers = activeUsers.length;
  const activeNodes = activeUsers.filter((user) => user.akses !== false).length;
  const inactive = totalUsers - activeNodes;
  const drySoil = users.filter(
    (user) => user.moisture > 0 && user.moisture < 20
  ).length;

  return {
    stats: {
      total_users: totalUsers,
      active_nodes: activeNodes,
      dry_soil: drySoil,
      needs_attention: drySoil + inactive,
      connected_count: users.filter((user) => user.status === "Terhubung").length,
      inactive_count: inactive,
    },
    users,
  };
}