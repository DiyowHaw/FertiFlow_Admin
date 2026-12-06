import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/lib/http";
import {
  forceDeleteUser,
  formatTrashedUser,
  getActiveUserDocs,
  getDeletedUserDocs,
  purgeExpiredTrash,
} from "@/lib/users";

export async function GET(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    await purgeExpiredTrash();

    const docs = await getDeletedUserDocs();
    const activeDocs = await getActiveUserDocs();

    return Response.json({
      active_count: activeDocs.length,
      users: docs.map(formatTrashedUser),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const docs = await getDeletedUserDocs();
    for (const doc of docs) {
      await forceDeleteUser(doc.id);
    }

    return Response.json({
      message: `${docs.length} pengguna dihapus permanen`,
      count: docs.length,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
