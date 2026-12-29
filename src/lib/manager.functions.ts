import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertNotDemo } from "./demo-guard";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function assertManager(supabase: any, userId: string, restaurantId: string) {
  const { data } = await supabase.rpc("has_restaurant_role", { _uid: userId, _restaurant_id: restaurantId, _role: "manager" });
  if (!data) throw new Error("Only the restaurant manager can do this");
}

export const getBookings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string }) => z.object({ restaurantId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: isStaff } = await context.supabase.rpc("is_restaurant_staff", { _uid: context.userId, _restaurant_id: data.restaurantId });
    if (!isStaff) throw new Error("You don't have access to this restaurant");
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    const { data: rows, error } = await context.supabase
      .from("bookings")
      .select("*, branches(name)")
      .eq("restaurant_id", data.restaurantId)
      .gte("booking_at", new Date(since.getTime() - 86400000).toISOString())
      .order("booking_at");
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

const bookingSchema = z.object({
  restaurantId: z.string().uuid(),
  id: z.string().uuid().optional(),
  branchId: z.string().uuid().nullable().optional(),
  guestName: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40).nullable().optional(),
  partySize: z.number().int().min(1).max(500),
  bookingAt: z.string().min(1),
  tablesNote: z.string().trim().max(200).nullable().optional(),
  kind: z.enum(["reservation", "large_group", "event"]),
  notes: z.string().trim().max(1000).nullable().optional(),
  status: z.enum(["expected", "arrived", "seated", "no_show", "cancelled"]).optional(),
});

export const saveBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: z.input<typeof bookingSchema>) => bookingSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertManager(context.supabase, context.userId, data.restaurantId);
    const row = {
      restaurant_id: data.restaurantId,
      branch_id: data.branchId ?? null,
      guest_name: data.guestName,
      phone: data.phone || null,
      party_size: data.partySize,
      booking_at: new Date(data.bookingAt).toISOString(),
      tables_note: data.tablesNote || null,
      kind: data.kind,
      notes: data.notes || null,
      status: data.status ?? "expected",
    };
    const q = data.id
      ? context.supabase.from("bookings").update(row).eq("id", data.id).eq("restaurant_id", data.restaurantId)
      : context.supabase.from("bookings").insert({ ...row, created_by: context.userId });
    const { error } = await q;
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setBookingStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; id: string; status: string }) =>
    z.object({ restaurantId: z.string().uuid(), id: z.string().uuid(), status: z.enum(["expected", "arrived", "seated", "no_show", "cancelled"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertManager(context.supabase, context.userId, data.restaurantId);
    const { error } = await context.supabase.from("bookings").update({ status: data.status }).eq("id", data.id).eq("restaurant_id", data.restaurantId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getCateringEvents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string }) => z.object({ restaurantId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertManager(context.supabase, context.userId, data.restaurantId);
    const { data: rows, error } = await context.supabase
      .from("catering_events")
      .select("*")
      .eq("restaurant_id", data.restaurantId)
      .order("event_at");
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

const eventSchema = z.object({
  restaurantId: z.string().uuid(),
  id: z.string().uuid().optional(),
  clientName: z.string().trim().min(1).max(160),
  phone: z.string().trim().max(40).nullable().optional(),
  eventAt: z.string().min(1),
  guests: z.number().int().min(1).max(5000),
  venue: z.enum(["in_house", "off_site"]),
  venueAddress: z.string().trim().max(300).nullable().optional(),
  menuNotes: z.string().trim().max(2000).nullable().optional(),
  estimatedValue: z.number().min(0),
  deposit: z.number().min(0),
  checklist: z.array(z.object({ label: z.string().max(200), done: z.boolean() })).max(50),
  status: z.enum(["enquiry", "confirmed", "in_prep", "done", "cancelled"]),
});

export const saveCateringEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: z.input<typeof eventSchema>) => eventSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertManager(context.supabase, context.userId, data.restaurantId);
    const row = {
      restaurant_id: data.restaurantId,
      client_name: data.clientName,
      phone: data.phone || null,
      event_at: new Date(data.eventAt).toISOString(),
      guests: data.guests,
      venue: data.venue,
      venue_address: data.venueAddress || null,
      menu_notes: data.menuNotes || null,
      estimated_value: data.estimatedValue,
      deposit: data.deposit,
      checklist: data.checklist,
      status: data.status,
    };
    const q = data.id
      ? context.supabase.from("catering_events").update(row).eq("id", data.id).eq("restaurant_id", data.restaurantId)
      : context.supabase.from("catering_events").insert({ ...row, created_by: context.userId });
    const { error } = await q;
    if (error) throw new Error(error.message);
    return { ok: true };
  });
