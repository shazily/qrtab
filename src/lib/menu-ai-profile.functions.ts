import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertNotDemo } from "./demo-guard";
import { aiProfileSchema, allergenSettingsSchema, buildAiMenuMarkdown, normalizeAiProfile, normalizeAllergenSettings } from "./menu-ai-profile";
const identity = z.object({ restaurantId: z.string().uuid() });

export const getMenuAiSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => identity.parse(value))
  .handler(async ({ data, context }) => {
    const { requireDiscoveryManager } = await import("./menu-ai-profile.server");
    await requireDiscoveryManager(context.supabase, context.userId, data.restaurantId);
    const result = await context.supabase.from("restaurants").select("ai_profile,allergen_settings").eq("id", data.restaurantId).single();
    if (result.error) throw new Error("Couldn't load your discovery settings");
    return { profile: normalizeAiProfile(result.data.ai_profile), allergens: normalizeAllergenSettings(result.data.allergen_settings) };
  });

export const saveMenuAiSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((value: unknown) => identity.extend({ profile: aiProfileSchema, allergens: allergenSettingsSchema }).parse(value))
  .handler(async ({ data, context }) => {
    const { requireDiscoveryManager } = await import("./menu-ai-profile.server");
    await requireDiscoveryManager(context.supabase, context.userId, data.restaurantId);
    const result = await context.supabase.from("restaurants").update({ ai_profile: data.profile, allergen_settings: normalizeAllergenSettings(data.allergens) }).eq("id", data.restaurantId).select("id").single();
    if (result.error) throw new Error("Couldn't save your discovery settings");
    return { saved: true };
  });

export const previewAiMenu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => identity.extend({ profile: aiProfileSchema }).parse(value))
  .handler(async ({ data, context }) => {
    const { requireDiscoveryManager, loadAiMenu } = await import("./menu-ai-profile.server");
    await requireDiscoveryManager(context.supabase, context.userId, data.restaurantId);
    const result = await context.supabase.from("restaurants").select("slug").eq("id", data.restaurantId).single();
    if (result.error) throw new Error("Couldn't load your restaurant");
    const menu = await loadAiMenu(result.data.slug);
    if (!menu) throw new Error("Restaurant not found");
    return buildAiMenuMarkdown(menu, data.profile);
  });
