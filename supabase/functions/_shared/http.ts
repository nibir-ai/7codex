import { Dict, digest, record, ServiceError, str, uuid } from "./core.ts";

const url = () => (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const publicKey = () =>
  Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "";
function serviceKey(): string {
  const direct = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (direct) return direct;
  // Newer runtime: secret keys arrive as SUPABASE_SECRET_KEYS (JSON map).
  try {
    const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      for (const v of Object.values(parsed)) if (typeof v === "string") return v;
    }
  } catch { /* fall through */ }
  return "";
}

const cors = {"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods":"POST, OPTIONS"};
export function response(
  body: unknown,
  status = 200,
  headers: HeadersInit = {},
): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...cors, ...headers },
  });
}

export function serve(
  handler: (req: Request, body: Dict) => Promise<Response>,
) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response(null, {status:204, headers:cors});
    if (req.method !== "POST") {
      return response({ code: "METHOD_NOT_ALLOWED" }, 405, { Allow: "POST" });
    }
    let value: unknown;
    const reader = req.body?.getReader();
    if (!reader) return response({ code: "INVALID_BODY" }, 400);
    try {
      let size = 0;
      let data = "";
      const decoder = new TextDecoder();
      for (;;) {
        const next = await reader.read();
        if (next.done) break;
        size += next.value.byteLength;
        if (size > 245_000) return response({ code: "BODY_TOO_LARGE" }, 413);
        data += decoder.decode(next.value, { stream: true });
      }
      value = JSON.parse(data + decoder.decode());
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        return response({ code: "INVALID_BODY" }, 400);
      }
    } catch {
      return response({ code: "INVALID_BODY" }, 400);
    } finally {
      await reader.cancel().catch(() => {});
    }
    try {
      return await handler(req, value as Dict);
    } catch (error) {
      if (error instanceof ServiceError) {
        return response(
          { code: error.code },
          error.status,
          error.status === 429 ? { "Retry-After": "60" } : {},
        );
      }
      return response({ code: "SERVICE_UNAVAILABLE" }, 503);
    }
  });
}

export async function rpc(name: string, args: Dict): Promise<unknown> {
  if (!url() || !serviceKey()) {
    throw new ServiceError(503, "BACKEND_NOT_CONFIGURED");
  }
  const result = await fetch(url() + "/rest/v1/rpc/" + name, {
    method: "POST",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      apikey: serviceKey(),
      Authorization: "Bearer " + serviceKey(),
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(4500),
  });
  if (!result.ok) {
    const failure = record(await result.json().catch(() => ({})));
    throw new ServiceError(
      failure.code === "22023" ? 400 : 503,
      "DATABASE_REQUEST_FAILED",
    );
  }
  const body = await result.text();
  return body ? JSON.parse(body) : null;
}

export async function authenticate(
  req: Request,
): Promise<{ owner: string; session: string }> {
  const bearer = req.headers.get("authorization")?.match(
    /^Bearer ([A-Za-z0-9._-]{40,8192})$/i,
  )?.[1];
  if (!bearer || !url() || !publicKey()) {
    throw new ServiceError(401, "SIGN_IN_REQUIRED");
  }
  const result = await fetch(url() + "/auth/v1/user", {
    headers: { apikey: publicKey(), Authorization: "Bearer " + bearer },
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!result.ok) {
    throw new ServiceError(
      result.status >= 500 ? 503 : 401,
      "SIGN_IN_REQUIRED",
    );
  }
  const user = record(await result.json());
  let claims: Dict;
  try {
    const payload = bearer.split(".")[1].replaceAll("-", "+").replaceAll(
      "_",
      "/",
    );
    claims = record(JSON.parse(atob(payload)));
  } catch {
    throw new ServiceError(401, "SIGN_IN_REQUIRED");
  }
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (
    !uuid(user.id) || claims.sub !== user.id || !uuid(claims.session_id) ||
    claims.iss !== url() + "/auth/v1" || !audiences.includes("authenticated") ||
    claims.role !== "authenticated" || typeof claims.exp !== "number" ||
    claims.exp <= Date.now() / 1000
  ) {
    throw new ServiceError(401, "SIGN_IN_REQUIRED");
  }
  return { owner: user.id, session: claims.session_id };
}

export async function deleteAuthUser(owner: string) {
  const result = await fetch(url() + "/auth/v1/admin/users/" + owner, {
    method: "DELETE",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
    headers: { apikey: serviceKey(), Authorization: "Bearer " + serviceKey() },
  });
  if (!result.ok && result.status !== 404) {
    throw new ServiceError(503, "DELETE_RETRY");
  }
}

function configuredCap(name: string, fallback: number, max: number): number {
  const n = Number(Deno.env.get(name) ?? fallback);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : fallback;
}

export async function reserve(
  owner: string,
  category: "lookup" | "search" | "commercial",
) {
  const commercial = category === "commercial";
  const lookup = category === "lookup";
  const allowed = await rpc("codex_reserve", {
    p_owner_key: owner,
    p_category: category,
    p_day_cap: commercial
      ? configuredCap("CODEX_COMMERCIAL_DAY", 10, 2000)
      : configuredCap(lookup ? "CODEX_LOOKUP_DAY" : "CODEX_SEARCH_DAY", 5000, 100000),
    p_month_cap: commercial
      ? configuredCap("CODEX_COMMERCIAL_MONTH", 100, 50000)
      : configuredCap(lookup ? "CODEX_LOOKUP_MONTH" : "CODEX_SEARCH_MONTH", 10000, 1000000),
    p_owner_cap: commercial
      ? configuredCap("CODEX_COMMERCIAL_OWNER_DAY", 8, 500)
      : configuredCap(lookup ? "CODEX_LOOKUP_OWNER_DAY" : "CODEX_SEARCH_OWNER_DAY", 200, 10000),
  });
  if (allowed !== true) throw new ServiceError(429, "RATE_LIMITED");
}

export async function lookupClient(req: Request): Promise<string> {
  const forwarded =
    str(req.headers.get("x-forwarded-for")).split(",").at(-1)?.trim() ||
    "shared";
  // The shared caps apply even when forwarded identity is missing or untrusted.
  const salt = Deno.env.get("CODEX_RATE_SALT") ?? serviceKey();
  return (await digest(salt + ":" + forwarded)).slice(0, 32);
}
