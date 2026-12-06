export function json(data, init) {
  return Response.json(data, init);
}

export function fail(message, status = 400, extra = {}) {
  return Response.json({ message, ...extra }, { status });
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

export async function readBody(request) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return readJson(request);
  }
  if (contentType.includes("form")) {
    const form = await request.formData();
    return Object.fromEntries(form.entries());
  }
  return {};
}

export function handleRouteError(error) {
  console.error("[api]", error);
  const message =
    error?.message || "Terjadi kesalahan pada server. Silakan coba lagi.";
  return fail(message, 500);
}
