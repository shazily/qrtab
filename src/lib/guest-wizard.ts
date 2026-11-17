export const WIZARD_STEPS = ["party", "appetite", "diet", "allergies"] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];
export type GuestWizard = { enabled: boolean; title: string; subtitle: string; steps: WizardStep[] };

export const DEFAULT_WIZARD: GuestWizard = {
  enabled: true,
  title: "Let us help you choose",
  subtitle: "A few quick questions — or skip and browse the menu yourself.",
  steps: [...WIZARD_STEPS],
};

/** Coerces stored/submitted settings into a safe shape; unknown steps are dropped. */
export function normalizeWizard(v: unknown): GuestWizard {
  const o = (v && typeof v === "object" ? v : {}) as { enabled?: unknown; title?: unknown; subtitle?: unknown; steps?: unknown };
  const steps = Array.isArray(o.steps) ? WIZARD_STEPS.filter((s) => (o.steps as unknown[]).includes(s)) : [...WIZARD_STEPS];
  const text = (x: unknown, d: string) => (typeof x === "string" && x.trim() ? x.trim().slice(0, 120) : d);
  return {
    enabled: o.enabled !== false && steps.length > 0,
    title: text(o.title, DEFAULT_WIZARD.title),
    subtitle: text(o.subtitle, DEFAULT_WIZARD.subtitle),
    steps,
  };
}
