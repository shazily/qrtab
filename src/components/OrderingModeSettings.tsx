import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Send, QrCode } from "lucide-react";
import { getOrderingMode, requestOrderingUpgrade } from "@/lib/ordering-upgrade.functions";
import { orderingCopy, type OrderingLanguage } from "@/lib/ordering-copy";
import { showOrderingRequest } from "@/lib/ordering-mode";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";

export function OrderingModeSettings({ restaurantId, tableCount = 1 }: { restaurantId: string; tableCount?: number }) {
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
  // Hidden for demo accounts and as soon as TableQR turns ordering on.
  if (!query.data || !showOrderingRequest({ ordering_enabled: query.data.orderingEnabled, is_demo: query.data.isDemo })) return null;
  const status = query.data.request?.status;
  const pending = saved || status === "new" || status === "contacted";
  return <section dir={language === "ar" ? "rtl" : "ltr"} className="mb-6 rounded-lg border border-border bg-card p-4" aria-label={copy.onMenu}>
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
      <div className="flex min-w-0 items-start gap-3"><QrCode className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" /><div className="min-w-0"><h2 className="font-semibold">{copy.onMenu}</h2>
        {pending ? <p role="status" className="mt-1 inline-flex items-start gap-1.5 text-sm font-medium text-primary"><Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{copy.sent}</p> : <p className="mt-1 text-sm text-muted-foreground">{copy.ready}</p>}
      </div></div>
      <Button variant="ghost" size="sm" onClick={() => setLanguage(language === "en" ? "ar" : "en")}>{language === "en" ? "العربية" : "English"}</Button>
    </div>
    {!pending && <Button className="mt-3 h-auto min-h-11 max-w-full whitespace-normal text-start" onClick={() => { setOpen(true); mutation.reset(); window.__lovableEvents?.track?.("project.upgrade_cta_clicked", { source: "setup" }); }}><Send className="size-4 shrink-0" />{copy.requestTable}</Button>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent dir={language === "ar" ? "rtl" : "ltr"} className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto rounded-lg sm:max-w-lg"><DialogTitle className="pe-5">{copy.requestTable}</DialogTitle><DialogDescription>{copy.premiumFeatures}</DialogDescription>
      <form className="space-y-4" onSubmit={event => { event.preventDefault(); mutation.mutate(); }}>
        <div className="space-y-1.5"><Label htmlFor="upgrade-name">{copy.name}</Label><Input id="upgrade-name" autoComplete="name" required maxLength={120} value={contactName} onChange={e => setContactName(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="upgrade-phone">{copy.phone}</Label><Input id="upgrade-phone" type="tel" dir="ltr" autoComplete="tel" required placeholder="+971501234567" value={phone} onChange={e => setPhone(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="upgrade-tables">{copy.tables}</Label><Input id="upgrade-tables" type="number" required min={1} max={1000} step={1} value={tables} onChange={e => setTables(Number(e.target.value))} /></div>
        <div className="space-y-1.5"><Label htmlFor="upgrade-notes">{copy.notes}</Label><textarea id="upgrade-notes" className="min-h-20 w-full rounded-md border border-input bg-background p-3 text-sm" maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} /></div>
        {mutation.error && <p role="alert" className="text-sm text-destructive">{mutation.error.message.includes("INVALID_PHONE") ? copy.invalidPhone : copy.error}</p>}
        <Button type="submit" className="min-h-11 w-full" disabled={mutation.isPending}><Send className="size-4" />{mutation.isPending ? copy.busy : copy.requestTable}</Button>
      </form>
    </DialogContent></Dialog>
  </section>;
}