import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Gift } from "lucide-react";
import { getRewardDesk, issueRewardCode } from "@/lib/review-reward.functions";
import { codeStatus, type RewardChannel } from "@/lib/review-reward";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

import { rewardCopy, rewardError } from "@/lib/reward-copy";
import type { OrderingLanguage } from "@/lib/ordering-copy";
const minutesLeft = (iso: string) => Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 60_000));
const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

/** Staff give a 4-digit code only after seeing the guest's review or post. */
export function RewardDesk({ restaurantId, branchId, variant = "outline", className = "" }: { restaurantId: string; branchId?: string; variant?: "outline" | "default"; className?: string }) {
  const [language, setLanguage] = useState<OrderingLanguage>("en");
  const copy = rewardCopy[language];
  const channelLabel = (c: string) => c === "google" ? copy.googleLabel : c === "instagram" ? copy.instagramLabel : c;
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
    <Button variant={variant} className={`h-12 touch-manipulation px-4 font-bold ${className}`} onClick={() => { setOpen(true); mutation.reset(); }}><Gift /> {copy.desk}</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent dir={language === "ar" ? "rtl" : "ltr"} className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto rounded-lg sm:max-w-lg">
        <DialogTitle className="pe-5">{copy.deskTitle}</DialogTitle>
        <DialogDescription>{d?.title ? copy.deskIntro(d.title) : copy.deskEmpty}</DialogDescription>
        <Button variant="ghost" className="w-fit" onClick={() => setLanguage(language === "en" ? "ar" : "en")}>{language === "en" ? "العربية" : "English"}</Button>
        {q.isLoading && <p className="text-sm text-muted-foreground">{copy.loading}</p>}
        {q.error && <p role="alert" className="text-sm text-destructive">{rewardError((q.error as Error).message, language)}</p>}
        {d?.blocker && <p role="status" className="rounded-md bg-muted p-3 text-sm">{language === "ar" ? copy.setup : `${d.blocker} ${copy.setup}`}</p>}
        {d && !d.blocker && <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (tableId && channel) mutation.mutate(); }}>
          <div>
            <label htmlFor="reward-table" className="text-sm font-semibold">{copy.table}</label>
            <select id="reward-table" required value={tableId} onChange={(e) => { setTableId(e.target.value); mutation.reset(); }} className="mt-1 h-12 w-full rounded-md border border-input bg-background px-3 text-base">
              <option value="">{copy.chooseTable}</option>
              {d.tables.map((t) => <option key={t.id} value={t.id}>{copy.table} {t.number}</option>)}
            </select>
          </div>
          {d.channels.length > 1 && <div role="group" aria-label={copy.posted} className="grid grid-cols-2 gap-2">
            {d.channels.map((c) => <Button key={c} type="button" variant={channel === c ? "default" : "outline"} aria-pressed={channel === c} className="h-12" onClick={() => setPicked(c)}>{channelLabel(c)}</Button>)}
          </div>}
          {d.channels.length === 1 && channel && <p className="text-sm text-muted-foreground">{channelLabel(channel)}</p>}
          {fresh ? <div role="status" className="rounded-lg border border-primary/30 bg-primary/5 p-4 text-center">
            <p className="text-sm font-semibold">{copy.codeTable(fresh.table)}</p>
            <p className="mt-1 font-mono text-5xl font-black tracking-[0.2em]" data-testid="reward-code">{fresh.code}</p>
            <p className="mt-1 text-sm text-muted-foreground">{copy.expires(minutesLeft(fresh.expiresAt))}</p>
          </div> : <Button type="submit" className="h-12 w-full text-base font-bold" disabled={!tableId || !channel || mutation.isPending || d.issuedToday >= d.maxPerDay}>{mutation.isPending ? copy.creating : copy.create}</Button>}
          {mutation.error && <p role="alert" className="text-sm text-destructive">{rewardError(mutation.error.message, language)}</p>}
          <p className="text-sm text-muted-foreground">{copy.quota(d.issuedToday, d.maxPerDay)}</p>
        </form>}
        {d && d.codes.length > 0 && <section aria-label={copy.todayCodes} className="border-t border-border pt-3">
          <h3 className="text-sm font-semibold">{copy.today}</h3>
          <ul className="mt-2 divide-y divide-border">
            {d.codes.map((c) => {
              const status = codeStatus({ redeemed_at: c.redeemedAt, expires_at: c.expiresAt }, new Date());
              return <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2 text-sm">
                <div className="min-w-0"><p className="truncate font-medium">{copy.table} {c.table} · {c.title}</p><p className="truncate text-xs text-muted-foreground">{clock(c.createdAt)} · {channelLabel(c.channel)} · {c.by}</p></div>
                <div className="text-end"><p className={`font-mono font-bold ${status === "live" ? "" : "text-muted-foreground line-through"}`}>{c.code}</p><p className={`text-xs ${status === "claimed" ? "font-semibold text-primary" : "text-muted-foreground"}`}>{status === "live" ? copy.left(minutesLeft(c.expiresAt)) : copy[status]}</p></div>
              </li>;
            })}
          </ul>
        </section>}
        <Button variant="ghost" onClick={() => setOpen(false)}>{copy.close}</Button>
      </DialogContent>
    </Dialog>
  </>;
}
