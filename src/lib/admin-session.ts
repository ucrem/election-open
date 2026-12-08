export function adminConnection() {
  if (process.env.VERCEL_ENV === "preview") return null;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !URL.canParse(url)) return null;
  const parsed = new URL(url);
  if (
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname !== "/" ||
    !(
      parsed.protocol === "https:" ||
      (parsed.protocol === "http:" && isLoopback(parsed.hostname))
    )
  )
    return null;
  return { url, key };
}

function isLoopback(hostname: string) {
  return ["127.0.0.1", "localhost", "[::1]"].includes(hostname);
}

export function runsWithDatabase() {
  return (
    process.env.VERCEL_ENV !== "preview" &&
    (process.env.ELECTIONOPEN_RUNTIME === "1" ||
      (process.env.VERCEL_ENV === "production" &&
        process.env.ELECTIONOPEN_BUILD_STATIC !== "1"))
  );
}

export function databaseSecret() {
  return (
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

export const adminCookieOptions = {
  path: "/admin",
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
};

export function localAdminEnvironment(url: string) {
  const { protocol, hostname } = new URL(url);
  return (
    process.env.NODE_ENV === "development" &&
    process.env.VERCEL !== "1" &&
    protocol === "http:" &&
    isLoopback(hostname)
  );
}

export function localAdminPasswordOnly(url: string) {
  return (
    process.env.ELECTIONOPEN_LOCAL_PASSWORD_ONLY === "1" &&
    localAdminEnvironment(url)
  );
}
