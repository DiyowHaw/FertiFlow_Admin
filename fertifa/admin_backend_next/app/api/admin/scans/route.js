import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/lib/http";
import { ensureScansForUsers } from "@/lib/scans";
import { getActiveUsers } from "@/lib/users";

export async function GET(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const users = await getActiveUsers();
    const result = await ensureScansForUsers(users);
    return Response.json(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
