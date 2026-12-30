import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { assertNotDemo } from "./demo-guard";

async function requirePlatform(db: SupabaseClient<Database>, userId: string) {
  const { data, error } = await db.rpc("is_platform_admin", { _uid: userId });
  if (error || !data) throw new Error("Platform team access only");
}

export const getTenantDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string }) =>
    z.object({ restaurantId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await requirePlatform(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [branches, tables, staff] = await Promise.all([
      supabaseAdmin
        .from("branches")
        .select("id,name,address")
        .eq("restaurant_id", data.restaurantId)
        .order("created_at"),
      supabaseAdmin
        .from("restaurant_tables")
        .select("branch_id,is_service_station")
        .eq("restaurant_id", data.restaurantId),
      supabaseAdmin
        .from("staff_users")
        .select("id,user_id,email,role,branch_id")
        .eq("restaurant_id", data.restaurantId)
        .order("created_at"),
    ]);
    const failure = branches.error ?? tables.error ?? staff.error;
    if (failure) throw new Error(failure.message);

    const userIds = [...new Set((staff.data ?? []).map((row) => row.user_id))];
    const accounts = new Map(
      await Promise.all(
        userIds.map(async (id) => {
          const { data: found } = await supabaseAdmin.auth.admin.getUserById(id);
          return [
            id,
            { email: found.user?.email ?? null, verified: !!found.user?.email_confirmed_at },
          ] as const;
        }),
      ),
    );

    return {
      branches: (branches.data ?? []).map((branch) => ({
        ...branch,
        tables: (tables.data ?? []).filter(
          (t) => t.branch_id === branch.id && !t.is_service_station,
        ).length,
      })),
      staff: (staff.data ?? []).map((row) => ({
        id: row.id,
        role: row.role,
        branchId: row.branch_id,
        email: accounts.get(row.user_id)?.email ?? row.email,
        verified: accounts.get(row.user_id)?.verified ?? false,
      })),
    };
  });

/** Adds or renames a branch and can add tables. Existing tables and their QR codes are never touched. */
export const saveTenantBranch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator(
    (d: {
      restaurantId: string;
      branchId: string | null;
      name: string;
      address: string;
      addTables: number;
    }) =>
      z
        .object({
          restaurantId: z.string().uuid(),
          branchId: z.string().uuid().nullable(),
          name: z.string().trim().min(1, "Branch name is required").max(120),
          address: z.string().trim().max(300),
          addTables: z.number().int().min(0).max(50),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    await requirePlatform(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [restaurant, branches, tables] = await Promise.all([
      supabaseAdmin
        .from("restaurants")
        .select("max_branches,max_tables")
        .eq("id", data.restaurantId)
        .single(),
      supabaseAdmin.from("branches").select("id").eq("restaurant_id", data.restaurantId),
      supabaseAdmin
        .from("restaurant_tables")
        .select("branch_id,table_number,is_service_station")
        .eq("restaurant_id", data.restaurantId),
    ]);
    const failure = restaurant.error ?? branches.error ?? tables.error;
    if (failure || !restaurant.data) throw new Error(failure?.message ?? "Restaurant not found");

    if (data.branchId && !(branches.data ?? []).some((b) => b.id === data.branchId))
      throw new Error("Branch not found");
    if (!data.branchId && (branches.data ?? []).length >= restaurant.data.max_branches) {
      throw new Error("Branch limit reached. Raise it in Plan limits first.");
    }
    const real = (tables.data ?? []).filter((t) => !t.is_service_station);
    if (data.addTables > 0 && real.length + data.addTables > restaurant.data.max_tables) {
      throw new Error("Table limit reached. Raise it in Plan limits first.");
    }

    const values = { name: data.name, address: data.address || null };
    let branchId = data.branchId;
    if (branchId) {
      const { error } = await supabaseAdmin
        .from("branches")
        .update(values)
        .eq("id", branchId)
        .eq("restaurant_id", data.restaurantId);
      if (error) throw new Error(error.message);
    } else {
      const { data: created, error } = await supabaseAdmin
        .from("branches")
        .insert({ ...values, restaurant_id: data.restaurantId })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      branchId = created.id;
    }

    if (data.addTables > 0) {
      const highest = real
        .filter((t) => t.branch_id === branchId)
        .reduce((max, t) => Math.max(max, Number(t.table_number) || 0), 0);
      const { error } = await supabaseAdmin.from("restaurant_tables").insert(
        Array.from({ length: data.addTables }, (_, i) => ({
          restaurant_id: data.restaurantId,
          branch_id: branchId!,
          table_number: String(highest + i + 1),
        })),
      );
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

/** Makes someone an owner. An existing account keeps its own password. */
export const addTenantOwner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; email: string; password: string }) =>
    z
      .object({
        restaurantId: z.string().uuid(),
        email: z.string().trim().toLowerCase().email("Enter a valid email").max(255),
        password: z.string().max(72),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await requirePlatform(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: restaurant, error: restaurantError } = await supabaseAdmin
      .from("restaurants")
      .select("is_demo")
      .eq("id", data.restaurantId)
      .single();
    if (restaurantError) throw new Error(restaurantError.message);
    if (restaurant.is_demo) throw new Error("The demo restaurant can't have a real owner");

    let userId: string | null = null;
    for (let page = 1; !userId; page += 1) {
      const { data: list, error } = await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage: 1000,
      });
      if (error) throw new Error(error.message);
      const found = list.users.find((u) => u.email?.toLowerCase() === data.email);
      if (found && !found.email_confirmed_at) {
        throw new Error("This email has an account that isn't confirmed. Ask them to confirm their email, then try again.");
      }
      userId = found?.id ?? null;
      if (list.users.length < 1000) break;
    }

    const existingAccount = !!userId;
    if (userId) {
      const { data: isDemo, error } = await supabaseAdmin.rpc("is_demo_account", { _uid: userId });
      if (error || isDemo !== false) throw new Error("A demo account can't own a restaurant");
    } else {
      if (data.password.length < 8)
        throw new Error("This is a new account. Set a password of at least 8 characters.");
      const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
        email: data.email,
        password: data.password,
        email_confirm: true,
      });
      if (error || !created.user) throw new Error(error?.message ?? "Could not create the account");
      userId = created.user.id;
    }

    const { error } = await supabaseAdmin
      .from("staff_users")
      .upsert(
        { user_id: userId, restaurant_id: data.restaurantId, role: "owner", email: data.email },
        { onConflict: "user_id,restaurant_id,role", ignoreDuplicates: true },
      );
    if (error) throw new Error(error.message);
    return { existingAccount };
  });
