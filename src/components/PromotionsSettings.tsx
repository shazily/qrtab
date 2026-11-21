import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Pencil, Trash2, Tag, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getPromotions, saveOfferFn, toggleOfferFn, deleteOfferFn, saveLoyaltyRules } from "@/lib/promotions.functions";
import { offerIsLive } from "@/lib/billing";
import { money } from "@/lib/money";

type Draft = {
  id?: string; title: string; description: string; deal_type: "bill_discount" | "dish_discount" | "buffet" | "new_dish" | "event";
  audience: "all" | "code" | "loyalty"; code: string; kind: "percent" | "fixed"; value: number;
  target_item_id: string | null; min_order: number; starts_at: string | null; expires_at: string | null;
  deal_price: number | null; points_required: number | null; active: boolean;
};
const blank = (): Draft => ({ title: "", description: "", deal_type: "bill_discount", audience: "all", code: "", kind: "percent", value: 10, target_item_id: null, min_order: 0, starts_at: null, expires_at: null, deal_price: null, points_required: null, active: true });
const selectClass = "mt-1 h-11 w-full rounded-md border border-input bg-background px-3 text-sm";
const types = { bill_discount: "Bill discount", dish_discount: "Dish discount", buffet: "Buffet / set menu", new_dish: "New dish", event: "Upcoming event" };
function localDate(value: string | null) {
  if (!value) return "";
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function PromotionsSettings({ restaurantId }: { restaurantId: string }) {
  const load = useServerFn(getPromotions), save = useServerFn(saveOfferFn), toggle = useServerFn(toggleOfferFn), remove = useServerFn(deleteOfferFn), saveRules = useServerFn(saveLoyaltyRules);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["promotions", restaurantId], queryFn: () => load({ data: { restaurantId } }) });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const [rules, setRules] = useState<{ spend: number; earn: number; redeemPoints: number; redeemValue: number } | null>(null);
  const [message, setMessage] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["promotions", restaurantId] });
  const mutation = useMutation({ mutationFn: async (action: () => Promise<unknown>) => action(), onSuccess: () => { setMessage("Saved"); void refresh(); }, onError: (e: Error) => setMessage(e.message) });
  const current = rules ?? { spend: 1, earn: q.data?.loyalty.earnPerAed ?? 1, redeemPoints: q.data?.loyalty.redeemPoints ?? 100, redeemValue: q.data?.loyalty.redeemValue ?? 10 };
  if (q.isPending) return <p role="status">Loading promotions…</p>;
  if (q.error) return <p role="alert">{q.error.message}</p>;
  const discount = draft?.deal_type === "bill_discount" || draft?.deal_type === "dish_discount";
  const change = (patch: Partial<Draft>) => { if (draft) setDraft({ ...draft, ...patch }); };
  return <div className="space-y-8">
    <section className="border-b border-border pb-8">
      <h2 className="text-xl font-semibold">Loyalty rules</h2>
      <form className="mt-4 space-y-4" onSubmit={e => { e.preventDefault(); mutation.mutate(() => saveRules({ data: { restaurantId, loyalty: { earnPerAed: current.earn / current.spend, redeemPoints: current.redeemPoints, redeemValue: current.redeemValue } } })); }}>
        <div className="grid max-w-3xl gap-4 sm:grid-cols-4">
          {([["spend", "Spend (AED)", 0.01], ["earn", "Earn points", 0], ["redeemPoints", "Redeem points", 1], ["redeemValue", "Discount (AED)", 0]] as const).map(([key, label, min]) => <label key={key} className="text-sm font-medium">{label}<Input className="mt-1 h-11" type="number" required min={min} step={key === "redeemPoints" ? 1 : "0.01"} value={current[key]} onChange={e => setRules({ ...current, [key]: Number(e.target.value) })} /></label>)}
        </div>
        <p className="text-sm text-muted-foreground">Spend {money(current.spend)} = {current.earn} points · {current.redeemPoints} points = {money(current.redeemValue)} off. Member offers can have their own points threshold.</p>
        <Button disabled={mutation.isPending} type="submit"><Save className="mr-2 size-4" />Save loyalty rules</Button>
        <p className="text-sm text-muted-foreground">Phone verification and customer redemption are not available yet. Points access remains with authorized staff.</p>
      </form>
    </section>
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Promotions & deals</h2><Button onClick={() => { setMessage(""); setDraft(blank()); }}><Plus className="mr-2 size-4" />Create promotion</Button></div>
      {!q.data?.offers.length && <p className="py-8 text-muted-foreground">No promotions yet.</p>}
      <ul className="mt-4 divide-y divide-border">{q.data?.offers.map(o => <li key={o.id} className="flex flex-wrap items-center gap-4 py-4">
        <Tag className="size-5 shrink-0 text-primary" /><div className="min-w-0 flex-1"><h3 className="font-semibold">{o.title || o.code}</h3><p className="text-sm text-muted-foreground">{types[o.deal_type as keyof typeof types]} · {o.audience === "all" ? "All customers" : o.audience === "code" ? `Code: ${o.code}` : `Members · ${o.points_required} points`} · {offerIsLive(o) ? "Live" : !o.active ? "Unpublished" : o.starts_at && new Date(o.starts_at) > new Date() ? "Scheduled" : "Expired"}</p></div>
        <Switch aria-label={`Publish ${o.title || o.code}`} checked={o.active} disabled={mutation.isPending} onCheckedChange={active => mutation.mutate(() => toggle({ data: { restaurantId, id: o.id, active } }))} />
        <Button variant="outline" size="icon" aria-label={`Edit ${o.title || o.code}`} onClick={() => { setMessage(""); setDraft({ ...blank(), ...o, description: o.description ?? "", deal_type: o.deal_type as Draft["deal_type"], kind: o.kind as Draft["kind"], audience: o.audience as Draft["audience"], value: Number(o.value), min_order: Number(o.min_order), deal_price: o.deal_price === null ? null : Number(o.deal_price) }); }}><Pencil className="size-4" /></Button>
        <Button variant="outline" size="icon" aria-label={`Delete ${o.title || o.code}`} onClick={() => setDeleting({ id: o.id, title: o.title || o.code })}><Trash2 className="size-4" /></Button>
      </li>)}</ul>
    </section>
    {message && <p role="status" className="text-sm font-medium">{message}</p>}
    <Dialog open={!!draft} onOpenChange={open => { if (!open && !mutation.isPending) setDraft(null); }}><DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{draft?.id ? "Edit promotion" : "Create promotion"}</DialogTitle></DialogHeader>
      {draft && <form className="space-y-4" onSubmit={e => { e.preventDefault(); mutation.mutate(async () => { await save({ data: { restaurantId, offer: draft } }); setDraft(null); }); }}>
        <label className="block text-sm font-medium">Title<Input required minLength={2} maxLength={80} value={draft.title} onChange={e => change({ title: e.target.value })} /></label>
        <label className="block text-sm font-medium">Description<textarea className="mt-1 min-h-20 w-full rounded-md border border-input bg-background p-3" maxLength={400} value={draft.description} onChange={e => change({ description: e.target.value })} /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Deal type<select className={selectClass} value={draft.deal_type} onChange={e => change({ deal_type: e.target.value as Draft["deal_type"] })}>{Object.entries(types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="text-sm font-medium">Audience<select className={selectClass} value={draft.audience} onChange={e => change({ audience: e.target.value as Draft["audience"] })}><option value="all">All customers</option><option value="code">Customers with code</option><option value="loyalty">Loyalty members</option></select></label>
          {discount && <><label className="text-sm font-medium">Discount type<select className={selectClass} value={draft.kind} onChange={e => change({ kind: e.target.value as Draft["kind"] })}><option value="percent">Percentage</option><option value="fixed">Fixed AED</option></select></label><label className="text-sm font-medium">Discount amount<Input required type="number" min={0.01} max={draft.kind === "percent" ? 100 : 10000} step="0.01" value={draft.value} onChange={e => change({ value: Number(e.target.value) })} /></label><label className="text-sm font-medium">Minimum order (AED)<Input type="number" min={0} step="0.01" value={draft.min_order} onChange={e => change({ min_order: Number(e.target.value) })} /></label></>}
          {(draft.deal_type === "dish_discount" || draft.deal_type === "new_dish") && <label className="text-sm font-medium">Dish<select required={draft.deal_type === "dish_discount"} className={selectClass} value={draft.target_item_id ?? ""} onChange={e => change({ target_item_id: e.target.value || null })}><option value="">Choose dish</option>{q.data?.items.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>}
          {!discount && <label className="text-sm font-medium">Deal price (AED, optional)<Input type="number" min={0} step="0.01" value={draft.deal_price ?? ""} onChange={e => change({ deal_price: e.target.value ? Number(e.target.value) : null })} /></label>}
          {draft.audience === "code" && <label className="text-sm font-medium">Promo code<Input required value={draft.code} maxLength={30} onChange={e => change({ code: e.target.value.toUpperCase() })} /></label>}
          {draft.audience === "loyalty" && <label className="text-sm font-medium">Points to unlock<Input required type="number" min={1} step={1} value={draft.points_required ?? ""} onChange={e => change({ points_required: Number(e.target.value) })} /></label>}
          {(["starts_at", "expires_at"] as const).map(key => <label key={key} className="text-sm font-medium">{key === "starts_at" ? "Starts (local time)" : "Expires (local time)"}<Input type="datetime-local" value={localDate(draft[key])} onChange={e => change({ [key]: e.target.value ? new Date(e.target.value).toISOString() : null })} /></label>)}
        </div>
        <label className="flex items-center gap-3 text-sm"><Switch checked={draft.active} onCheckedChange={active => change({ active })} />Publish promotion</label>
        {message && <p role="alert" className="text-sm">{message}</p>}
        <Button type="submit" className="h-11 w-full" disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : "Save promotion"}</Button>
      </form>}
    </DialogContent></Dialog>
    <Dialog open={!!deleting} onOpenChange={open => { if (!open) setDeleting(null); }}><DialogContent><DialogHeader><DialogTitle>Delete {deleting?.title}?</DialogTitle></DialogHeader><p className="text-sm text-muted-foreground">Previously submitted bills keep their saved discount.</p><Button variant="destructive" disabled={mutation.isPending} onClick={() => { if (deleting) mutation.mutate(async () => { await remove({ data: { restaurantId, id: deleting.id } }); setDeleting(null); }); }}>Delete promotion</Button></DialogContent></Dialog>
  </div>;
}