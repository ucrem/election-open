export function adminConnection() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !URL.canParse(url)) return null;

  return { url, key };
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
    ["127.0.0.1", "localhost", "[::1]"].includes(hostname)
  );
}

export function localAdminPasswordOnly(url: string) {
  return (
    process.env.ELECTIONOPEN_LOCAL_PASSWORD_ONLY === "1" &&
    localAdminEnvironment(url)
  );
}
