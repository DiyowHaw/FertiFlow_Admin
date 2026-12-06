import { Timestamp } from "firebase-admin/firestore";
import { getDb } from "@/lib/firebase-admin";
import { fail, handleRouteError, readBody } from "@/lib/http";

export async function POST(request) {
  try {
    const body = await readBody(request);
    const akurasi = Number(body.akurasi);

    if (!Number.isFinite(akurasi)) {
      return fail("Nilai akurasi tidak valid.", 422);
    }

    await getDb()
      .doc("data_training/pengaturan_model")
      .set({ akurasi, updated_at: Timestamp.now() }, { merge: true });

    return Response.json({
      status: "Sukses diterima Next.js!",
      data_tersimpan: akurasi,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
