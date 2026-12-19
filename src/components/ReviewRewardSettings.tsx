import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Gift, Save } from "lucide-react";
import { getReviewReward, saveReviewReward } from "@/lib/review-reward.functions";
import { CHANNEL_LABEL, REWARD_CHANNELS, defaultReviewReward, type ReviewRewardConfig } from "@/lib/review-reward";
import { RewardDesk } from "@/components/RewardDesk";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

const MISSING = { google: "Add your Google listing under Branding first.", instagram: "Add your Instagram link under Branding first." } as const;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n) || min));

export function ReviewRewardSettings({ restaurantId }: { restaurantId: string }) {
  const load = useServerFn(getReviewReward);
  const save = useServerFn(saveReviewReward);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["review-reward", restaurantId], queryFn: () => load({ data: { restaurantId } }) });
  const [form, setForm] = useState<ReviewRewardConfig>(defaultReviewReward);
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (q.data) setForm(q.data.config); }, [q.data]);
  const mutation = useMutation({
    mutationFn: () => save({ data: { restaurantId, config: { ...form, codeMinutes: clamp(form.codeMinutes, 5, 60), maxPerDay: clamp(form.maxPerDay, 1, 200) } } }),
    onSuccess: () => { setSaved(true); void qc.invalidateQueries({ queryKey: ["review-reward", restaurantId] }); void qc.invalidateQueries({ queryKey: ["reward-desk", restaurantId] }); },
  });
  const set = (patch: Partial<ReviewRewardConfig>) => { setForm((f) => ({ ...f, ...patch })); setSaved(false); mutation.reset(); };
  return <section className="mt-8 border-t border-border pt-6" aria-label="Review rewards">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
      <div className="min-w-0"><h2 className="flex items-center gap-2 font-editorial text-2xl"><Gift className="size-5 shrink-0 text-primary" /> Review rewards</h2>
        <p className="mt-1 text-sm text-muted-foreground">Guests who post an Instagram photo show it to your team, get a 4-digit code and claim a free dish on their phone. Works with the menu-only plan too.</p></div>
      <Switch aria-label="Review rewards on" checked={form.enabled} onCheckedChange={(enabled) => set({ enabled })} />
    </div>
    <p className="mt-3 text-xs text-muted-foreground">Google reviews stay separate from rewards. Ask for an honest review without free goods or discounts.</p>
    {q.isLoading && <p className="mt-3 text-sm text-muted-foreground">Loading…</p>}
    {q.error && <p role="alert" className="mt-3 text-sm text-destructive">{(q.error as Error).message}</p>}
    {q.data && <form className="mt-4 grid gap-4 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }}>
      <div><label htmlFor="reward-dish" className="text-sm font-semibold">Free dish</label>
        <select id="reward-dish" value={form.itemId ?? ""} onChange={(e) => set({ itemId: e.target.value || null })} className="mt-1 h-11 w-full rounded-md border border-input bg-background px-3 text-sm">
          <option value="">Choose a dish</option>
          {q.data.items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select></div>
      <fieldset><legend className="text-sm font-semibold">Where guests can post</legend>
        <div className="mt-1 space-y-2">{REWARD_CHANNELS.filter((c) => c !== "google").map((c) => <div key={c}>
          <label className="flex min-h-11 items-center gap-3 rounded-md border border-input px-3 text-sm"><input type="checkbox" className="size-5" checked={form.channels.includes(c)} onChange={(e) => set({ channels: e.target.checked ? [...form.channels, c] : form.channels.filter((x) => x !== c) })} />{CHANNEL_LABEL[c]}</label>
          {form.channels.includes(c) && !q.data.links[c] && <p className="mt-1 text-xs text-destructive">{MISSING[c]}</p>}
        </div>)}</div></fieldset>
      <div><label htmlFor="reward-minutes" className="text-sm font-semibold">Code works for (minutes)</label><Input id="reward-minutes" type="number" min={5} max={60} step={1} className="mt-1 h-11" value={form.codeMinutes} onChange={(e) => set({ codeMinutes: Number(e.target.value) })} /></div>
      <div><label htmlFor="reward-limit" className="text-sm font-semibold">Most codes per day</label><Input id="reward-limit" type="number" min={1} max={200} step={1} className="mt-1 h-11" value={form.maxPerDay} onChange={(e) => set({ maxPerDay: Number(e.target.value) })} /></div>
      <div className="md:col-span-2">
        {mutation.error && <p role="alert" className="mb-2 text-sm text-destructive">{mutation.error.message}</p>}
        {saved && <p role="status" className="mb-2 text-sm text-primary">{!form.enabled ? "Saved. Review rewards are switched off." : q.data.blocker ? `Saved. Guests can't see it yet: ${q.data.blocker}` : "Saved. Guests now see the reward on your menu."}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="h-12 px-5" disabled={mutation.isPending}><Save /> {mutation.isPending ? "Saving…" : "Save review reward"}</Button>
          <RewardDesk restaurantId={restaurantId} />
        </div>
      </div>
    </form>}
  </section>;
}
