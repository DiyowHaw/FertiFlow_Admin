import { requireAdmin } from "@/lib/auth";
import { fail, handleRouteError, readJson } from "@/lib/http";
import {
  formatLand,
  getLandDocs,
  getLandDocsForUser,
  upsertLandForUser,
  validateLandPayload,
} from "@/lib/lands";

export async function GET(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("id_user");
    const docs = userId
      ? await getLandDocsForUser(userId)
      : await getLandDocs();

    return Response.json({ lands: docs.map(formatLand) });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await readJson(request);
    const userId = String(body.id_user || "").trim();
    if (!userId) {
      return fail("id_user wajib diisi.", 422, {
        errors: { id_user: ["id_user wajib diisi."] },
      });
    }

    const { errors, values } = validateLandPayload(body);
    if (Object.keys(errors).length > 0) {
      return fail("Data lahan belum valid.", 422, { errors });
    }

    const land = await upsertLandForUser(userId, values);

    return Response.json(
      { message: "Data lahan berhasil disimpan", land },
      { status: 201 }
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
