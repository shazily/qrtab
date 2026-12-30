import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { upgradeRequestSchema } from "./ordering-upgrade";
import { assertNotDemo } from "./demo-guard";

export const getOrderingMode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { restaurantId: string }) => ({ restaurantId: upgradeRequestSchema.shape.restaurantId.parse(data.restaurantId) }))
  .handler(async ({ data, context }) => {
    const { data: manager, error: roleError } = await context.supabase.rpc("has_restaurant_role", { _uid: context.userId, _restaurant_id: data.restaurantId, _role: "manager" });
    if (roleError || !manager) throw new Error("Manager access required");
    const [restaurant, request, profile] = await Promise.all([
      context.supabase.from("restaurants").select("is_demo").eq("id", data.restaurantId).single(),
      context.supabase.from("upgrade_requests").select("id,status,contact_name,phone_e164,table_count,notes").eq("restaurant_id", data.restaurantId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      context.supabase.from("profiles").select("full_name").eq("id", context.userId).maybeSingle(),
    ]);
    if (restaurant.error || request.error) throw new Error("Unable to load ordering mode");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: orderingEnabled, error: orderingError } = await supabaseAdmin.rpc("has_feature", {
      _restaurant_id: data.restaurantId,
      _feature_key: "table_ordering",
    });
    if (orderingError) throw new Error("Unable to load ordering mode");
    return { orderingEnabled, isDemo: restaurant.data.is_demo, request: request.data, contactName: profile.data?.full_name ?? "" };
  });

export const requestOrderingUpgrade = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((data: { restaurantId: string; contactName: string; phone: string; tableCount: number; notes?: string }) => upgradeRequestSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: manager, error: roleError } = await context.supabase.rpc("has_restaurant_role", { _uid: context.userId, _restaurant_id: data.restaurantId, _role: "manager" });
    if (roleError || !manager) throw new Error("Manager access required");
    const db = context.supabase;
    const values = { contact_name: data.contactName, phone_e164: data.phone, table_count: data.tableCount, notes: data.notes || null };
    const { data: open, error: readError } = await db.from("upgrade_requests").select("id").eq("restaurant_id", data.restaurantId).in("status", ["new", "contacted"]).maybeSingle();
    if (readError) throw readError;
    if (open) {
      const { data: saved, error } = await db.from("upgrade_requests").update(values).eq("id", open.id).select("id,status").single();
      if (error) throw error;
      return saved;
    }
    const { data: saved, error } = await db.from("upgrade_requests").insert({ ...values, restaurant_id: data.restaurantId, requested_by_user_id: context.userId }).select("id,status").single();
    if (error?.code === "23505") {
      const { data: winner, error: winnerError } = await db.from("upgrade_requests").select("id,status").eq("restaurant_id", data.restaurantId).in("status", ["new", "contacted"]).single();
      if (winnerError) throw winnerError;
      const { error: updateError } = await db.from("upgrade_requests").update(values).eq("id", winner.id);
      if (updateError) throw updateError;
      return winner;
    }
    if (error) throw error;
    // One email per new request; edits to an open request stay silent.
    const { notifyOwner } = await import("@lovable.dev/email-js");
    const { data: restaurant } = await db.from("restaurants").select("name").eq("id", data.restaurantId).maybeSingle();
    await notifyOwner(
      { subject: "New full-service ordering request", text: `Restaurant: ${restaurant?.name ?? data.restaurantId}\nContact: ${data.contactName}\nPhone: ${data.phone}\nTables: ${data.tableCount}\n\n${data.notes || "No note"}\n\nReview it in Platform admin, Ordering access.` },
      { apiKey: process.env["LOVABLE_API_KEY"], idempotencyKey: `upgrade-${saved.id}` },
    );
    return saved;
  });