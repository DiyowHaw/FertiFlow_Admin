import { Timestamp } from "firebase-admin/firestore";
import { randomBytes } from "node:crypto";
import { getAdminAuth, getDb } from "./firebase-admin.js";
import { sendInvitationEmail } from "./email.js";
import {
  normalizeEmail,
  numberOrNull,
  toDate,
  toIso,
} from "./firestore-utils.js";
import {
  createSensorForUser,
  deleteSensorsForUser,
  ensureSensorsForUsers,
  getSensorEntriesForUser,
  restoreSensors,
} from "./sensors.js";
import {
  deleteScanEntries,
  deleteScansForUser,
  getScansForUser,
  restoreScans,
} from "./scans.js";
import {
  deleteLandsForUser,
  formatKordinat,
  getLandEntriesForUser,
  getLandMap,
  restoreLands,
  upsertLandForUser,
} from "./lands.js";

const USERS = "users";
const TRASH_USERS = "riwayat_hapus_pengguna";
const RETENTION_DAYS = 30;

const toBool = (value, fallback) => {
  if (value === undefined || value === null) return fallback;
  if (typeof value === "string") return value.toLowerCase() === "true";
  return Boolean(value);
};

const parseOptionalNumber = (value, label, errors, key, { min, max } = {}) => {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }
  const n = Number(value);
  if (!Number.isFinite(n)) {
    errors[key] = [`${label} harus berupa angka.`];
    return null;
  }
  if (min !== undefined && n < min) {
    errors[key] = [`${label} minimal ${min}.`];
    return null;
  }
  if (max !== undefined && n > max) {
    errors[key] = [`${label} maksimal ${max}.`];
    return null;
  }
  return n;
};

const userName = (data) => data?.nama || data?.name || "";
const userEmail = (data) => data?.email || "";

export function formatUser(doc, land = null) {
  const data = doc.data();
  const landData = land || {};
  const createdAt = data.create_at || data.createdAt || data.date;

  // Sumber utama data lahan adalah collection `data_lahan`. Field lama di
  // dokumen `users` tetap dibaca sebagai fallback untuk data sebelum migrasi.
  const latitude = landData.latitude ?? data.latitude ?? null;
  const longitude = landData.longitude ?? data.longitude ?? null;
  const landLength = numberOrNull(
    landData.panjang_lahan ?? data.panjang_lahan ?? data.land_length
  );
  const landWidth = numberOrNull(
    landData.lebar_lahan ?? data.lebar_lahan ?? data.land_width
  );
  const landArea =
    numberOrNull(landData.luas_lahan ?? data.luas_lahan ?? data.land_area) ??
    (landLength !== null && landWidth !== null ? landLength * landWidth : null);

  return {
    id: doc.id,
    id_user: data.id_user || doc.id,
    name: userName(data),
    email: userEmail(data),
    device: data.device || data.id_sensor || null,
    akses: data.akses !== false,
    date: toIso(createdAt) || new Date().toISOString(),
    address: data.alamat ?? data.address ?? null,
    farm_address:
      landData.alamat_lengkap ??
      data.alamat_lahan ??
      data.farm_address ??
      null,
    latitude,
    longitude,
    kordinat:
      landData.kordinat ??
      (latitude !== null && longitude !== null
        ? formatKordinat(latitude, longitude)
        : null),
    id_lahan: landData.id_lahan ?? null,
    land: land || null,
    land_length: landLength,
    land_width: landWidth,
    land_area: landArea,
  };
}

export async function getAllUserDocs() {
  const snap = await getDb().collection(USERS).get();
  return snap.docs;
}

export async function getActiveUserDocs() {
  const docs = await getAllUserDocs();
  docs.sort((a, b) => {
    const aTime =
      toDate(a.data().create_at || a.data().createdAt)?.getTime() || 0;
    const bTime =
      toDate(b.data().create_at || b.data().createdAt)?.getTime() || 0;
    return bTime - aTime;
  });
  return docs;
}

export async function getDeletedUserDocs() {
  const snap = await getDb().collection(TRASH_USERS).get();
  const docs = snap.docs;
  docs.sort((a, b) => {
    const aTime =
      toDate(a.data().waktu_dihapus || a.data().deletedAt)?.getTime() || 0;
    const bTime =
      toDate(b.data().waktu_dihapus || b.data().deletedAt)?.getTime() || 0;
    return bTime - aTime;
  });
  return docs;
}

export async function getActiveUsers() {
  const [docs, landMap] = await Promise.all([
    getActiveUserDocs(),
    getLandMap(),
  ]);

  return docs.map((doc) => {
    const data = doc.data();
    const createdAt = toDate(data.create_at || data.createdAt);
    const land = landMap.get(doc.id) || null;
    const latitude = land?.latitude ?? data.latitude ?? null;
    const longitude = land?.longitude ?? data.longitude ?? null;

    return {
      id: doc.id,
      name: userName(data),
      email: userEmail(data),
      device: data.device || data.id_sensor || null,
      akses: data.akses !== false,
      createdAt: createdAt || new Date(),
      address: data.alamat ?? data.address ?? null,
      farm_address:
        land?.alamat_lengkap ??
        data.alamat_lahan ??
        data.farm_address ??
        null,
      latitude,
      longitude,
      kordinat:
        land?.kordinat ??
        (latitude !== null && longitude !== null
          ? formatKordinat(latitude, longitude)
          : null),
      id_lahan: land?.id_lahan ?? null,
      land,
      land_length: numberOrNull(
        land?.panjang_lahan ?? data.panjang_lahan ?? data.land_length
      ),
      land_width: numberOrNull(
        land?.lebar_lahan ?? data.lebar_lahan ?? data.land_width
      ),
      land_area: numberOrNull(
        land?.luas_lahan ?? data.luas_lahan ?? data.land_area
      ),
    };
  });
}

export async function findUserDoc(id) {
  const doc = await getDb().collection(USERS).doc(String(id)).get();
  return doc.exists ? doc : null;
}

export async function findTrashDoc(id) {
  const doc = await getDb().collection(TRASH_USERS).doc(String(id)).get();
  return doc.exists ? doc : null;
}

export async function emailExists(email, excludeId = null) {
  const normalized = normalizeEmail(email);
  const [activeSnap, trashSnap] = await Promise.all([
    getDb().collection(USERS).get(),
    getDb().collection(TRASH_USERS).get(),
  ]);

  const activeMatch = activeSnap.docs.some((doc) => {
    if (doc.id === excludeId) return false;
    return normalizeEmail(doc.data().email) === normalized;
  });
  const trashMatch = trashSnap.docs.some((doc) => {
    if (doc.id === excludeId) return false;
    const data = doc.data();
    return (
      normalizeEmail(data.email_terhapus || data.email) === normalized ||
      normalizeEmail(data.user_data?.email) === normalized
    );
  });

  return activeMatch || trashMatch;
}

export async function validateUserPayload(body, { excludeId = null } = {}) {
  const errors = {};

  const name = String(body.name || "").trim();
  if (!name) errors.name = ["Nama lengkap wajib diisi."];
  else if (name.length > 255) errors.name = ["Nama lengkap maksimal 255 karakter."];

  const email = String(body.email || "").trim();
  if (!email) errors.email = ["Email wajib diisi."];
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = ["Format email belum valid."];
  } else if (email.length > 255) {
    errors.email = ["Email maksimal 255 karakter."];
  } else if (await emailExists(email, excludeId)) {
    errors.email = ["Email sudah terdaftar. Gunakan email lain."];
  }

  const device = String(body.device || "").trim();
  if (device.length > 255) errors.device = ["ID perangkat maksimal 255 karakter."];

  const address = String(body.address || "").trim();
  if (address.length > 2000) errors.address = ["Alamat maksimal 2000 karakter."];

  const farmAddress = String(body.farm_address || "").trim();
  if (farmAddress.length > 2000) {
    errors.farm_address = ["Alamat lahan maksimal 2000 karakter."];
  }

  const latitude = parseOptionalNumber(
    body.latitude,
    "Koordinat lintang",
    errors,
    "latitude",
    { min: -90, max: 90 }
  );
  const longitude = parseOptionalNumber(
    body.longitude,
    "Koordinat bujur",
    errors,
    "longitude",
    { min: -180, max: 180 }
  );
  const landLength = parseOptionalNumber(
    body.land_length,
    "Panjang lahan",
    errors,
    "land_length",
    { min: 0 }
  );
  const landWidth = parseOptionalNumber(
    body.land_width,
    "Lebar lahan",
    errors,
    "land_width",
    { min: 0 }
  );
  const explicitLandArea = parseOptionalNumber(
    body.land_area,
    "Luas lahan",
    errors,
    "land_area",
    { min: 0 }
  );
  const computedLandArea =
    landLength !== null && landWidth !== null ? landLength * landWidth : null;

  return {
    errors,
    values: {
      name,
      email,
      device: device || null,
      akses: toBool(body.akses, true),
      send_invite: toBool(body.send_invite, false),
      address: address || null,
      farm_address: farmAddress || null,
      latitude,
      longitude,
      land_length: landLength,
      land_width: landWidth,
      land_area: explicitLandArea ?? computedLandArea,
    },
  };
}

export async function createUserRecord(values) {
  const auth = getAdminAuth();
  let authUser = null;
  let createdAuth = false;
  let temporaryPassword = null;

  try {
    // Password sementara acak tidak diberitahukan atau disimpan.
    // Pengguna wajib menggantinya lewat tautan undangan di email.
    temporaryPassword = randomBytes(24).toString("base64url");
    authUser = await auth.createUser({
      email: values.email,
      password: temporaryPassword,
      displayName: values.name,
      disabled: !values.akses,
    });
    createdAuth = true;
  } catch (error) {
    if (error?.code === "auth/email-already-exists") {
      authUser = await auth.getUserByEmail(values.email);
      await auth.updateUser(authUser.uid, {
        displayName: values.name,
        disabled: !values.akses,
      });
    } else {
      throw error;
    }
  }

  try {
    const now = Timestamp.now();
    const ref = getDb().collection(USERS).doc();
    const id = ref.id;

    await ref.set({
      id_user: id,
      nama: values.name,
      email: values.email,
      device: values.device,
      id_sensor: values.device ? `sensor_${id}` : null,
      akses: values.akses,
      bahasa: "id",
      tema: "light",
      alamat: values.address,
      auth_uid: authUser.uid,
      create_at: now,
      update_at: now,
    });

    // Data lahan disimpan terpisah di collection `data_lahan` dan
    // direferensikan lewat `id_user`.
    let land = null;
    try {
      land = await upsertLandForUser(id, {
        alamat_lengkap: values.farm_address,
        kordinat:
          values.latitude !== null && values.longitude !== null
            ? formatKordinat(values.latitude, values.longitude)
            : null,
        latitude: values.latitude,
        longitude: values.longitude,
        panjang_lahan: values.land_length,
        lebar_lahan: values.land_width,
        luas_lahan: values.land_area,
      });
    } catch (error) {
      console.warn("[land] gagal membuat data lahan awal:", error?.message);
    }

    try {
      await createSensorForUser(
        {
          id,
          name: values.name,
          email: values.email,
          device: values.device,
          akses: values.akses,
        },
        0
      );
    } catch (error) {
      console.warn("[sensor] gagal membuat data sensor awal:", error?.message);
    }

    let invitation = null;
    if (values.send_invite) {
      try {
        const actionCodeSettings = process.env.PASSWORD_RESET_CONTINUE_URL
          ? { url: process.env.PASSWORD_RESET_CONTINUE_URL, handleCodeInApp: false }
          : undefined;
        const link = await auth.generatePasswordResetLink(
          values.email,
          actionCodeSettings
        );
        invitation = await sendInvitationEmail({
          to: values.email,
          name: values.name,
          resetLink: link,
        });
      } catch (error) {
        console.warn("[invite] gagal membuat atau mengirim undangan:", error?.message);
        invitation = {
          sent: false,
          skipped: false,
          to: values.email,
          error: error?.message || "Gagal membuat undangan.",
        };
      }
    }

    const snapshot = await ref.get();
    return {
      user: formatUser(snapshot, land),
      invitation,
    };
  } catch (error) {
    if (createdAuth && authUser) {
      await auth.deleteUser(authUser.uid).catch(() => {});
    }
    throw error;
  }
}

async function setAuthDisabled(authUid, email, disabled) {
  const auth = getAdminAuth();
  try {
    let uid = authUid;
    if (!uid && email) {
      const user = await auth.getUserByEmail(email);
      uid = user.uid;
    }
    if (uid) await auth.updateUser(uid, { disabled });
  } catch (error) {
    console.warn("[auth] gagal memperbarui status pengguna:", error?.message);
  }
}

async function deleteAuthUser(authUid, email) {
  const auth = getAdminAuth();
  try {
    let uid = authUid;
    if (!uid && email) {
      const user = await auth.getUserByEmail(email);
      uid = user.uid;
    }
    if (uid) await auth.deleteUser(uid);
  } catch (error) {
    if (error?.code !== "auth/user-not-found") {
      console.warn("[auth] gagal menghapus pengguna:", error?.message);
    }
  }
}

export async function softDeleteUser(id) {
  const doc = await findUserDoc(id);
  if (!doc) return null;

  const data = doc.data();
  const [sensorEntries, scanEntries, landEntries] = await Promise.all([
    getSensorEntriesForUser(id),
    getScansForUser(id),
    getLandEntriesForUser(id),
  ]);
  const now = Timestamp.now();
  const name = userName(data);
  const email = userEmail(data);

  await getDb().collection(TRASH_USERS).doc(id).set({
    id_riwayat_pengguna: id,
    id_user: id,
    nama_terhapus: name,
    email_terhapus: email,
    device: data.device || data.id_sensor || null,
    akses: data.akses !== false,
    create_at: data.create_at || data.createdAt || now,
    waktu_dihapus: now,
    sensor_data: sensorEntries,
    scan_data: scanEntries,
    land_data: landEntries,
    user_data: data,
  });

  await doc.ref.delete();
  await deleteSensorsForUser(id);
  await deleteScanEntries(scanEntries);
  await deleteLandsForUser(id);
  await setAuthDisabled(data.auth_uid || data.authUid, email, true);

  return { id: doc.id, name, email };
}

export async function restoreUser(id) {
  const history = await findTrashDoc(id);
  if (!history) return null;

  const data = history.data();
  const storedUser = data.user_data || {};
  const now = Timestamp.now();
  const name = storedUser.nama || storedUser.name || data.nama_terhapus || "";
  const email = storedUser.email || data.email_terhapus || "";
  const akses = storedUser.akses !== false && data.akses !== false;
  const userData = {
    ...storedUser,
    id_user: id,
    nama: name,
    email,
    akses,
    device: storedUser.device || data.device || null,
    auth_uid: storedUser.auth_uid || storedUser.authUid || null,
    create_at: storedUser.create_at || data.create_at || now,
    update_at: now,
  };

  delete userData.deletedAt;
  delete userData.deleted_at;
  delete userData.authUid;

  await getDb().collection(USERS).doc(id).set(userData);

  const storedLands = data.land_data || [];
  if (storedLands.length > 0) {
    await restoreLands(id, storedLands);
  } else {
    // Fallback untuk riwayat lama yang belum menyimpan `land_data`.
    const latitude = numberOrNull(storedUser.latitude);
    const longitude = numberOrNull(storedUser.longitude);
    await upsertLandForUser(id, {
      alamat_lengkap:
        storedUser.alamat_lahan ?? storedUser.farm_address ?? null,
      kordinat:
        latitude !== null && longitude !== null
          ? formatKordinat(latitude, longitude)
          : null,
      latitude,
      longitude,
      panjang_lahan: numberOrNull(
        storedUser.panjang_lahan ?? storedUser.land_length
      ),
      lebar_lahan: numberOrNull(
        storedUser.lebar_lahan ?? storedUser.land_width
      ),
      luas_lahan: numberOrNull(storedUser.luas_lahan ?? storedUser.land_area),
    });
  }

  await restoreSensors(id, data.sensor_data || []);
  await restoreScans(id, data.scan_data || []);
  await ensureSensorsForUsers([
    {
      id,
      name,
      email,
      device: userData.device,
      akses,
    },
  ]);
  await history.ref.delete();
  await setAuthDisabled(userData.auth_uid, email, !akses);

  return { id, name, email };
}

export async function forceDeleteUser(id) {
  const [history, active] = await Promise.all([
    findTrashDoc(id),
    findUserDoc(id),
  ]);
  if (!history && !active) return null;

  const historyData = history?.data() || {};
  const activeData = active?.data() || {};
  const storedUser = historyData.user_data || {};
  const data = active ? activeData : historyData;
  const name =
    historyData.nama_terhapus ||
    userName(activeData) ||
    storedUser.nama ||
    storedUser.name ||
    "";
  const email =
    historyData.email_terhapus ||
    userEmail(activeData) ||
    storedUser.email ||
    "";
  const authUid =
    storedUser.auth_uid ||
    storedUser.authUid ||
    activeData.auth_uid ||
    activeData.authUid;

  await deleteAuthUser(authUid, email);
  await deleteSensorsForUser(id);
  await deleteScansForUser(id, name);
  await deleteLandsForUser(id);

  if (history) await history.ref.delete();
  if (active) await active.ref.delete();

  return { id, name, email };
}

export async function updateUserAccess(id, akses) {
  const doc = await findUserDoc(id);
  if (!doc) return null;

  const data = doc.data();
  await doc.ref.update({
    akses,
    update_at: Timestamp.now(),
  });
  await setAuthDisabled(data.auth_uid || data.authUid, userEmail(data), !akses);

  return { id: doc.id, akses };
}

export function formatTrashedUser(doc) {
  const data = doc.data();
  const storedUser = data.user_data || {};
  const deletedAt = toDate(data.waktu_dihapus || data.deletedAt);
  const autoDeleteAt = deletedAt
    ? new Date(deletedAt.getTime() + RETENTION_DAYS * 86400000)
    : null;
  const daysLeft = autoDeleteAt
    ? Math.max(0, Math.ceil((autoDeleteAt.getTime() - Date.now()) / 86400000))
    : 0;

  return {
    id: doc.id,
    name: data.nama_terhapus || storedUser.nama || storedUser.name || "",
    email: data.email_terhapus || storedUser.email || "",
    device: data.device || storedUser.device || storedUser.id_sensor || null,
    date: toIso(data.create_at || storedUser.create_at || storedUser.createdAt),
    deleted_at: toIso(deletedAt),
    auto_delete_at: autoDeleteAt ? autoDeleteAt.toISOString() : null,
    days_left: daysLeft,
  };
}

export async function purgeExpiredTrash() {
  const docs = await getDeletedUserDocs();
  const cutoff = Date.now() - RETENTION_DAYS * 86400000;
  const purged = [];

  for (const doc of docs) {
    const deletedAt = toDate(doc.data().waktu_dihapus || doc.data().deletedAt);
    if (deletedAt && deletedAt.getTime() <= cutoff) {
      const removed = await forceDeleteUser(doc.id);
      if (removed) purged.push(removed);
    }
  }

  return purged;
}
