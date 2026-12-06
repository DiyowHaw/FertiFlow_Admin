export const SENSOR_PROFILES = {
  "Ahmad Fauzi": {
    device: "ESP32-A1F3",
    status: "Terhubung",
    moisture: 53,
    temp: 22.0,
    humidity: 64,
    tandon: 54,
    water7d: 42.5,
    alertCount: 1,
    updated: "2 mnt lalu",
  },
  "Siti Rahmawati": {
    device: "ESP32-B27C",
    status: "Terhubung",
    moisture: 63,
    temp: 22.9,
    humidity: 59,
    tandon: 32,
    water7d: 54.2,
    alertCount: 1,
    updated: "2 mnt lalu",
  },
  "Budi Santoso": {
    device: "ESP32-C904",
    status: "Tanah kering",
    moisture: 12,
    temp: 31.6,
    humidity: 66,
    tandon: 56,
    water7d: 31.8,
    alertCount: 6,
    updated: "1 mnt lalu",
  },
  "Wayan Putra": {
    device: "ESP32-D1E8",
    status: "Terhubung",
    moisture: 59,
    temp: 32.5,
    humidity: 60,
    tandon: 73,
    water7d: 48.0,
    alertCount: 1,
    updated: "1 mnt lalu",
  },
  "Rina Kusuma": {
    device: "ESP32-E55A",
    status: "Terhubung",
    moisture: 71,
    temp: 31.7,
    humidity: 65,
    tandon: 50,
    water7d: 51.4,
    alertCount: 1,
    updated: "1 mnt lalu",
  },
  "Andi Pratama": {
    device: "ESP32-F0B2",
    status: "Terhubung",
    moisture: 69,
    temp: 32.0,
    humidity: 62,
    tandon: 74,
    water7d: 46.7,
    alertCount: 1,
    updated: "2 mnt lalu",
  },
};

const SCAN_CONDITIONS = [
  "Sehat",
  "Bercak Daun",
  "Sehat",
  "Kutu Kebul",
  "Sehat",
  "Keriting Daun",
  "Sehat",
  "Virus Kuning",
  "Sehat",
];

const JAKARTA_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const jakartaDateKey = (date) => JAKARTA_DATE.format(date);

export const buildHistory = (profile) => {
  const soilOffsets = [-3, -2, 2, 0, 3, 1];
  const tempOffsets = [-1.5, -1.0, 1.0, 3.0, 2.0, 0.5];
  const airOffsets = [4, 5, -3, -8, -5, 0];
  const weekSoil = [-1, 2, -2, 0, 1, 3, 0];
  const weekTemp = [-2, -1, 0, 1, 2, 0, -1];
  const weekAir = [2, 0, 3, -1, -2, 1, 0];
  const times = ["00:00", "04:00", "08:00", "12:00", "16:00", "20:00"];
  const days = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

  return {
    history_24h: times.map((time, index) => ({
      time,
      soil: clamp(profile.moisture + soilOffsets[index], 0, 100),
      temp: Math.round((profile.temp + tempOffsets[index]) * 10) / 10,
      air: clamp(profile.humidity + airOffsets[index], 0, 100),
    })),
    history_7d: days.map((time, index) => ({
      time,
      soil: clamp(profile.moisture + weekSoil[index], 0, 100),
      temp: Math.round((profile.temp + weekTemp[index]) * 10) / 10,
      air: clamp(profile.humidity + weekAir[index], 0, 100),
    })),
  };
};

export function buildScansForUser(user, userIndex, days = 30) {
  const scans = [];
  const now = new Date();

  for (let day = 0; day < days; day += 1) {
    const date = new Date(now);
    date.setUTCDate(date.getUTCDate() - day);
    const key = jakartaDateKey(date);
    const condition = SCAN_CONDITIONS[(day + userIndex * 2) % SCAN_CONDITIONS.length];
    const soil = 12 + ((day * 7 + userIndex * 13) % 62);
    const temp = 24 + ((day * 3 + userIndex * 5) % 90) / 10;
    const hum = 55 + ((day * 5 + userIndex * 7) % 30);

    scans.push({
      userId: user.id,
      user: user.name,
      date: key,
      soil,
      temp: Math.round(temp * 10) / 10,
      hum,
      condition,
      isHealthy: condition === "Sehat",
      createdAt: new Date(`${key}T08:00:00+07:00`),
    });
  }

  return scans;
}

export { SCAN_CONDITIONS };
