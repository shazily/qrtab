import { createServerFn } from "@tanstack/react-start";

const ROLES = ["manager", "waiter", "kitchen", "cashier"] as const;
type DemoRole = (typeof ROLES)[number];

/**
 * Public demo: signs a visitor into a shared demo staff account for the demo restaurant.
 * Returns a one-time magic-link token hash; the browser exchanges it for a session.
 */
export const startDemoSession = createServerFn({ method: "POST" })
  .inputValidator((d: { role: DemoRole }) => {
    if (!ROLES.includes(d?.role)) throw new Error("Unknown role");
    return d;
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

    const { data: restaurant } = await db
      .from("restaurants")
      .select("id")
      .eq("is_demo", true)
      .limit(1)
      .maybeSingle();
    if (!restaurant) throw new Error("Demo restaurant not available");
    const { data: branch } = await db
      .from("branches")
      .select("id")
      .eq("restaurant_id", restaurant.id)
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (!branch) throw new Error("Demo branch not available");

    const email = `demo-${data.role}@tableqr-demo.app`;
    const names: Record<DemoRole, string> = {
      manager: "Demo Manager",
      waiter: "Demo Waiter",
      kitchen: "Demo Kitchen",
      cashier: "Demo Front Desk",
    };

    const created = await db.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { full_name: names[data.role] },
    });
    let userId = created.data.user?.id;
    if (!userId) {
      const { data: prof } = await db.from("profiles").select("id").eq("email", email).maybeSingle();
      userId = prof?.id;
    }
    if (!userId) throw new Error("Could not prepare demo account");

    const { data: existing } = await db
      .from("staff_users")
      .select("id")
      .eq("user_id", userId)
      .eq("restaurant_id", restaurant.id)
      .maybeSingle();
    if (!existing) {
      await db.from("staff_users").insert({
        user_id: userId,
        restaurant_id: restaurant.id,
        branch_id: branch.id,
        role: data.role,
        email,
      });
    }

    const { data: link, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
    if (error || !link?.properties?.hashed_token) throw new Error("Could not start demo");

    return {
      tokenHash: link.properties.hashed_token,
      restaurantId: restaurant.id as string,
      branchId: branch.id as string,
    };
  });
