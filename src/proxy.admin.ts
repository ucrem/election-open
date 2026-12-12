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

const productionUnderConstruction = true;

function constructionPage(english: boolean) {
  const title = english ? "Site under construction" : "Sito in costruzione";
  return `<!doctype html>
<html lang="${english ? "en" : "it"}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} | ElectionOpen</title>
  <style>
    :root { color-scheme: dark; }
    body {
      margin: 0;
      min-height: 100vh;
      min-height: 100svh;
      display: grid;
      place-items: center;
      background: #101c29;
      color: #eef4fa;
      font-family: system-ui, sans-serif;
    }
    main { padding: clamp(1.5rem, 6vw, 4rem); text-align: center; }
    p { margin: 0 0 .75rem; color: #65ddd0; font-weight: 650; }
    h1 { margin: 0; font-size: clamp(2.25rem, 7vw, 4rem); line-height: 1.1; }
  </style>
</head>
<body>
  <main>
    <p>ElectionOpen</p>
    <h1>${title}</h1>
  </main>
</body>
</html>`;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!/^\/admin(?:\/|$)/.test(pathname)) {
    const underConstruction =
      productionUnderConstruction && process.env.VERCEL_ENV === "production";
    const paused = publicationPaused(
      pauses,
      process.env.ELECTIONOPEN_PAUSE_PUBLIC === "1",
      pauseClock(process.env),
    );
    if (!underConstruction && !paused) return NextResponse.next();
    const english = /^\/en(?:\/|$)/.test(pathname);
    const title = english
      ? "Poll publication paused"
      : "Pubblicazione dei sondaggi sospesa";
    const html = underConstruction
      ? constructionPage(english)
      : `<!doctype html><html lang="${english ? "en" : "it"}"><meta charset="utf-8"><meta name="robots" content="noindex"><title>${title}</title><main><h1>${title}</h1></main></html>`;
    return new NextResponse(html, {
      status: 503,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store, max-age=0",
        ...(paused && { "X-Robots-Tag": "noindex, nofollow" }),
      },
    });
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
