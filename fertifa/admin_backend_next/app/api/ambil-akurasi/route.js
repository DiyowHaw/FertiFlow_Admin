import { getDb } from "@/lib/firebase-admin";
import { handleRouteError } from "@/lib/http";

export async function GET() {
  try {
    const doc = await getDb().doc("data_training/pengaturan_model").get();
    const akurasi = doc.exists ? Number(doc.data().akurasi) || 0 : 0;

    return Response.json({ akurasi });
  } catch (error) {
    return handleRouteError(error);
  }
}
