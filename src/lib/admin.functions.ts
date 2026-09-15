import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function requireManager(supabase: any, userId: string, restaurantId: string) {
  const { data: platform } = await supabase
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (platform) return;
  const { data } = await supabase
    .from("staff_users")
    .select("role")
    .eq("user_id", userId)
    .eq("restaurant_id", restaurantId)
    .eq("role", "manager")
    .maybeSingle();
  if (!data) throw new Error("Only a manager can change this restaurant's setup");
}

function newToken() {
  return (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "").slice(0, 36);
}

export const getRestaurantSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const [{ data: restaurant }, { data: branches }, { data: tables }, { data: staff }] = await Promise.all([
      supabase.from("restaurants").select("*").eq("id", data.restaurantId).maybeSingle(),
      supabase.from("branches").select("*").eq("restaurant_id", data.restaurantId).order("name"),
      supabase.from("restaurant_tables").select("*").eq("restaurant_id", data.restaurantId).order("table_number"),
      supabase.from("staff_users").select("id, role, email, branch_id").eq("restaurant_id", data.restaurantId),
    ]);
    return {
      restaurant,
      branches: (branches ?? []) as Record<string, string>[],
      tables: (tables ?? []) as Record<string, string>[],
      staff: (staff ?? []) as Record<string, string>[],
    };
  });

export const createBranch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; name: string; address?: string }) => {
    if (!d.name?.trim()) throw new Error("Branch name is required");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { data: restaurant } = await supabase
      .from("restaurants")
      .select("max_branches")
      .eq("id", data.restaurantId)
      .maybeSingle();
    const { data: existing } = await supabase.from("branches").select("id").eq("restaurant_id", data.restaurantId);
    if (restaurant && (existing ?? []).length >= restaurant.max_branches)
      throw new Error("Your plan's branch limit has been reached");
    const { error } = await supabase
      .from("branches")
      .insert({ restaurant_id: data.restaurantId, name: data.name, address: data.address ?? null });
    if (error) throw error;
    return { ok: true };
  });

export const addTables = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; branchId: string; count: number }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { data: restaurant } = await supabase
      .from("restaurants")
      .select("max_tables")
      .eq("id", data.restaurantId)
      .maybeSingle();
    const { data: existing } = await supabase
      .from("restaurant_tables")
      .select("id, table_number, branch_id")
      .eq("restaurant_id", data.restaurantId);
    const all = existing ?? [];
    const count = Math.max(1, Math.min(data.count || 1, 50));
    if (restaurant && all.length + count > restaurant.max_tables)
      throw new Error("Your plan's table limit has been reached");
    const inBranch = all.filter((t: { branch_id: string }) => t.branch_id === data.branchId);
    const highest = inBranch.reduce(
      (max: number, t: { table_number: string }) => Math.max(max, Number(t.table_number) || 0),
      0,
    );
    const rows = Array.from({ length: count }, (_, i) => ({
      restaurant_id: data.restaurantId,
      branch_id: data.branchId,
      table_number: String(highest + i + 1),
    }));
    const { error } = await supabase.from("restaurant_tables").insert(rows);
    if (error) throw error;
    return { ok: true };
  });

export const regenerateTableCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; tableId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { error } = await supabase
      .from("restaurant_tables")
      .update({ qr_token: newToken() })
      .eq("id", data.tableId)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });

export const updateBranding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      restaurantId: string;
      name: string;
      description?: string;
      primaryColor: string;
      accentColor: string;
      logoUrl?: string;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { error } = await supabase
      .from("restaurants")
      .update({
        name: data.name,
        description: data.description ?? null,
        primary_color: data.primaryColor,
        accent_color: data.accentColor,
        logo_url: data.logoUrl || null,
      })
      .eq("id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });

export const getGuestExperience = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { data: restaurant } = await supabase
      .from("restaurants")
      .select("auto_send_to_kitchen, wifi_ssid, wifi_password, loyalty_points_per_currency")
      .eq("id", data.restaurantId)
      .maybeSingle();
    const { data: offers } = await supabase
      .from("restaurant_offers")
      .select("*")
      .eq("restaurant_id", data.restaurantId)
      .order("sort_order");
    return {
      settings: {
        autoSendToKitchen: restaurant?.auto_send_to_kitchen !== false,
        wifiSsid: (restaurant?.wifi_ssid ?? "") as string,
        wifiPassword: (restaurant?.wifi_password ?? "") as string,
        loyaltyPointsPerCurrency: Number(restaurant?.loyalty_points_per_currency ?? 1),
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      offers: (offers ?? []) as any[],
    };
  });

export const saveGuestExperience = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      restaurantId: string;
      autoSendToKitchen: boolean;
      wifiSsid: string;
      wifiPassword: string;
      loyaltyPointsPerCurrency: number;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { error } = await supabase
      .from("restaurants")
      .update({
        auto_send_to_kitchen: data.autoSendToKitchen,
        wifi_ssid: data.wifiSsid || null,
        wifi_password: data.wifiPassword || null,
        loyalty_points_per_currency: data.loyaltyPointsPerCurrency || 1,
      })
      .eq("id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });

export const saveOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; id?: string; kind: string; title: string; body: string }) => {
    if (!d.title?.trim()) throw new Error("Give the offer a title");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const row = {
      restaurant_id: data.restaurantId,
      kind: data.kind,
      title: data.title.trim(),
      body: data.body ?? "",
      is_active: true,
    };
    const { error } = data.id
      ? await supabase.from("restaurant_offers").update(row).eq("id", data.id).eq("restaurant_id", data.restaurantId)
      : await supabase.from("restaurant_offers").insert(row);
    if (error) throw error;
    return { ok: true };
  });

export const deleteOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; id: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { error } = await supabase
      .from("restaurant_offers")
      .delete()
      .eq("id", data.id)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });
