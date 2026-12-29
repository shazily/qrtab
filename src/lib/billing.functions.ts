import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { billingSchema, defaultBilling } from "./billing";
import { assertNotDemo } from "./demo-guard";

const restaurantInput = z.object({ restaurantId: z.string().uuid() });
async function authorize(db: any, userId: string, restaurantId: string) {
  const { data, error } = await db.rpc("has_restaurant_role", { _uid: userId, _restaurant_id: restaurantId, _role: "manager" });
  if (error || !data) throw new Error("Only restaurant managers can change accounting settings");
}
export const getBillingSetup = createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(v => restaurantInput.parse(v)).handler(async ({ data, context }) => {
  await authorize(context.supabase, context.userId, data.restaurantId);
  const [settings, promos] = await Promise.all([context.supabase.from("restaurant_billing").select("*").eq("restaurant_id",data.restaurantId).maybeSingle(), context.supabase.from("restaurant_promos").select("*").eq("restaurant_id",data.restaurantId).order("code")]);
  if(settings.error || promos.error) throw new Error("Could not load accounting settings");
  return {settings: billingSchema.parse(settings.data ?? defaultBilling), promos:promos.data ?? []};
});
export const saveBillingSetup = createServerFn({method:"POST"}).middleware([requireSupabaseAuth, assertNotDemo]).inputValidator(v => restaurantInput.extend({settings:billingSchema}).parse(v)).handler(async ({data,context}) => {
  await authorize(context.supabase,context.userId,data.restaurantId);
  const {error}=await context.supabase.from("restaurant_billing").upsert({restaurant_id:data.restaurantId,...data.settings}); if(error) throw new Error(error.message); return {ok:true};
});
export const savePromo = createServerFn({method:"POST"}).middleware([requireSupabaseAuth, assertNotDemo]).inputValidator(v=>restaurantInput.extend({code:z.string().trim().min(1).max(30).regex(/^[a-zA-Z0-9_-]+$/).transform(v=>v.toUpperCase()),kind:z.enum(["percent","fixed"]),value:z.number().positive().max(10000),active:z.boolean()}).refine(v=>v.kind!=="percent" || v.value<=100,"Discount cannot exceed 100%").parse(v)).handler(async ({data,context})=>{
  await authorize(context.supabase,context.userId,data.restaurantId);
  const {restaurantId,...promo}=data; const {error}=await context.supabase.from("restaurant_promos").upsert({restaurant_id:restaurantId,...promo},{onConflict:"restaurant_id,code"}); if(error) throw new Error(error.message); return {ok:true};
});