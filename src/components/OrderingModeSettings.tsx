import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, LockKeyhole, Send, UtensilsCrossed, QrCode } from "lucide-react";
import { getOrderingMode, requestOrderingUpgrade } from "@/lib/ordering-upgrade.functions";
import { orderingCopy, type OrderingLanguage } from "@/lib/ordering-copy";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";

export function OrderingModeSettings({ restaurantId, tableCount }: { restaurantId: string; tableCount: number }) {
  const [language, setLanguage] = useState<OrderingLanguage>("en");
  const copy = orderingCopy[language];
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [tables, setTables] = useState(Math.max(1, tableCount));
  const [notes, setNotes] = useState("");
  const load = useServerFn(getOrderingMode);
  const send = useServerFn(requestOrderingUpgrade);
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["ordering-mode", restaurantId], queryFn: () => load({ data: { restaurantId } }) });
  useEffect(() => {
    if (!open) return;
    setContactName(query.data?.request?.contact_name ?? query.data?.contactName ?? "");
    setPhone(query.data?.request?.phone_e164 ?? "");
    setTables(query.data?.request?.table_count ?? Math.max(1, tableCount));
    setNotes(query.data?.request?.notes ?? "");
  }, [open, query.data, tableCount]);
  const mutation = useMutation({
    mutationFn: () => send({ data: { restaurantId, contactName, phone, tableCount: tables, notes } }),
    onSuccess: () => {
      setOpen(false); setSaved(true);
      void qc.invalidateQueries({ queryKey: ["ordering-mode", restaurantId] });
      window.__lovableEvents?.track?.("project.upgrade_request_submitted", { source: "setup" });
    },
  });
  if (query.isLoading) return null;
  const status = query.data?.request?.status;
  const pending = status === "new" || status === "contacted";
  return <section dir={language === "ar" ? "rtl" : "ltr"} className="mb-6 border-y border-border py-5" aria-label={copy.mode}>
    <div className="mb-4 flex items-center justify-between gap-3"><h2 className="font-editorial text-2xl">{copy.mode}</h2><Button variant="ghost" size="sm" onClick={() => setLanguage(language === "en" ? "ar" : "en")}>{language === "en" ? "العربية" : "English"}</Button></div>
    {query.error ? <p role="alert" className="text-sm text-destructive">{copy.error}</p> : <div className="grid gap-5 md:grid-cols-2">
      <article className="flex items-start gap-3"><QrCode className="mt-1 size-6 shrink-0 text-primary" /><div><h3 className="font-semibold">{copy.free}</h3><p className="mt-1 inline-flex items-center gap-1 text-xs text-primary"><Check className="size-3" />{copy.active}</p><p className="mt-2 text-sm text-muted-foreground">{copy.freeFeatures}</p></div></article>
      <article className="flex items-start gap-3"><UtensilsCrossed className="mt-1 size-6 shrink-0 text-primary" /><div className="min-w-0"><h3 className="font-semibold">{copy.premium}</h3><p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">{query.data?.orderingEnabled ? <Check className="size-3" /> : <LockKeyhole className="size-3" />}{query.data?.orderingEnabled ? copy.active : copy.locked}</p><p className="mt-2 text-sm text-muted-foreground">{copy.premiumFeatures}</p>
        {!query.data?.orderingEnabled && (pending ? <p role="status" className="mt-3 font-medium text-primary">{status === "contacted" ? copy.contacted : copy.received}</p> : <Button className="mt-3 h-auto min-h-11 max-w-full whitespace-normal text-start" onClick={() => { setOpen(true); mutation.reset(); window.__lovableEvents?.track?.("project.upgrade_cta_clicked", { source: "setup" }); }}><Send className="size-4 shrink-0" />{copy.request}</Button>)}
      </div></article>
    </div>}
    {saved && <p role="status" className="mt-4 text-sm text-primary">{copy.saved}</p>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent dir={language === "ar" ? "rtl" : "ltr"} className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto rounded-lg sm:max-w-lg"><DialogTitle className="pe-5">{copy.requestTitle}</DialogTitle><DialogDescription>{copy.premiumFeatures}</DialogDescription>
      <form className="space-y-4" onSubmit={event => { event.preventDefault(); mutation.mutate(); }}>
        <div className="space-y-1.5"><Label htmlFor="upgrade-name">{copy.name}</Label><Input id="upgrade-name" autoComplete="name" required maxLength={120} value={contactName} onChange={e => setContactName(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="upgrade-phone">{copy.phone}</Label><Input id="upgrade-phone" type="tel" dir="ltr" autoComplete="tel" required placeholder="+971501234567" value={phone} onChange={e => setPhone(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="upgrade-tables">{copy.tables}</Label><Input id="upgrade-tables" type="number" required min={1} max={1000} step={1} value={tables} onChange={e => setTables(Number(e.target.value))} /></div>
        <div className="space-y-1.5"><Label htmlFor="upgrade-notes">{copy.notes}</Label><textarea id="upgrade-notes" className="min-h-20 w-full rounded-md border border-input bg-background p-3 text-sm" maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} /></div>
        {mutation.error && <p role="alert" className="text-sm text-destructive">{mutation.error.message.includes("INVALID_PHONE") ? copy.invalidPhone : copy.error}</p>}
        <Button type="submit" className="min-h-11 w-full" disabled={mutation.isPending}><Send className="size-4" />{mutation.isPending ? copy.busy : copy.submit}</Button>
      </form>
    </DialogContent></Dialog>
  </section>;
}