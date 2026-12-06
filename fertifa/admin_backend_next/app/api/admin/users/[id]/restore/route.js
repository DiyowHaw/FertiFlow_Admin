import { requireAdmin } from "@/lib/auth";
import { fail, handleRouteError } from "@/lib/http";
import { restoreUser } from "@/lib/users";

export async function PATCH(request, { params }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const restored = await restoreUser(id);

    if (!restored) return fail("Pengguna tidak ditemukan.", 404);

    return Response.json({
      message: "Pengguna berhasil dipulihkan",
      user: { id: restored.id, name: restored.name },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
