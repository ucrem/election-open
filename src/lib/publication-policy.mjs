const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/;

export function validateWindows(windows) {
  if (!Array.isArray(windows))
    throw new Error("Publication pauses must be an array");
  for (const { startsAt, endsAt, source } of windows) {
    if (
      !timestamp.test(startsAt) ||
      !timestamp.test(endsAt) ||
      !(Date.parse(startsAt) < Date.parse(endsAt)) ||
      new URL(source).protocol !== "https:"
    ) {
      throw new Error(
        "Publication pauses need an ordered window, explicit offsets and an HTTPS source",
      );
    }
  }
  return windows;
}

export function previewWindows(windows, env) {
  const simulated =
    env.VERCEL_ENV === "preview" && env.ELECTIONOPEN_PREVIEW_PAUSE_WINDOW;
  return validateWindows(simulated ? [JSON.parse(simulated)] : windows);
}

export function publicationPaused(windows, emergency, now = Date.now()) {
  return (
    emergency ||
    windows.some(
      ({ startsAt, endsAt }) =>
        Date.parse(startsAt) <= now && now < Date.parse(endsAt),
    )
  );
}

export function pauseClock(env) {
  const simulated =
    env.VERCEL_ENV === "preview" && env.ELECTIONOPEN_PREVIEW_PAUSE_CLOCK;
  if (!simulated) return Date.now();
  if (!timestamp.test(simulated) || !Number.isFinite(Date.parse(simulated))) {
    throw new Error("Invalid preview publication clock");
  }
  return Date.parse(simulated);
}
