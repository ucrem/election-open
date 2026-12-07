import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { adminConnection, adminCookieOptions } from "@/lib/admin-session";

export async function proxy(request: NextRequest) {
  const connection = adminConnection();
  if (!connection || request.method !== "GET") return NextResponse.next();

  let response = NextResponse.next({ request });
  const client = createServerClient(connection.url, connection.key, {
    cookieOptions: adminCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(records) {
        for (const { name, value } of records) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of records) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  await client.auth.getClaims();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/admin/:path*"] };
