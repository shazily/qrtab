import { createFileRoute } from "@tanstack/react-router";
import { verifyIntegrationSignature, parseVerifiedBody } from "@/lib/integration-signing";

type LinkWebhookPayload = {
  action: "confirm" | "remove";
  qrtabSlug: string;
  dufoodieSlug: string;
};

/** Signed webhook to confirm or remove a Dufoodie link on a QRtab restaurant. */
export const Route = createFileRoute("/api/integration/v1/webhooks/link")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["INTEGRATION_WEBHOOK_SECRET"];
        if (!secret) {
          return Response.json(
            { error: "Service unavailable", code: "SECRET_NOT_CONFIGURED" },
            { status: 503, headers: { "Content-Type": "application/json" } }
          );
        }

        const timestamp = request.headers.get("X-Integration-Timestamp");
        const signature = request.headers.get("X-Integration-Signature");
        const rawBody = await request.text();

        const result = verifyIntegrationSignature(secret, timestamp, signature, rawBody);
        if (!result.valid) {
          const status = result.reason === "missing_secret" ? 503 : 401;
          return Response.json(
            { error: "Unauthorized", code: result.reason.toUpperCase() },
            { status, headers: { "Content-Type": "application/json" } }
          );
        }

        const payload = parseVerifiedBody<LinkWebhookPayload>(rawBody);
        if (!payload || !payload.action || !payload.qrtabSlug || !payload.dufoodieSlug) {
          return Response.json(
            { error: "Invalid payload", code: "INVALID_PAYLOAD" },
            { status: 400, headers: { "Content-Type": "application/json" } }
          );
        }

        if (payload.action !== "confirm" && payload.action !== "remove") {
          return Response.json(
            { error: "Invalid action", code: "INVALID_ACTION" },
            { status: 400, headers: { "Content-Type": "application/json" } }
          );
        }

        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

        const { data: restaurant, error: findError } = await db
          .from("restaurants")
          .select("id, slug")
          .eq("slug", payload.qrtabSlug)
          .maybeSingle();

        if (findError || !restaurant) {
          return Response.json(
            { error: "Restaurant not found", code: "RESTAURANT_NOT_FOUND" },
            { status: 404, headers: { "Content-Type": "application/json" } }
          );
        }

        const newStatus = payload.action === "confirm" ? "verified" : "removed";
        const { error: updateError } = await db
          .from("restaurants")
          .update({
            dufoodie_slug: payload.dufoodieSlug,
            dufoodie_link_status: newStatus,
          })
          .eq("id", restaurant.id);

        if (updateError) {
          return Response.json(
            { error: "Update failed", code: "UPDATE_FAILED" },
            { status: 500, headers: { "Content-Type": "application/json" } }
          );
        }

        return Response.json({
          success: true,
          slug: restaurant.slug,
          dufoodieSlug: payload.dufoodieSlug,
          status: newStatus,
        }, {
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
