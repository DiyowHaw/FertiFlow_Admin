import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/lib/http";
import { buildDashboard, ensureSensorsForUsers } from "@/lib/sensors";
import { getActiveUsers, getDeletedUserDocs } from "@/lib/users";

export async function GET(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const [users, trashed] = await Promise.all([getActiveUsers(), getDeletedUserDocs()]);
    const sensors = await ensureSensorsForUsers(users);
    const dashboard = buildDashboard(users, sensors);
    dashboard.stats.deleted_users = trashed.length;
    return Response.json(dashboard);
  } catch (error) {
    return handleRouteError(error);
  }
}
