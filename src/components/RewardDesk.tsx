import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Gift } from "lucide-react";
import { getRewardDesk, issueRewardCode } from "@/lib/review-reward.functions";
import { CHANNEL_LABEL, codeStatus, type RewardChannel } from "@/lib/review-reward";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const STATUS = { live: "Waiting for guest", claimed: "Claimed", expired: "Expired" } as const;
const minutesLeft = (iso: string) => Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 60_000));
const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

/** Staff give a 4-digit code only after seeing the guest's review or post. */
export function RewardDesk({ restaurantId, branchId, variant = "outline", className = "" }: { restaurantId: string; branchId?: string; variant?: "outline" | "default"; className?: string }) {
  const [open, setOpen] = useState(false);
  const [tableId, setTableId] = useState("");
  const [picked, setPicked] = useState<RewardChannel | null>(null);
  const load = useServerFn(getRewardDesk);
  const issue = useServerFn(issueRewardCode);
  const qc = useQueryClient();
  const key = ["reward-desk", restaurantId, branchId ?? ""];
  const q = useQuery({ queryKey: key, queryFn: () => load({ data: { restaurantId, ...(branchId ? { branchId } : {}) } }), enabled: open, refetchInterval: open ? 8000 : false });
  const channel = picked && q.data?.channels.includes(picked) ? picked : q.data?.channels[0] ?? null;
  const mutation = useMutation({
    mutationFn: () => {
      if (!channel || !tableId) throw new Error("Choose a table and a reward channel.");
      return issue({ data: { restaurantId, tableId, channel } });
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: key }); },
  });
  const fresh = mutation.data && new Date(mutation.data.expiresAt).getTime() > Date.now() ? mutation.data : null;
  const d = q.data;
  return <>
    <Button variant={variant} className={`h-12 touch-manipulation px-4 font-bold ${className}`} onClick={() => { setOpen(true); mutation.reset(); }}><Gift /> Reward code</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto rounded-lg sm:max-w-lg">
        <DialogTitle className="pe-5">Review reward code</DialogTitle>
        <DialogDescription>{d?.title ? `Give a code only after you have seen the guest's review or post. It unlocks a free ${d.title}.` : "Codes unlock the free dish your manager chose."}</DialogDescription>
        {q.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {q.error && <p role="alert" className="text-sm text-destructive">{(q.error as Error).message}</p>}
        {d?.blocker && <p role="status" className="rounded-md bg-muted p-3 text-sm">{d.blocker} A manager can set this up under Promotions &amp; Loyalty.</p>}
        {d && !d.blocker && <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (tableId && channel) mutation.mutate(); }}>
          <div>
            <label htmlFor="reward-table" className="text-sm font-semibold">Table</label>
            <select id="reward-table" required value={tableId} onChange={(e) => { setTableId(e.target.value); mutation.reset(); }} className="mt-1 h-12 w-full rounded-md border border-input bg-background px-3 text-base">
              <option value="">Choose the guest's table</option>
              {d.tables.map((t) => <option key={t.id} value={t.id}>Table {t.number}</option>)}
            </select>
          </div>
          {d.channels.length > 1 && <div role="group" aria-label="What the guest posted" className="grid grid-cols-2 gap-2">
            {d.channels.map((c) => <Button key={c} type="button" variant={channel === c ? "default" : "outline"} aria-pressed={channel === c} className="h-12" onClick={() => setPicked(c)}>{CHANNEL_LABEL[c]}</Button>)}
          </div>}
          {d.channels.length === 1 && channel && <p className="text-sm text-muted-foreground">For a {CHANNEL_LABEL[channel]}.</p>}
          {fresh ? <div role="status" className="rounded-lg border border-primary/30 bg-primary/5 p-4 text-center">
            <p className="text-sm font-semibold">Code for Table {fresh.table}</p>
            <p className="mt-1 font-mono text-5xl font-black tracking-[0.2em]" data-testid="reward-code">{fresh.code}</p>
            <p className="mt-1 text-sm text-muted-foreground">Expires in {minutesLeft(fresh.expiresAt)} min · works once, at this table only</p>
          </div> : <Button type="submit" className="h-12 w-full text-base font-bold" disabled={!tableId || !channel || mutation.isPending || d.issuedToday >= d.maxPerDay}>{mutation.isPending ? "Creating…" : "Create code"}</Button>}
          {mutation.error && <p role="alert" className="text-sm text-destructive">{mutation.error.message}</p>}
          <p className="text-sm text-muted-foreground">{d.issuedToday} of {d.maxPerDay} codes used today</p>
        </form>}
        {d && d.codes.length > 0 && <section aria-label="Today's reward codes" className="border-t border-border pt-3">
          <h3 className="text-sm font-semibold">Today</h3>
          <ul className="mt-2 divide-y divide-border">
            {d.codes.map((c) => {
              const status = codeStatus({ redeemed_at: c.redeemedAt, expires_at: c.expiresAt }, new Date());
              return <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2 text-sm">
                <div className="min-w-0"><p className="truncate font-medium">Table {c.table} · {c.title}</p><p className="truncate text-xs text-muted-foreground">{clock(c.createdAt)} · {CHANNEL_LABEL[c.channel as RewardChannel] ?? c.channel} · {c.by}</p></div>
                <div className="text-end"><p className={`font-mono font-bold ${status === "live" ? "" : "text-muted-foreground line-through"}`}>{c.code}</p><p className={`text-xs ${status === "claimed" ? "font-semibold text-primary" : "text-muted-foreground"}`}>{status === "live" ? `${minutesLeft(c.expiresAt)} min left` : STATUS[status]}</p></div>
              </li>;
            })}
          </ul>
        </section>}
      </DialogContent>
    </Dialog>
  </>;
}
