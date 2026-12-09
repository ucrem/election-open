export type PublicationWindow = {
  startsAt: string;
  endsAt: string;
  source: string;
};
export function validateWindows(windows: unknown): PublicationWindow[];
export function previewWindows(
  windows: unknown,
  env: Record<string, string | undefined>,
): PublicationWindow[];
export function publicationPaused(
  windows: PublicationWindow[],
  emergency: boolean,
  now?: number,
): boolean;
export function pauseClock(env: Record<string, string | undefined>): number;
