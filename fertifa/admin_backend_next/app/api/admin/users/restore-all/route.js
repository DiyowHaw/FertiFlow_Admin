import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/lib/http";
import { getDeletedUserDocs, restoreUser } from "@/lib/users";

export async function POST(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const docs = await getDeletedUserDocs();
    let count = 0;

    for (const doc of docs) {
      const restored = await restoreUser(doc.id);
      if (restored) count += 1;
    }

    return Response.json({
      message: `${count} pengguna dipulihkan`,
      count,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
