import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronRight, ExternalLink, Gift } from "lucide-react";
import { getGuestReward, getClaimedReward, recordMenuEvent, redeemRewardCode } from "@/lib/review-reward.functions";
import { type GuestCtx, type MenuEvent } from "@/lib/review-reward";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/** Counts menu opens, dish views and link taps as anonymous daily totals. A failed count never disturbs the guest. */
export function useMenuReach(ctx: GuestCtx, ready: boolean) {
  const record = useServerFn(recordMenuEvent);
  const { slug, branchId, tableId, token } = ctx;
  const send = useCallback((event: MenuEvent) => { void record({ data: { slug, branchId, tableId, token, event } }).catch(() => undefined); }, [record, slug, branchId, tableId, token]);
  const opened = useRef(false);
  useEffect(() => {
    if (!ready || opened.current) return;
    opened.current = true;
    const key = `menu-open:${tableId}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch { /* storage blocked: still count this open */ }
    send({ kind: "qr_scan" });
  }, [ready, tableId, send]);
  return send;
}

import { rewardCopy, rewardError } from "@/lib/reward-copy";
import type { OrderingLanguage } from "@/lib/ordering-copy";

type Voucher = { receiptId: string; title: string; redeemedAt: string };

export function GuestReward({ ctx, tableNumber, onLink, language = "en" }: { ctx: GuestCtx; tableNumber: string; onLink: (event: MenuEvent) => void; language?: OrderingLanguage }) {
  const copy = rewardCopy[language];
  const { slug, branchId, tableId, token } = ctx;
  const load = useServerFn(getGuestReward);
  const redeem = useServerFn(redeemRewardCode);
  const verify = useServerFn(getClaimedReward);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [voucher, setVoucher] = useState<Voucher | null>(null);
  // Keyed by table only: a visit identifier is new on every page load, so it would lose the voucher on reload.
  const storeKey = `reward-voucher:${tableId}`;
  useEffect(() => {
    let cancelled = false;
    setVoucher(null);
    try {
      const receiptId = localStorage.getItem(storeKey);
      if (receiptId) void verify({ data: { slug, branchId, tableId, token, receiptId } }).then((receipt) => {
        if (cancelled) return;
        if (receipt) setVoucher(receipt); else localStorage.removeItem(storeKey);
      }).catch(() => undefined);
    } catch { /* storage blocked */ }
    return () => { cancelled = true; };
  }, [storeKey, verify, slug, branchId, tableId, token]);
  const q = useQuery({ queryKey: ["guest-reward", tableId, token], queryFn: () => load({ data: { slug, branchId, tableId, token } }), staleTime: 60_000, retry: false });
  const mutation = useMutation({
    mutationFn: () => redeem({ data: { slug, branchId, tableId, token, code } }),
    onSuccess: (r) => {
      if (!r.ok) return;
      const v = { receiptId: r.receiptId, title: r.title, redeemedAt: r.redeemedAt };
      setVoucher(v); setCode("");
      try { localStorage.setItem(storeKey, v.receiptId); } catch { /* shown for this page only */ }
    },
  });
  const reward = q.data;
  if (!reward && !voucher) return null;
  const failed = mutation.data && !mutation.data.ok ? rewardError(mutation.data.message, language) : mutation.error ? copy.error : null;
  const claimedAt = voucher ? new Date(voucher.redeemedAt).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" }) : "";
  return <section className="px-4 pt-3" dir={language === "ar" ? "rtl" : "ltr"} aria-label={copy.label}>
    <Button type="button" variant="outline" onClick={() => { setOpen(true); mutation.reset(); }} className="grid h-auto w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 whitespace-normal rounded-lg border-primary/25 bg-primary/5 p-3 text-start">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">{voucher ? <Check className="size-5" /> : <Gift className="size-5" />}</span>
      <span className="min-w-0">
        <span className="block font-semibold">{voucher ? copy.ready(voucher.title) : copy.free(reward?.title ?? "dish")}</span>
        <span className="block text-xs text-muted-foreground">{voucher ? copy.tap : copy.share}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground rtl:rotate-180" />
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent dir={language === "ar" ? "rtl" : "ltr"} className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto rounded-lg sm:max-w-md">
        {voucher ? <div className="text-center" role="status">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="size-7" /></span>
          <DialogTitle className="mt-3 font-editorial text-2xl">{copy.free(voucher.title)}</DialogTitle>
          <DialogDescription className="mt-1">{copy.show}</DialogDescription>
          <p className="mt-4 rounded-xl bg-muted p-3 text-sm font-semibold">{copy.receipt(tableNumber, claimedAt)}</p>
        </div> : reward && <>
          <DialogTitle className="pe-5 font-editorial text-2xl">{copy.free(reward.title)}</DialogTitle>
          <DialogDescription>{copy.intro}</DialogDescription>
          <ol className="space-y-4 text-sm">
            <li><p className="font-semibold">{copy.step1}</p>
              <div className="mt-2 grid gap-2">{reward.channels.filter((c) => c.channel !== "google").map((c) => <Button key={c.channel} asChild variant="outline" className="h-12 justify-between">
                <a href={c.url} target="_blank" rel="noopener noreferrer" onClick={() => onLink({ kind: "link_click", ref: "instagram" })} aria-label={copy.instagramLabel}>{copy.instagram}<ExternalLink className="size-4" /></a>
              </Button>)}</div>
            </li>
            <li><p className="font-semibold">{copy.step2}</p><p className="mt-1 text-muted-foreground">{copy.codeFor(tableNumber)}</p></li>
            <li><label htmlFor="reward-code-input" className="font-semibold">{copy.step3}</label>
              <form className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={(e) => { e.preventDefault(); if (code.length === 4) mutation.mutate(); }}>
                <Input id="reward-code-input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{4}" maxLength={4} placeholder="0000" dir="ltr" className="h-12 text-center font-mono text-2xl tracking-[0.3em]" value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, "").slice(0, 4)); mutation.reset(); }} />
                <Button type="submit" className="h-12 px-5" disabled={code.length !== 4 || mutation.isPending}>{mutation.isPending ? copy.checking : copy.claim}</Button>
              </form>
              {failed && <p role="alert" className="mt-2 text-sm text-destructive">{failed}</p>}
            </li>
          </ol>
        </>}
        <Button variant="ghost" onClick={() => setOpen(false)}>{copy.close}</Button>
      </DialogContent>
    </Dialog>
  </section>;
}
