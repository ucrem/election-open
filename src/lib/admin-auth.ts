import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import {
  adminConnection,
  adminCookieOptions,
  localAdminPasswordOnly,
} from "@/lib/admin-session";

export async function adminClient(writable = false) {
  const connection = adminConnection();
  if (!connection) return null;

  const store = await cookies();
  return createServerClient(connection.url, connection.key, {
    cookieOptions: adminCookieOptions,
    cookies: {
      getAll: () => store.getAll(),
      setAll(records) {
        if (!writable) return;
        for (const { name, value, options } of records) {
          store.set(name, value, options);
        }
      },
    },
  });
}

type AdminClient = NonNullable<Awaited<ReturnType<typeof adminClient>>>;

export function adminSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  return Boolean(
    host && origin === `${new URL(request.url).protocol}//${host}`,
  );
}

export async function adminAccess(client: AdminClient) {
  const { data, error } = await client.rpc("survey_administrator_access");
  if (error) return "denied";
  if (data === "allowed") return "allowed";
  if (data === "mfa_required") {
    const connection = adminConnection();
    return connection && localAdminPasswordOnly(connection.url)
      ? "allowed"
      : "mfa_required";
  }
  return "denied";
}
