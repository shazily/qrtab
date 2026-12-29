import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { assertNotDemo } from "./demo-guard";

const DAY_MS = 24 * 60 * 60 * 1000;
const DUBAI_OFFSET_MS = 4 * 60 * 60 * 1000;

async function requirePlatform(db: SupabaseClient<Database>, userId: string) {
  const { data, error } = await db.rpc("is_platform_admin", { _uid: userId });
  if (error || !data) throw new Error("Platform team access only");
}

// 00:00 UTC is 04:00 in Asia/Dubai, which has no daylight-saving changes.
function trialEndsAt() {
  const fourteenDaysFromNow = new Date(Date.now() + 14 * DAY_MS + DUBAI_OFFSET_MS);
  return new Date(Date.UTC(
    fourteenDaysFromNow.getUTCFullYear(),
    fourteenDaysFromNow.getUTCMonth(),
    fourteenDaysFromNow.getUTCDate(),
  )).toISOString();
}

function paidEndsAt(paidUntil: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(paidUntil);
  if (!match) throw new Error("Choose a valid paid-until date");
  const year = Number(match[1] ?? "");
  const month = Number(match[2] ?? "");
  const day = Number(match[3] ?? "");
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error("Choose a valid paid-until date");
  }
  return new Date(date.getTime() + DAY_MS).toISOString();
}

export const listOrderingAccess = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePlatform(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("feature_grants")
      .select("id,restaurant_id,feature_key,source,starts_at,ends_at,revoked_at")
      .eq("feature_key", "table_ordering")
      .order("starts_at", { ascending: false });
    if (error) throw error;
    return data ?? [];
  });

export const startOrderingTrial = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((data: { restaurantId: string }) => z.object({ restaurantId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await requirePlatform(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: previous, error: lookupError } = await supabaseAdmin.from("feature_grants")
      .select("id")
      .eq("restaurant_id", data.restaurantId)
      .eq("feature_key", "table_ordering")
      .eq("source", "trial")
      .limit(1);
    if (lookupError) throw lookupError;
    if ((previous ?? []).length > 0) throw new Error("This restaurant has already used its trial");
    const { error } = await supabaseAdmin.from("feature_grants").insert({
      restaurant_id: data.restaurantId,
      feature_key: "table_ordering",
      source: "trial",
      ends_at: trialEndsAt(),
    });
    if (error?.code === "23505") throw new Error("This restaurant has already used its trial");
    if (error) throw error;
    return { ok: true };
  });

export const setPaidOrderingAccess = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((data: { restaurantId: string; paidUntil: string }) => z.object({
    restaurantId: z.string().uuid(),
    paidUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }).parse(data))
  .handler(async ({ data, context }) => {
    await requirePlatform(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: grant, error: insertError } = await supabaseAdmin.from("feature_grants").insert({
      restaurant_id: data.restaurantId,
      feature_key: "table_ordering",
      source: "paid",
      ends_at: paidEndsAt(data.paidUntil),
    }).select("id").single();
    if (insertError) throw insertError;
    const { error: revokeError } = await supabaseAdmin.from("feature_grants")
      .update({ revoked_at: new Date().toISOString() })
      .eq("restaurant_id", data.restaurantId)
      .eq("feature_key", "table_ordering")
      .in("source", ["paid", "comp"])
      .neq("id", grant.id)
      .is("revoked_at", null);
    if (revokeError) throw revokeError;
    return { ok: true };
  });

export const revokeOrderingAccess = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((data: { restaurantId: string }) => z.object({ restaurantId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await requirePlatform(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("feature_grants")
      .update({ revoked_at: new Date().toISOString() })
      .eq("restaurant_id", data.restaurantId)
      .eq("feature_key", "table_ordering")
      .is("revoked_at", null);
    if (error) throw error;
    return { ok: true };
  });
export const listOrderingUpgradeRequests = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePlatform(context.supabase, context.userId);
    const { data, error } = await context.supabase.from("upgrade_requests").select("id,restaurant_id,contact_name,phone_e164,table_count,notes,status,created_at,restaurants(name)").order("created_at", { ascending: false }).limit(200);
    if (error) throw error;
    return data;
  });
export const updateOrderingUpgradeStatus = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((data: { requestId: string; status: "contacted" | "declined" | "activated" }) => z.object({ requestId: z.string().uuid(), status: z.enum(["contacted", "declined", "activated"]) }).parse(data))
  .handler(async ({ data, context }) => {
    await requirePlatform(context.supabase, context.userId);
    if (data.status === "activated") {
      const { data: request, error } = await context.supabase.from("upgrade_requests").select("restaurant_id").eq("id", data.requestId).single();
      if (error) throw error;
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: enabled, error: featureError } = await supabaseAdmin.rpc("has_feature", {
        _restaurant_id: request.restaurant_id,
        _feature_key: "table_ordering",
      });
      if (featureError || enabled !== true) throw new Error("Enable ordering before marking the request activated");
    }
    const { error } = await context.supabase.from("upgrade_requests").update({ status: data.status }).eq("id", data.requestId);
    if (error) throw error;
    return { ok: true };
  });