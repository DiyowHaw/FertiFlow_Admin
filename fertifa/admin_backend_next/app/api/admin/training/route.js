import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/firebase-admin";
import { handleRouteError } from "@/lib/http";

export async function GET(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const snapshot = await getDb().collection("data_training").get();
    const datasets = snapshot.docs
      .filter((doc) => doc.id !== "pengaturan_model")
      .map((doc) => ({ id: doc.id, ...doc.data() }));
    const model = snapshot.docs.find((doc) => doc.id === "pengaturan_model");
    const akurasi = model?.data()?.akurasi ?? 0;

    return Response.json({ datasets, akurasi });
  } catch (error) {
    return handleRouteError(error);
  }
}
