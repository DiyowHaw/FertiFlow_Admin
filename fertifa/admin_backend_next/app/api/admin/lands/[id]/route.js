import { requireAdmin } from "@/lib/auth";
import { fail, handleRouteError, readJson } from "@/lib/http";
import {
  deleteLandRecord,
  formatLand,
  getLandDoc,
  updateLandRecord,
  validateLandPayload,
} from "@/lib/lands";

export async function GET(request, { params }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const doc = await getLandDoc(id);
    if (!doc) return fail("Data lahan tidak ditemukan.", 404);

    return Response.json({ land: formatLand(doc) });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PUT(request, { params }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const body = await readJson(request);
    const { errors, values } = validateLandPayload(body);

    if (Object.keys(errors).length > 0) {
      return fail("Data lahan belum valid.", 422, { errors });
    }

    const land = await updateLandRecord(id, values);
    if (!land) return fail("Data lahan tidak ditemukan.", 404);

    return Response.json({ message: "Data lahan berhasil diperbarui", land });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(request, { params }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const land = await deleteLandRecord(id);
    if (!land) return fail("Data lahan tidak ditemukan.", 404);

    return Response.json({ message: "Data lahan berhasil dihapus" });
  } catch (error) {
    return handleRouteError(error);
  }
}
