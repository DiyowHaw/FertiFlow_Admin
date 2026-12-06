import { requireAdmin } from "@/lib/auth";
import { fail, handleRouteError } from "@/lib/http";
import { deleteScan } from "@/lib/scans";

export async function DELETE(request, { params }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const deleted = await deleteScan(id);

    if (!deleted) return fail("Data scanning tidak ditemukan.", 404);

    return Response.json({
      message: "Data scanning berhasil dihapus",
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
