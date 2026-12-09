import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { adminConnection, adminCookieOptions } from "@/lib/admin-session";
import publicationPauses from "../data/it/publication-pauses.json";
import {
  pauseClock,
  previewWindows,
  publicationPaused,
} from "./lib/publication-policy.mjs";

const pauses = previewWindows(publicationPauses, process.env);

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!/^\/admin(?:\/|$)/.test(pathname)) {
    const paused = publicationPaused(
      pauses,
      process.env.ELECTIONOPEN_PAUSE_PUBLIC === "1",
      pauseClock(process.env),
    );
    if (!paused) return NextResponse.next();
    const english = /^\/en(?:\/|$)/.test(pathname);
    const title = english
      ? "Poll publication paused"
      : "Pubblicazione dei sondaggi sospesa";
    return new NextResponse(
      `<!doctype html><html lang="${english ? "en" : "it"}"><meta charset="utf-8"><meta name="robots" content="noindex"><title>${title}</title><main><h1>${title}</h1></main></html>`,
      {
        status: 503,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "private, no-store, max-age=0",
          "X-Robots-Tag": "noindex, nofollow",
        },
      },
    );
  }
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

export const config = {
  matcher: [
    "/",
    "/it/:path*",
    "/en/:path*",
    "/data/:path*",
    "/sondaggi/:path*",
    "/sitemap.xml",
    "/program-data/:path*",
    "/publication/:path*",
    "/admin/:path*",
  ],
};
