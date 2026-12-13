import { Timestamp } from "firebase-admin/firestore";
import { getDb } from "./firebase-admin.js";
import {
  formatJoined,
  initials,
  numberOrNull,
  toIso,
} from "./firestore-utils.js";
import { SENSOR_PROFILES, buildHistory } from "./sample-data.js";

export const SENSORS = "aktivitas_sensor";
const BATCH_LIMIT = 450;

const parsePercent = (value) => {
  const match = String(value || "").match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
};

const parseTemperature = (value) => {
  const match = String(value || "").match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
};

const sensorDocId = (userId) => `sensor_${userId}`;

const profileForUser = (user, index = 0) => {
  const known = SENSOR_PROFILES[user.name];
  if (known) return known;

  return {
    device: user.device,
    status: user.akses ? "Terhubung" : "Nonaktif",
    moisture: 40 + ((index * 7) % 35),
    temp: 27 + (index % 5),
    humidity: 60 + ((index * 3) % 15),
    tandon: 50 + ((index * 11) % 40),
    water7d: 35 + ((index * 4) % 20),
    alertCount: user.akses ? 0 : 1,
    updated: "baru saja",
  };
};

export function buildSensorRecord(user, index = 0) {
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
    alertCount: active ? profile.alertCount || 0 : 0,
  });
  const now = Timestamp.now();

  return {
    id_sensor: sensorDocId(user.id),
    id_user: user.id,
    nama_pengguna: user.name || "",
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
    history_24h: history.history_24h,
    history_7d: history.history_7d,
    create_at: now,
    update_at: now,
  };
}

export function formatSensorEntry(entry, user, index = 0) {
  const data = entry || buildSensorRecord(user, index);
  const accessActive =
    user?.akses !== false &&
    String(data.status || "Terhubung").toLowerCase() !== "nonaktif";
  const updatedAt = toIso(data.update_at || data.updated_at);
  const updatedMs = updatedAt ? new Date(updatedAt).getTime() : 0;
  const isOnline =
    accessActive &&
    updatedMs > 0 &&
    Date.now() - updatedMs <= 2 * 60 * 1000;
  const hasDevice = Boolean(user?.device || data.device);
  const active = accessActive && hasDevice;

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
    status: active ? data.status : "Nonaktif",
    alertCount: active ? data.alert_count : 0,
  });

  return {
    id: index + 1,
    initials: initials(user?.name),
    name: user?.name || data.nama_pengguna || "",
    device: user?.device || data.device || "-",
    status:
      !accessActive
        ? "Nonaktif"
        : !user?.device
          ? "Tanpa perangkat"
          : isOnline
            ? "Terhubung"
            : "Offline",
    is_online: Boolean(user?.device) && isOnline,
    updated_at: updatedAt,
    moisture,
    temp,
    humidity,
    tandon,
    water7d: active ? numberOrNull(data.water_7d) ?? 0 : 0,
    alertCount: active ? numberOrNull(data.alert_count) ?? 0 : 0,
    updated: active ? data.updated_label || "baru saja" : "nonaktif",
    history_24h: data.history_24h?.length
      ? data.history_24h
      : fallbackHistory.history_24h,
    history_7d: data.history_7d?.length
      ? data.history_7d
      : fallbackHistory.history_7d,
  };
}

export async function getSensorEntries() {
  const snapshot = await getDb().collection(SENSORS).get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

export async function getSensorEntriesForUser(userId) {
  const snapshot = await getDb()
    .collection(SENSORS)
    .where("id_user", "==", userId)
    .get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

export async function updateSensorReading(device, readings) {
  const normalizedDevice = String(device || "").trim();
  if (!normalizedDevice) return null;

  const entries = await getSensorEntries();
  const entry = entries.find((item) =>
    String(item.device || item.id_sensor || "").trim() === normalizedDevice
  );
  if (!entry) return null;

  const now = Timestamp.now();
  const nowDate = now.toDate();
  const moisture = Number(readings.moisture);
  const temp = Number(readings.temp);
  const humidity = Number(readings.humidity);
  const tandon = Number(readings.tandon);

  const history24h = Array.isArray(entry.history_24h) ? entry.history_24h : [];
  const history7d = Array.isArray(entry.history_7d) ? entry.history_7d : [];
  const time24h = nowDate.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const time7d = nowDate.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
  });

  const next24h = [
    ...history24h,
    { time: time24h, soil: moisture, temp, air: humidity },
  ].slice(-24);
  const next7d = [
    ...history7d,
    { time: time7d, soil: moisture, temp, air: humidity },
  ].slice(-7);

  await getDb()
    .collection(SENSORS)
    .doc(entry.id)
    .set(
      {
        sensor_tanah: `${moisture}%`,
        sensor_suhu: `${temp.toFixed(1)}°C`,
        sensor_udara: `${humidity}%`,
        level_tandon: `${tandon}%`,
        nilai_tanah: moisture,
        nilai_suhu: temp,
        nilai_udara: humidity,
        nilai_tandon: tandon,
        status: "Terhubung",
        alert_count: moisture < 20 ? 1 : 0,
        updated_label: "baru saja",
        history_24h: next24h,
        history_7d: next7d,
        update_at: now,
      },
      { merge: true }
    );

  return {
    device: normalizedDevice,
    moisture,
    temp,
    humidity,
    tandon,
    updated_at: toIso(now),
  };
}

async function commitOperations(operations) {
  const db = getDb();
  for (let index = 0; index < operations.length; index += BATCH_LIMIT) {
    const batch = db.batch();
    const chunk = operations.slice(index, index + BATCH_LIMIT);
    for (const operation of chunk) operation(batch);
    await batch.commit();
  }
}

export async function ensureSensorsForUsers(activeUsers) {
  const entries = await getSensorEntries();
  const existingUserIds = new Set(entries.map((entry) => entry.id_user));

  const missing = activeUsers.filter(
    (user) => user.device && !existingUserIds.has(user.id)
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

export function formatSensors(activeUsers, entries) {
  const byUser = new Map(entries.map((entry) => [entry.id_user, entry]));

  const sensors = activeUsers
    .map((user, index) =>
      formatSensorEntry(byUser.get(user.id), user, index)
    );

  const total = sensors.length;
  const activeSensors = sensors.filter((item) => item.is_online === true);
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
      dry_soil: activeSensors.filter((item) => item.moisture < 20).length,
      alerts_24h: sensors.reduce((sum, item) => sum + item.alertCount, 0),
      avg_moisture: avgMoisture,
    },
    sensors,
  };
}

export async function createSensorForUser(user, index = 0) {
  if (!user?.device) return null;
  const record = buildSensorRecord(user, index);
  const ref = getDb().collection(SENSORS).doc(sensorDocId(user.id));
  await ref.set(record);
  return { id: ref.id, ...record };
}

export async function deleteSensorsForUser(userId) {
  const entries = await getSensorEntriesForUser(userId);
  await commitOperations(entries.map((entry) => (batch) => batch.delete(
    getDb().collection(SENSORS).doc(entry.id)
  )));
  return entries.length;
}

export async function restoreSensors(userId, sensorEntries = []) {
  if (!sensorEntries.length) return 0;

  const operations = sensorEntries
    .filter((entry) => entry?.id)
    .map((entry) => {
      const { id, ...data } = entry;
      return (batch) =>
        batch.set(getDb().collection(SENSORS).doc(id), {
          ...data,
          id_user: data.id_user || userId,
          id_sensor: data.id_sensor || id,
        });
    });

  await commitOperations(operations);
  return operations.length;
}

export function buildDashboard(activeUsers, sensorEntries) {
  const byUser = new Map(sensorEntries.map((entry) => [entry.id_user, entry]));

  const users = activeUsers.map((user, index) => {
    const entry = byUser.get(user.id);
    const sensor = formatSensorEntry(entry, user, index);
    const active = user.akses !== false;

    return {
      id: user.id,
      initials: initials(user.name),
      name: user.name,
      email: user.email,
      joined: formatJoined(user.createdAt),
      status: active ? sensor.status : "Nonaktif",
      moisture: active ? sensor.moisture : 0,
      updated: active ? sensor.updated : "nonaktif",
    };
  });

  const totalUsers = activeUsers.length;
  const activeNodes = activeUsers.filter((user) => user.akses !== false).length;
  const inactive = totalUsers - activeNodes;
  const drySoil = users.filter((user) => user.moisture > 0 && user.moisture < 20).length;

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

