import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertNotDemo } from "./demo-guard";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function requirePlatform(supabase: any, userId: string) {
  const { data } = await supabase.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle();
  if (!data) throw new Error("Platform team access only");
}

export const listTenants = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await requirePlatform(supabase, userId);

    const [{ data: restaurants }, { data: branches }, { data: tables }, { data: orders }] = await Promise.all([
      supabase.from("restaurants").select("*").order("created_at"),
      supabase.from("branches").select("id, restaurant_id"),
      supabase.from("restaurant_tables").select("id, restaurant_id"),
      supabase.from("orders").select("id, restaurant_id, submitted_at").not("submitted_at", "is", null),
    ]);

    return {
      restaurants: (restaurants ?? []) as {
        id: string;
        name: string;
        slug: string;
        plan: string;
        max_branches: number;
        max_tables: number;
        created_at: string;
      }[],
      branches: (branches ?? []) as { id: string; restaurant_id: string }[],
      tables: (tables ?? []) as { id: string; restaurant_id: string }[],
      orders: (orders ?? []) as { id: string; restaurant_id: string; submitted_at: string }[],
    };
  });

export const onboardRestaurant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator(
    (d: {
      name: string;
      slug: string;
      branchName: string;
      branchAddress?: string;
      tableCount: number;
      managerEmail: string;
      managerPassword: string;
      plan: string;
      maxBranches: number;
      maxTables: number;
    }) => {
      if (!d.name?.trim()) throw new Error("Restaurant name is required");
      if (!/^[a-z0-9-]+$/.test(d.slug)) throw new Error("Web address must be lowercase letters, numbers and dashes");
      if (!d.managerEmail?.includes("@")) throw new Error("A valid manager email is required");
      if ((d.managerPassword ?? "").length < 8) throw new Error("Manager password must be at least 8 characters");
      return d;
    },
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePlatform(supabase, userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: existing } = await supabaseAdmin.from("restaurants").select("id").eq("slug", data.slug).maybeSingle();
    if (existing) throw new Error("That web address is already taken");

    // Refuse an unconfirmed existing account before anything is created.
    const ownerEmail = data.managerEmail.trim().toLowerCase();
    for (let page = 1; ; page += 1) {
      const { data: list, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw new Error(error.message);
      const found = list.users.find((u) => u.email?.toLowerCase() === ownerEmail);
      if (found && !found.email_confirmed_at) {
        throw new Error("This email has an account that isn't confirmed. Ask them to confirm their email, then try again.");
      }
      if (found || list.users.length < 1000) break;
    }

    const { data: restaurant, error: rErr } = await supabaseAdmin
      .from("restaurants")
      .insert({
        name: data.name,
        slug: data.slug,
        plan: data.plan,
        max_branches: data.maxBranches,
        max_tables: data.maxTables,
      })
      .select("*")
      .single();
    if (rErr) throw rErr;

    const { data: branch, error: bErr } = await supabaseAdmin
      .from("branches")
      .insert({
        restaurant_id: restaurant.id,
        name: data.branchName || "Main branch",
        address: data.branchAddress ?? null,
      })
      .select("*")
      .single();
    if (bErr) throw bErr;

    const count = Math.max(0, Math.min(data.tableCount || 0, data.maxTables));
    if (count > 0) {
      const rows = Array.from({ length: count }, (_, i) => ({
        restaurant_id: restaurant.id,
        branch_id: branch.id,
        table_number: String(i + 1),
      }));
      const { error } = await supabaseAdmin.from("restaurant_tables").insert(rows);
      if (error) throw error;
    }

    let managerUserId: string | null = null;
    let existingAccount = false;
    const { data: created, error: uErr } = await supabaseAdmin.auth.admin.createUser({
      email: data.managerEmail,
      password: data.managerPassword,
      email_confirm: true,
    });
    if (uErr) {
      const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const found = list?.users?.find((u) => u.email?.toLowerCase() === data.managerEmail.toLowerCase());
      if (!found) throw uErr;
      managerUserId = found.id;
      existingAccount = true;
    } else {
      managerUserId = created.user?.id ?? null;
    }

    if (managerUserId) {
      const { error } = await supabaseAdmin.from("staff_users").insert({
        user_id: managerUserId,
        restaurant_id: restaurant.id,
        branch_id: branch.id,
        role: "owner",
        email: data.managerEmail,
      });
      if (error) throw error;
    }

    return { restaurantId: restaurant.id as string, branchId: branch.id as string, existingAccount };
  });

export const updatePlanLimits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; plan: string; maxBranches: number; maxTables: number }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePlatform(supabase, userId);
    const { error } = await supabase
      .from("restaurants")
      .update({ plan: data.plan, max_branches: data.maxBranches, max_tables: data.maxTables })
      .eq("id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });
