import { z } from "zod";
import { adminAccess, adminClient, adminSameOrigin } from "@/lib/admin-auth";
import {
  activatePublication,
  preparePublication,
  readStoredPublication,
  publicationIdSchema,
} from "@/lib/site-publication";
import {
  pauseClock,
  previewWindows,
  publicationPaused,
} from "@/lib/publication-policy.mjs";
import windows from "../../../../../../data/it/publication-pauses.json";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };
const inputSchema = z.strictObject({
  action: z.enum(["validate", "publish", "rollback"]),
  publicationId: publicationIdSchema.optional(),
  expected: publicationIdSchema.nullable().optional(),
});

export async function POST(request: Request) {
  if (!adminSameOrigin(request))
    return new Response(null, { status: 403, headers });
  const client = await adminClient();
  if (!client || (await adminAccess(client)) !== "allowed")
    return new Response(null, { status: 403, headers });
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ status: "invalid" }, { status: 400, headers });
  const { action, publicationId, expected } = parsed.data;
  try {
    if (action === "validate") {
      const current = await readStoredPublication();
      const { manifest } = await preparePublication();
      return Response.json(
        { manifest, expected: current?.manifest.publicationId ?? null },
        { headers },
      );
    }
    const paused = publicationPaused(
      previewWindows(windows, process.env),
      process.env.ELECTIONOPEN_PAUSE_PUBLIC === "1",
      pauseClock(process.env),
    );
    if (paused || publicationId === undefined || expected === undefined) {
      return Response.json(
        { status: "publication-blocked" },
        { status: 409, headers },
      );
    }
    const prepared =
      action === "rollback"
        ? await readStoredPublication(publicationId)
        : await preparePublication();
    if (!prepared || prepared.manifest.publicationId !== publicationId) {
      return Response.json(
        { status: "candidate-changed" },
        { status: 409, headers },
      );
    }
    const activated = await activatePublication(expected, prepared);
    return Response.json(
      { status: activated ? "active" : "pointer-changed", publicationId },
      { status: activated ? 200 : 409, headers },
    );
  } catch (error) {
    console.error("Dataset publication validation failed", error);
    return Response.json(
      { status: "validation-error" },
      { status: 503, headers },
    );
  }
}
