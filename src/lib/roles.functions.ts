import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertNotDemo } from "./demo-guard";

export const ALL_ROLES = ["owner", "manager", "waiter", "kitchen", "cashier"] as const;
export type StaffRole = (typeof ALL_ROLES)[number];
const roleEnum = z.enum(ALL_ROLES);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function access(supabase: any, userId: string, restaurantId: string) {
  const [{ data: platform }, { data: rows }] = await Promise.all([
    supabase.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle(),
    supabase.from("staff_users").select("role").eq("user_id", userId).eq("restaurant_id", restaurantId),
  ]);
  const roles = ((rows ?? []) as { role: StaffRole }[]).map((r) => r.role);
  const isPlatform = !!platform;
  const isOwner = isPlatform || roles.includes("owner");
  const isManager = isOwner || roles.includes("manager");
  const assignable: StaffRole[] = isOwner ? [...ALL_ROLES] : isManager ? ["waiter", "kitchen", "cashier"] : [];
  return { roles, isPlatform, isOwner, isManager, assignable };
}

export const getMyAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string }) => z.object({ restaurantId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => access(context.supabase, context.userId, data.restaurantId));

export const listStaffAccounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string }) => z.object({ restaurantId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const me = await access(context.supabase, context.userId, data.restaurantId);
    if (!me.isManager) throw new Error("Only managers and owners can manage staff");
    const { data: rows, error } = await context.supabase
      .from("staff_users")
      .select("id, user_id, role, email, branch_id, branches(name)")
      .eq("restaurant_id", data.restaurantId)
      .order("created_at");
    if (error) throw new Error(error.message);
    return { me: { ...me, userId: context.userId }, rows: rows ?? [] };
  });

async function assertCanAssign(me: Awaited<ReturnType<typeof access>>, role: StaffRole) {
  if (!me.assignable.includes(role)) {
    throw new Error(me.isManager ? "Only the restaurant owner can give owner or manager roles" : "You can't change staff roles");
  }
}

export const createStaffLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; email: string; password: string; roles: StaffRole[]; branchId: string | null }) =>
    z.object({
      restaurantId: z.string().uuid(),
      email: z.string().trim().email().max(255),
      password: z.string().min(8).max(72),
      roles: z.array(roleEnum).min(1).max(5),
      branchId: z.string().uuid().nullable(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const me = await access(context.supabase, context.userId, data.restaurantId);
    for (const r of data.roles) await assertCanAssign(me, r);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.toLowerCase();
    let uid: string | null = null;
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({ email, password: data.password, email_confirm: true });
    if (created?.user) uid = created.user.id;
    if (!uid) {
      const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const found = list?.users?.find((u) => u.email?.toLowerCase() === email);
      if (!found) throw new Error(createError?.message ?? "Could not create this staff login");
      uid = found.id; // existing person: we only add roles, never change their password
    }
    const { error } = await context.supabase.from("staff_users").upsert(
      data.roles.map((role) => ({ user_id: uid!, restaurant_id: data.restaurantId, branch_id: data.branchId, role, email })),
      { onConflict: "user_id,restaurant_id,role", ignoreDuplicates: true },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const addStaffRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; userId: string; role: StaffRole }) =>
    z.object({ restaurantId: z.string().uuid(), userId: z.string().uuid(), role: roleEnum }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const me = await access(context.supabase, context.userId, data.restaurantId);
    await assertCanAssign(me, data.role);
    const { data: existing } = await context.supabase
      .from("staff_users").select("email, branch_id").eq("restaurant_id", data.restaurantId).eq("user_id", data.userId).limit(1).maybeSingle();
    if (!existing) throw new Error("This person isn't on your staff");
    const { error } = await context.supabase.from("staff_users").upsert(
      { user_id: data.userId, restaurant_id: data.restaurantId, role: data.role, email: existing.email, branch_id: existing.branch_id },
      { onConflict: "user_id,restaurant_id,role", ignoreDuplicates: true },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeStaffRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; id: string }) => z.object({ restaurantId: z.string().uuid(), id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const me = await access(context.supabase, context.userId, data.restaurantId);
    if (!me.isManager) throw new Error("You can't change staff roles");
    const { data: row } = await context.supabase
      .from("staff_users").select("id, user_id, role").eq("id", data.id).eq("restaurant_id", data.restaurantId).maybeSingle();
    if (!row) throw new Error("Role not found");
    await assertCanAssign(me, row.role as StaffRole);
    if (row.user_id === context.userId && (row.role === "owner" || row.role === "manager") && !me.isPlatform) {
      throw new Error("You can't remove your own owner or manager role");
    }
    if (row.role === "owner") {
      const { count } = await context.supabase.from("staff_users").select("id", { count: "exact", head: true }).eq("restaurant_id", data.restaurantId).eq("role", "owner");
      if ((count ?? 0) <= 1) throw new Error("A restaurant must keep at least one owner");
    }
    const { error } = await context.supabase.from("staff_users").delete().eq("id", data.id).eq("restaurant_id", data.restaurantId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
