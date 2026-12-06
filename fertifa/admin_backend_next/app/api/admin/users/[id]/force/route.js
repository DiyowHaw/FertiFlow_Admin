import { requireAdmin } from "@/lib/auth";
import { fail, handleRouteError } from "@/lib/http";
import { forceDeleteUser } from "@/lib/users";

export async function DELETE(request, { params }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const removed = await forceDeleteUser(id);

    if (!removed) return fail("Pengguna tidak ditemukan.", 404);

    return Response.json({
      message: `${removed.name} dihapus permanen`,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
