import { z } from "zod";
import { adminAccess, adminClient, adminSameOrigin } from "@/lib/admin-auth";
import {
  activatePublication,
  preparePublication,
  readStoredPublication,
  saveCoalitionReview,
  publicationIdSchema,
} from "@/lib/site-publication";
import {
  pauseClock,
  previewWindows,
  publicationPaused,
} from "@/lib/publication-policy.mjs";
import { coalitionReviewSchema } from "@/lib/coalition-composition";
import windows from "../../../../../../data/it/publication-pauses.json";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };
const inputSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("validate") }),
  z.strictObject({
    action: z.enum(["publish", "rollback"]),
    publicationId: publicationIdSchema,
    expected: publicationIdSchema.nullable(),
  }),
  coalitionReviewSchema.extend({
    action: z.literal("review-coalition"),
    ballotHash: publicationIdSchema,
  }),
]);

export async function POST(request: Request) {
  if (!adminSameOrigin(request))
    return new Response(null, { status: 403, headers });
  const client = await adminClient();
  if (!client || (await adminAccess(client)) !== "allowed")
    return new Response(null, { status: 403, headers });
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ status: "invalid" }, { status: 400, headers });
  const { action } = parsed.data;
  try {
    if (action === "review-coalition") {
      const saved = await saveCoalitionReview(parsed.data);
      return Response.json(
        { status: saved ? "review-saved" : "coalition-ballot-changed" },
        { status: saved ? 200 : 409, headers },
      );
    }
    if (action === "validate") {
      const current = await readStoredPublication();
      const { manifest, coalitionPolls } = await preparePublication();
      const active = current?.manifest;
      return Response.json(
        {
          manifest,
          coalitionPolls,
          active: active
            ? {
                publicationId: active.publicationId,
                latestPollPublishedAt: active.latestPollPublishedAt,
              }
            : null,
          expected: active?.publicationId ?? null,
        },
        { headers },
      );
    }
    const paused = publicationPaused(
      previewWindows(windows, process.env),
      process.env.ELECTIONOPEN_PAUSE_PUBLIC === "1",
      pauseClock(process.env),
    );
    if (paused) {
      return Response.json(
        { status: "publication-blocked" },
        { status: 409, headers },
      );
    }
    const { publicationId, expected } = parsed.data;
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
    if (
      "coalitionPolls" in prepared &&
      prepared.coalitionPolls.some(({ composition }) => !composition)
    ) {
      return Response.json(
        { status: "coalition-review-required" },
        { status: 409, headers },
      );
    }
    const activated = await activatePublication(expected, prepared);
    return Response.json(
      activated
        ? {
            status: "active",
            publicationId,
            latestPollPublishedAt: prepared.manifest.latestPollPublishedAt,
          }
        : { status: "pointer-changed", publicationId },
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
