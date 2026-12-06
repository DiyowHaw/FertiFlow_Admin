import { Timestamp } from "firebase-admin/firestore";
import { getDb } from "./firebase-admin.js";
import { numberOrNull, toDate, toIso } from "./firestore-utils.js";

/**
 * Collection data lahan milik pengguna.
 *
 * Field utama:
 * - id_lahan       : id dokumen (dipakai juga sebagai kunci di aplikasi)
 * - id_user        : referensi ke dokumen di collection `users`
 * - alamat_lengkap : alamat lengkap lahan
 * - kordinat       : "lintang, bujur" (mis. "-5.42900, 105.26100")
 * - panjang_lahan  : panjang lahan (meter)
 * - lebar_lahan    : lebar lahan (meter)
 * - luas_lahan     : luas lahan (m²), otomatis panjang x lebar
 * - latitude/longitude : versi angka dari kordinat, memudahkan peta
 */
export const LANDS = "data_lahan";

export function formatKordinat(latitude, longitude) {
  if (latitude === null || latitude === undefined) return null;
  if (longitude === null || longitude === undefined) return null;
  return `${latitude}, ${longitude}`;
}

/**
 * Menerima "lat, lng", array [lat, lng], atau objek
 * { latitude, longitude } / { lat, lng }.
 */
export function parseKordinat(value) {
  if (value === null || value === undefined || value === "") {
    return { latitude: null, longitude: null };
  }

  if (Array.isArray(value)) {
    return {
      latitude: numberOrNull(value[0]),
      longitude: numberOrNull(value[1]),
    };
  }

  if (typeof value === "object") {
    return {
      latitude: numberOrNull(value.latitude ?? value.lat),
      longitude: numberOrNull(value.longitude ?? value.lng ?? value.lon),
    };
  }

  const parts = String(value).split(",").map((part) => part.trim());
  if (parts.length !== 2) return { latitude: null, longitude: null };

  return {
    latitude: numberOrNull(parts[0]),
    longitude: numberOrNull(parts[1]),
  };
}

export function formatLand(doc) {
  const data = doc.data() || {};
  const parsed = parseKordinat(data.kordinat);
  const latitude = numberOrNull(data.latitude ?? data.lat) ?? parsed.latitude;
  const longitude = numberOrNull(data.longitude ?? data.lng) ?? parsed.longitude;
  const length = numberOrNull(data.panjang_lahan ?? data.land_length);
  const width = numberOrNull(data.lebar_lahan ?? data.land_width);
  const area =
    numberOrNull(data.luas_lahan ?? data.land_area) ??
    (length !== null && width !== null ? length * width : null);

  return {
    id_lahan: doc.id,
    id_user: data.id_user || null,
    alamat_lengkap:
      data.alamat_lengkap ?? data.alamat_lahan ?? data.farm_address ?? null,
    kordinat: data.kordinat ?? formatKordinat(latitude, longitude),
    latitude,
    longitude,
    panjang_lahan: length,
    lebar_lahan: width,
    luas_lahan: area,
    create_at: toIso(data.create_at),
    update_at: toIso(data.update_at),
  };
}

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

export function validateLandPayload(body = {}) {
  const errors = {};

  const address = String(
    body.alamat_lengkap || body.farm_address || body.alamat_lahan || ""
  ).trim();
  if (address.length > 2000) {
    errors.alamat_lengkap = ["Alamat lahan maksimal 2000 karakter."];
  }

  const parsed = parseKordinat(
    body.kordinat ||
      body.gps || {
        latitude: body.latitude,
        longitude: body.longitude,
      }
  );

  const latitude = parseOptionalNumber(
    parsed.latitude,
    "Koordinat lintang",
    errors,
    "latitude",
    { min: -90, max: 90 }
  );
  const longitude = parseOptionalNumber(
    parsed.longitude,
    "Koordinat bujur",
    errors,
    "longitude",
    { min: -180, max: 180 }
  );

  const length = parseOptionalNumber(
    body.panjang_lahan ?? body.land_length,
    "Panjang lahan",
    errors,
    "panjang_lahan",
    { min: 0 }
  );
  const width = parseOptionalNumber(
    body.lebar_lahan ?? body.land_width,
    "Lebar lahan",
    errors,
    "lebar_lahan",
    { min: 0 }
  );
  const explicitArea = parseOptionalNumber(
    body.luas_lahan ?? body.land_area,
    "Luas lahan",
    errors,
    "luas_lahan",
    { min: 0 }
  );
  const computedArea =
    length !== null && width !== null ? length * width : null;

  return {
    errors,
    values: {
      alamat_lengkap: address || null,
      kordinat:
        latitude !== null && longitude !== null
          ? formatKordinat(latitude, longitude)
          : null,
      latitude,
      longitude,
      panjang_lahan: length,
      lebar_lahan: width,
      luas_lahan: explicitArea ?? computedArea,
    },
  };
}

export async function getLandDocs() {
  const snap = await getDb().collection(LANDS).get();
  return snap.docs;
}

export async function getLandDoc(id) {
  const doc = await getDb().collection(LANDS).doc(String(id)).get();
  return doc.exists ? doc : null;
}

export async function getLandDocsForUser(userId) {
  const snap = await getDb()
    .collection(LANDS)
    .where("id_user", "==", String(userId))
    .get();
  return snap.docs;
}

export async function getLandEntriesForUser(userId) {
  const docs = await getLandDocsForUser(userId);
  return docs.map(formatLand);
}

export async function getLandMap() {
  const docs = await getLandDocs();
  const map = new Map();

  docs.forEach((doc) => {
    const land = formatLand(doc);
    if (!land.id_user) return;

    const existing = map.get(land.id_user);
    if (!existing) {
      map.set(land.id_user, land);
      return;
    }

    const previous = toDate(existing.update_at)?.getTime() || 0;
    const current = toDate(land.update_at)?.getTime() || 0;
    if (current >= previous) map.set(land.id_user, land);
  });

  return map;
}

function landRecordData(idUser, values) {
  return {
    id_user: idUser,
    alamat_lengkap: values.alamat_lengkap ?? null,
    kordinat: values.kordinat ?? null,
    latitude: values.latitude ?? null,
    longitude: values.longitude ?? null,
    panjang_lahan: values.panjang_lahan ?? null,
    lebar_lahan: values.lebar_lahan ?? null,
    luas_lahan: values.luas_lahan ?? null,
  };
}

/**
 * Simpan (buat/perbarui) data lahan untuk satu pengguna.
 * Satu pengguna idealnya punya satu dokumen lahan; kalau sudah ada,
 * dokumen tersebut yang diperbarui.
 */
export async function upsertLandForUser(userId, values = {}) {
  const idUser = String(userId);
  const now = Timestamp.now();
  const data = landRecordData(idUser, values);

  const snap = await getDb()
    .collection(LANDS)
    .where("id_user", "==", idUser)
    .limit(1)
    .get();

  if (!snap.empty) {
    const doc = snap.docs[0];
    await doc.ref.set(
      {
        id_lahan: doc.id,
        ...data,
        update_at: now,
      },
      { merge: true }
    );
    return formatLand(await doc.ref.get());
  }

  const ref = getDb().collection(LANDS).doc();
  await ref.set({
    id_lahan: ref.id,
    ...data,
    create_at: now,
    update_at: now,
  });

  return formatLand(await ref.get());
}

export async function updateLandRecord(id, values = {}) {
  const doc = await getLandDoc(id);
  if (!doc) return null;

  await doc.ref.set(
    {
      id_lahan: doc.id,
      ...landRecordData(doc.data().id_user || "", values),
      update_at: Timestamp.now(),
    },
    { merge: true }
  );

  return formatLand(await doc.ref.get());
}

export async function deleteLandRecord(id) {
  const doc = await getLandDoc(id);
  if (!doc) return null;

  const land = formatLand(doc);
  await doc.ref.delete();
  return land;
}

export async function deleteLandsForUser(userId) {
  const docs = await getLandDocsForUser(userId);
  if (docs.length === 0) return [];

  const lands = docs.map(formatLand);
  await Promise.all(docs.map((doc) => doc.ref.delete()));
  return lands;
}

export async function restoreLands(userId, entries = []) {
  const idUser = String(userId);

  for (const land of entries) {
    if (!land) continue;

    const ref = getDb()
      .collection(LANDS)
      .doc(String(land.id_lahan || `${LANDS}_${idUser}`));

    await ref.set({
      id_lahan: ref.id,
      id_user: idUser,
      alamat_lengkap: land.alamat_lengkap ?? null,
      kordinat: land.kordinat ?? null,
      latitude: numberOrNull(land.latitude),
      longitude: numberOrNull(land.longitude),
      panjang_lahan: numberOrNull(land.panjang_lahan),
      lebar_lahan: numberOrNull(land.lebar_lahan),
      luas_lahan: numberOrNull(land.luas_lahan),
      create_at: toDate(land.create_at)
        ? Timestamp.fromDate(toDate(land.create_at))
        : Timestamp.now(),
      update_at: Timestamp.now(),
    });
  }
}
