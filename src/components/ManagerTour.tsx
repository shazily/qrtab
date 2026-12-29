import { useEffect, useState } from "react";
import { BarChart3, LayoutGrid, Menu, MonitorPlay, Plug, Printer, Search, Settings2, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const KEY = "tableqr-manager-tour-v2";
const STEPS = [
  { icon: Search, title: "New: get found on AI & Google", body: "Your menu can now be recommended when people ask AI where to eat. See how often AI reads it under Setup & admin → Get found on AI & Google." },
  { icon: Sparkles, title: "Welcome to your manager workspace", body: "A two-minute tour of everything you can run from here. You can reopen it any time with the Tour button at the top." },
  { icon: Menu, title: "The manager menu", body: "Every manager screen lives in the menu on the left. Use the panel button at the top-left to open or close it; on phones it opens as a drawer." },
  { icon: MonitorPlay, title: "Live order boards", body: "Live orders shows the waiter and kitchen boards side by side. Colours and pulsing icons show each status — waiting, preparing, ready, served — and update every few seconds." },
  { icon: LayoutGrid, title: "Tables view", body: "See at a glance which tables are ordering, being served, billed, ready to leave or free. Tap a count to filter. Large parties of 8+ are flagged, with today's bookings on top." },
  { icon: BarChart3, title: "Sales & analytics", body: "Daily sales, best-selling dishes, busiest hours, kitchen speed, cancellations, guest ratings and average order value — downloadable as a spreadsheet." },
  { icon: Settings2, title: "Admin & setup", body: "Setup & admin is the last menu item: branding, branches and printable table QR codes, menu builder, daily specials, chef's pairings, guest experience and staff invites." },
  { icon: ShieldCheck, title: "Security & roles", body: "Each person signs in with their own account. Managers see everything; kitchen, waiter and front desk only see their own screens. Every status change is logged with who did it and when." },
  { icon: Printer, title: "Printing", body: "Waiters, kitchen and front desk can print any order ticket from their boards using the device's normal print dialog — any receipt or office printer works. Printed tickets are marked on every screen." },
  { icon: Plug, title: "Integrations", body: "Tickets are formatted for entry into your till or POS. Direct POS, payment and SMS connections can be added later — ask us which systems you use." },
];

export function ManagerTour({ openSignal }: { openSignal: number }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  useEffect(() => {
    try { if (!localStorage.getItem(KEY)) setOpen(true); } catch { /* storage unavailable */ }
  }, []);
  useEffect(() => { if (openSignal > 0) { setStep(0); setOpen(true); } }, [openSignal]);
  function close() {
    setOpen(false);
    try { localStorage.setItem(KEY, "done"); } catch { /* ignore */ }
  }
  const s = STEPS[step]!;
  const last = step === STEPS.length - 1;
  return (
    <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : close())}>
      <DialogContent className="max-w-md">
        <div className="grid size-14 place-items-center rounded-full bg-primary/10 text-primary"><s.icon className="size-7" /></div>
        <DialogTitle className="text-xl">{s.title}</DialogTitle>
        <DialogDescription className="text-base leading-relaxed">{s.body}</DialogDescription>
        <div className="flex gap-1.5" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
          {STEPS.map((_, i) => (
            <button key={i} aria-label={`Go to step ${i + 1}`} onClick={() => setStep(i)} className={`h-2 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`} />
          ))}
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" className="h-12" onClick={close}>Skip tour</Button>
          <div className="flex gap-2">
            {step > 0 && <Button variant="outline" className="h-12" onClick={() => setStep(step - 1)}>Back</Button>}
            <Button className="h-12" onClick={() => (last ? close() : setStep(step + 1))}>{last ? "Start managing" : "Next"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
