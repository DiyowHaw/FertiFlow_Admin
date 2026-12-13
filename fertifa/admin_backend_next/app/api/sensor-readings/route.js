import { fail, handleRouteError, readBody } from "@/lib/http";
import { updateSensorReading } from "@/lib/sensors";

const numericValue = (...values) => {
  for (const value of values) {
    if (value === null || value === undefined || value === "") continue;
    const match = String(value).match(/-?\d+(?:\.\d+)?/);
    if (match) return Number(match[0]);
  }
  return Number.NaN;
};

export async function POST(request) {
  try {
    const configuredKey = process.env.SENSOR_API_KEY;
    if (configuredKey) {
      const providedKey =
        request.headers.get("x-api-key") ||
        request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
      if (providedKey !== configuredKey) {
        return fail("API key alat sensor tidak valid.", 401);
      }
    }

    const body = await readBody(request);
    const device = String(body.device || body.id_perangkat || body.perangkat || "").trim();
    if (!device) return fail("ID perangkat wajib diisi.", 422);

    const readings = {
      moisture: numericValue(body.moisture, body.nilai_tanah, body.sensor_tanah),
      temp: numericValue(body.temp, body.nilai_suhu, body.sensor_suhu),
      humidity: numericValue(body.humidity, body.nilai_udara, body.sensor_udara),
      tandon: numericValue(body.tandon, body.nilai_tandon, body.level_tandon, 0),
    };

    if (!Object.values(readings).every(Number.isFinite)) {
      return fail("Data sensor harus berupa angka.", 422);
    }

    if (readings.moisture < 0 || readings.moisture > 100 ||
        readings.humidity < 0 || readings.humidity > 100 ||
        readings.tandon < 0 || readings.tandon > 100) {
      return fail("Nilai persentase harus berada pada rentang 0-100.", 422);
    }

    const result = await updateSensorReading(device, readings);
    if (!result) return fail("Perangkat tidak ditemukan atau belum terdaftar.", 404);

    return Response.json({ status: "success", data: result });
  } catch (error) {
    return handleRouteError(error);
  }
}
