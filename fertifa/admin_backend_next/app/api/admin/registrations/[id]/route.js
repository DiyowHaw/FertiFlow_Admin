import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/lib/http";
import { deleteRegistration } from "@/lib/registrations";

export const runtime = "nodejs";

export async function DELETE(request, { params }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const removed = await deleteRegistration(id);

    if (!removed) {
      return Response.json(
        { message: "Data registrasi tidak ditemukan." },
        { status: 404 }
      );
    }

    return Response.json({
      message: "Data registrasi berhasil dihapus",
      registration: removed,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
