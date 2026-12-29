import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { cleanAllergens } from "./allergens";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertNotDemo } from "./demo-guard";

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
    .in("role", ["manager", "owner"])
    .limit(1)
    .maybeSingle();
  if (!data) throw new Error("Only a manager can change this restaurant's menu");
}

export const getMenuBuilder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const rid = data.restaurantId;
    const [{ data: categories }, { data: items }, { data: variants }, { data: pairings }, { data: specials }] =
      await Promise.all([
        supabase.from("menu_categories").select("*").eq("restaurant_id", rid).order("sort_order"),
        supabase.from("menu_items").select("*").eq("restaurant_id", rid).order("sort_order"),
        supabase.from("menu_item_variants").select("*").eq("restaurant_id", rid).order("sort_order"),
        supabase.from("pairing_rules").select("*").eq("restaurant_id", rid).order("created_at"),
        supabase.from("daily_specials").select("*").eq("restaurant_id", rid),
      ]);
    return {
      categories: (categories ?? []) as unknown as Record<string, string>[],
      items: (items ?? []) as unknown as Record<string, string>[],
      variants: (variants ?? []) as unknown as Record<string, string>[],
      pairings: (pairings ?? []) as unknown as Record<string, string>[],
      specials: (specials ?? []) as unknown as Record<string, string>[],
    };
  });

export const saveCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; id?: string; name: string; icon?: string; sortOrder?: number }) => {
    if (!d.name?.trim()) throw new Error("Category name is required");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const row = {
      restaurant_id: data.restaurantId,
      name: data.name.trim(),
      icon: data.icon || null,
      sort_order: data.sortOrder ?? 0,
    };
    const { error } = data.id
      ? await supabase.from("menu_categories").update(row).eq("id", data.id).eq("restaurant_id", data.restaurantId)
      : await supabase.from("menu_categories").insert(row);
    if (error) throw error;
    return { ok: true };
  });

export const deleteCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; id: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { error } = await supabase
      .from("menu_categories")
      .delete()
      .eq("id", data.id)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });

export const saveItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator(
    (d: {
      restaurantId: string;
      id?: string;
      categoryId: string | null;
      name: string;
      basePrice: number;
      notes?: string;
      groupTag?: string;
      isSpicy: boolean;
      isVeg: boolean;
      isPopular: boolean;
      isActive: boolean;
      dayTags: string[];
      imageUrl?: string;
      ingredients?: string;
      preparation?: string;
      allergens?: string[];
    }) => {
      if (!d.name?.trim()) throw new Error("Item name is required");
      return d;
    },
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const row = {
      restaurant_id: data.restaurantId,
      category_id: data.categoryId,
      name: data.name.trim(),
      base_price: data.basePrice || 0,
      notes: data.notes || null,
      group_tag: data.groupTag || null,
      is_spicy: data.isSpicy,
      is_veg: data.isVeg,
      is_popular: data.isPopular,
      is_active: data.isActive,
      day_tags: data.dayTags ?? [],
      image_url: data.imageUrl?.trim() || null,
      ingredients: data.ingredients?.trim() || null,
      preparation: data.preparation?.trim() || null,
      // Only the dish details form sends allergens; other edits leave them untouched.
      ...(data.allergens ? { allergens: cleanAllergens(data.allergens) } : {}),
    };
    const { error } = data.id
      ? await supabase.from("menu_items").update(row).eq("id", data.id).eq("restaurant_id", data.restaurantId)
      : await supabase.from("menu_items").insert(row);
    if (error) throw error;
    return { ok: true };
  });

export const deleteItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; id: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { error } = await supabase
      .from("menu_items")
      .update({ is_active: false })
      .eq("id", data.id)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });

/** One-tap stock status. Separate from hiding: a sold-out dish stays on the menu, marked unavailable. */
export const setItemAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d) => z.object({ restaurantId: z.string().uuid(), id: z.string().uuid(), available: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { data: row, error } = await supabase
      .from("menu_items")
      .update({ is_available: data.available })
      .eq("id", data.id)
      .eq("restaurant_id", data.restaurantId)
      .eq("is_active", true)
      .select("name, is_available")
      .maybeSingle();
    if (error) throw error;
    if (!row) throw new Error("Dish not found on this restaurant's menu");
    return { name: row.name as string, available: row.is_available === true };
  });

export const saveVariant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; menuItemId: string; variantName: string; price: number }) => {
    if (!d.variantName?.trim()) throw new Error("Variant name is required");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { error } = await supabase.from("menu_item_variants").insert({
      restaurant_id: data.restaurantId,
      menu_item_id: data.menuItemId,
      variant_name: data.variantName.trim(),
      price: data.price || 0,
    });
    if (error) throw error;
    return { ok: true };
  });

export const deleteVariant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; id: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { error } = await supabase
      .from("menu_item_variants")
      .delete()
      .eq("id", data.id)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });

export const savePairing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; sourceGroup: string; targetGroup: string; reason: string }) => {
    if (!d.sourceGroup?.trim() || !d.targetGroup?.trim()) throw new Error("Both groups are required");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { error } = await supabase.from("pairing_rules").insert({
      restaurant_id: data.restaurantId,
      source_group: data.sourceGroup.trim(),
      target_group: data.targetGroup.trim(),
      reason: data.reason ?? "",
    });
    if (error) throw error;
    return { ok: true };
  });

export const deletePairing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; id: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { error } = await supabase
      .from("pairing_rules")
      .delete()
      .eq("id", data.id)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });

export const setSpecial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; dayOfWeek: number; menuItemId: string; add: boolean }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    if (data.add) {
      const { error } = await supabase.from("daily_specials").insert({
        restaurant_id: data.restaurantId,
        day_of_week: data.dayOfWeek,
        menu_item_id: data.menuItemId,
      });
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from("daily_specials")
        .delete()
        .eq("restaurant_id", data.restaurantId)
        .eq("day_of_week", data.dayOfWeek)
        .eq("menu_item_id", data.menuItemId);
      if (error) throw error;
    }
    return { ok: true };
  });

export const inviteStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator(
    (d: {
      restaurantId: string;
      email: string;
      password: string;
      role: "manager" | "waiter" | "kitchen" | "cashier";
      branchId: string | null;
    }) =>
      // Checked at runtime: an owner role can never be handed out through an invite.
      z.object({
        restaurantId: z.string().uuid(),
        email: z.string().trim().email("Email is required").max(255),
        password: z.string().min(8, "Password must be at least 8 characters").max(72),
        role: z.enum(["manager", "waiter", "kitchen", "cashier"]),
        branchId: z.string().uuid().nullable(),
      }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    // Check before creating any login so a refused role never leaves an orphan account behind.
    const { data: canAssign } = await supabase.rpc("can_assign_role", { _uid: userId, _restaurant_id: data.restaurantId, _role: data.role });
    if (!canAssign) throw new Error("Only the restaurant owner can give owner or manager roles");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.trim().toLowerCase();

    let newUserId: string | null = null;
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: data.password,
      email_confirm: true,
    });
    if (created?.user) newUserId = created.user.id;
    if (!newUserId) {
      // Existing account: only the staff row below is added. Its password, email and metadata are never touched.
      const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const found = list?.users?.find((u) => u.email?.toLowerCase() === email);
      if (!found) throw createError ?? new Error("Could not create this staff login");
      newUserId = found.id;
    }

    const { error } = await supabase.from("staff_users").insert({
      user_id: newUserId,
      restaurant_id: data.restaurantId,
      branch_id: data.branchId,
      role: data.role,
      email,
    });
    if (error) throw error;
    return { ok: true };
  });

export const removeStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; id: string }) =>
    z.object({ restaurantId: z.string().uuid(), id: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { data: row } = await supabase
      .from("staff_users")
      .select("id, role")
      .eq("id", data.id)
      .eq("restaurant_id", data.restaurantId)
      .maybeSingle();
    if (!row) throw new Error("This staff member was not found");
    // Managers may only remove waiter, kitchen and cashier roles; owners and managers need an owner.
    const { data: canRemove } = await supabase.rpc("can_assign_role", { _uid: userId, _restaurant_id: data.restaurantId, _role: row.role });
    if (!canRemove) throw new Error("Only the restaurant owner can remove an owner or manager");
    if (row.role === "owner") {
      const { count } = await supabase
        .from("staff_users")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", data.restaurantId)
        .eq("role", "owner");
      // The database refuses this too; checking here gives a clear message.
      if ((count ?? 0) <= 1) throw new Error("A restaurant must keep at least one owner");
    }
    const { error } = await supabase
      .from("staff_users")
      .delete()
      .eq("id", data.id)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });
