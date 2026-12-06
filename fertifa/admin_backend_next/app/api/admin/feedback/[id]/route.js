import { requireAdmin } from "@/lib/auth";
import { fail, handleRouteError, readJson } from "@/lib/http";
import { updateFeedback } from "@/lib/feedback";

const STATUSES = new Set(["unread", "read", "replied"]);

export async function PATCH(request, { params }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const body = await readJson(request);
    const status = String(body.status || "read");

    if (!STATUSES.has(status)) {
      return fail("Status pesan tidak valid.", 422);
    }
    if (status === "replied" && !String(body.reply || "").trim()) {
      return fail("Tanggapan tidak boleh kosong.", 422);
    }

    const result = await updateFeedback(id, {
      status,
      reply: body.reply !== undefined ? String(body.reply).trim() : undefined,
    });
    if (!result) return fail("Pesan tidak ditemukan.", 404);

    return Response.json({
      message: "Saran & masukan diperbarui",
      feedback: result.feedback,
      email: result.email,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
