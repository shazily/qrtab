import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card } from "./StaffShell";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { ALLERGENS } from "@/lib/allergens";
import { getMenuAiSettings, saveMenuAiSettings, previewAiMenu } from "@/lib/menu-ai-profile.functions";
import { aiMenuFeedUrl, type AiProfile } from "@/lib/menu-ai-profile";

export function MenuAiSettings({ restaurantId, slug }: { restaurantId: string; slug: string }) {
  const get = useServerFn(getMenuAiSettings);
  const query = useQuery({ queryKey: ["menu-ai-settings", restaurantId], queryFn: () => get({ data: { restaurantId } }) });
  if (query.isPending) return <Card><p className="text-sm text-muted-foreground">Loading menu display and discovery settings…</p></Card>;
  if (!query.data) return <Card><p className="text-sm">Couldn't load your discovery settings.</p><Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>Try again</Button></Card>;
  return <SettingsForm key={restaurantId} restaurantId={restaurantId} slug={slug} initial={query.data} />;
}
function SettingsForm({ restaurantId, slug, initial }: { restaurantId: string; slug: string; initial: Awaited<ReturnType<typeof getMenuAiSettings>> }) {
  const [profile, setProfile] = useState<AiProfile>(initial.profile);
  const [allergens, setAllergens] = useState(initial.allergens);
  const [preview, setPreview] = useState<string | null>(null);
  const qc = useQueryClient();
  const save = useServerFn(saveMenuAiSettings);
  const previewFn = useServerFn(previewAiMenu);
  const mutation = useMutation({ mutationFn: () => save({ data: { restaurantId, profile, allergens } }), onSuccess: async () => {
    await Promise.all([qc.invalidateQueries({ queryKey: ["menu-ai-settings", restaurantId] }), qc.invalidateQueries({ queryKey: ["setup", restaurantId] }), qc.invalidateQueries({ queryKey: ["restaurant-home", slug] })]);
    toast.success("Menu display and discovery profile saved");
  } });
  const previewMutation = useMutation({ mutationFn: () => previewFn({ data: { restaurantId, profile } }), onSuccess: setPreview });
  const updateQa = (index: number, field: "question" | "answer", value: string) => setProfile((p) => ({ ...p, qa: p.qa.map((q, i) => i === index ? { ...q, [field]: value } : q) }));
  return <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }}>
    <Card>
      <h3 className="font-semibold">Allergen display</h3>
      <p className="mt-2 text-sm text-muted-foreground">Choose which declared allergens appear beside dishes. Full declarations stay in dish details and the public text menu. Unchecked does not mean allergen-free.</p>
      <label className="mt-3 flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={allergens.show_icons} onChange={(e) => setAllergens((s) => ({ ...s, show_icons: e.target.checked }))} />Show small icons with labels</label>
      <fieldset className="mt-3"><legend className="text-sm font-medium">Show on menu cards</legend><div className="grid grid-cols-2 gap-x-3 sm:grid-cols-3">{ALLERGENS.map((a) => <label key={a.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={allergens.prominent.includes(a.id)} onChange={(e) => setAllergens((s) => ({ ...s, prominent: e.target.checked ? [...s.prominent, a.id] : s.prominent.filter((id) => id !== a.id) }))} />{a.label}</label>)}</div></fieldset>
      <p className="mt-2 text-xs text-muted-foreground">Declare what each dish contains in Menu builder → dish details. Icons are visual hints, not safety certifications.</p>
    </Card>
    <Card>
      <h3 className="font-semibold">Your AI discovery profile</h3>
      <p className="mt-2 text-sm text-muted-foreground">Give AI services accurate restaurant facts and answers. This does not train AI or guarantee recommendations. Keep statements factual, especially allergy and certification claims.</p>
      <label className="mt-3 flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={profile.published} onChange={(e) => setProfile((p) => ({ ...p, published: e.target.checked }))} />Publish these facts and answers in my public AI menu</label>
      <p className="mb-3 text-xs text-muted-foreground">Anyone can read published information at the text menu address. Never include private details. Unpublished facts remain private; the menu itself stays public.</p>
      <label htmlFor="ai-restaurant-facts" className="text-sm font-medium">Restaurant facts</label>
      <Textarea id="ai-restaurant-facts" className="mt-2 min-h-32" maxLength={4000} value={profile.facts} placeholder="Cuisine, parking, opening hours, reservation policy, signature dishes…" onChange={(e) => setProfile((p) => ({ ...p, facts: e.target.value }))} />
      <h4 className="mt-4 text-sm font-medium">Questions & answers</h4>
      <div className="mt-2 space-y-3">{profile.qa.map((qa, index) => <fieldset key={index} className="space-y-2 rounded-lg border border-border p-3"><legend className="px-1 text-xs text-muted-foreground">Answer {index + 1}</legend><label htmlFor={`ai-question-${index}`} className="text-sm">Question</label><Input id={`ai-question-${index}`} maxLength={200} required value={qa.question} onChange={(e) => updateQa(index, "question", e.target.value)} /><label htmlFor={`ai-answer-${index}`} className="text-sm">Answer</label><Textarea id={`ai-answer-${index}`} maxLength={1000} required value={qa.answer} onChange={(e) => updateQa(index, "answer", e.target.value)} /><Button type="button" variant="ghost" size="sm" onClick={() => setProfile((p) => ({ ...p, qa: p.qa.filter((_, i) => i !== index) }))}>Remove answer {index + 1}</Button></fieldset>)}</div>
      <Button type="button" variant="outline" className="mt-3 min-h-11" disabled={profile.qa.length >= 12} onClick={() => setProfile((p) => ({ ...p, qa: [...p.qa, { question: "", answer: "" }] }))}>Add question & answer</Button>
      <p className="mt-3 text-xs text-muted-foreground">We generate headings, answers and the current menu automatically. Your facts cannot overwrite saved dishes, prices or allergen declarations.</p>
      <div className="mt-4 flex flex-wrap gap-2"><Button type="button" variant="outline" className="min-h-11" disabled={previewMutation.isPending} onClick={() => previewMutation.mutate()}>{previewMutation.isPending ? "Preparing preview…" : "Preview AI summary"}</Button><Button asChild type="button" variant="ghost" className="min-h-11"><a href={aiMenuFeedUrl(slug)} target="_blank" rel="noopener noreferrer">Open saved text menu</a></Button></div>
      {previewMutation.isError && <p role="alert" className="mt-3 text-sm text-destructive">Couldn't preview. Complete your questions and answers, then try again.</p>}
      {preview !== null && <div className="mt-3"><p className="mb-2 text-xs text-muted-foreground">Exact export for the current form, including only facts marked for publication. Save to update the public version.</p><pre aria-label="AI summary preview" className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-3 text-xs">{preview}</pre></div>}
    </Card>
    {mutation.isError && <p role="alert" className="text-sm text-destructive">Couldn't save. Check your answers and try again. Demo accounts are read-only.</p>}
    <Button type="submit" className="min-h-11" disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : "Save display & discovery settings"}</Button>
  </form>;
}
