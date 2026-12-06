import { requireAdmin } from "@/lib/auth";
import { fail, handleRouteError, readJson } from "@/lib/http";
import { updateUserAccess } from "@/lib/users";

export async function PATCH(request, { params }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const body = await readJson(request);

    if (typeof body.akses !== "boolean") {
      return fail("Nilai akses wajib berupa boolean.", 422, {
        errors: { akses: ["Nilai akses wajib berupa boolean."] },
      });
    }

    const updated = await updateUserAccess(id, body.akses);
    if (!updated) return fail("Pengguna tidak ditemukan.", 404);

    return Response.json({
      message: "Akses pengguna diperbarui",
      akses: updated.akses,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
