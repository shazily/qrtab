import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { MapPin, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { StaffShell, Card } from "@/components/StaffShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useMyAccess } from "@/components/useMyAccess";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getCateringEvents, saveCateringEvent } from "@/lib/manager.functions";
import { money, type Any } from "@/components/floor";

export const Route = createFileRoute("/_authenticated/admin/$restaurantId/events")({
  head: () => ({
    meta: [
      { title: "Events & catering · TableQR manager" },
      { name: "description", content: "Plan large orders, private events and catering jobs." },
      { property: "og:title", content: "Events & catering · TableQR manager" },
      { property: "og:description", content: "Every large order and catering event with its prep checklist." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Events,
});

type Status = "enquiry" | "confirmed" | "in_prep" | "done" | "cancelled";
const STATUS: Record<Status, { label: string; cls: string }> = {
  enquiry: { label: "Enquiry", cls: "bg-amber-100 text-amber-900" },
  confirmed: { label: "Confirmed", cls: "bg-sky-100 text-sky-900" },
  in_prep: { label: "In prep", cls: "bg-violet-100 text-violet-900" },
  done: { label: "Done", cls: "bg-emerald-100 text-emerald-900" },
  cancelled: { label: "Cancelled", cls: "bg-muted text-muted-foreground" },
};
const blank = { clientName: "", phone: "", eventAt: "", guests: 20, venue: "in_house" as "in_house" | "off_site", venueAddress: "", menuNotes: "", estimatedValue: 0, deposit: 0, checklistText: "" };

function Events() {
  const { restaurantId } = Route.useParams();
  const qc = useQueryClient();
  const load = useServerFn(getCateringEvents);
  const save = useServerFn(saveCateringEvent);
  const [open, setOpen] = useState(false);
  const { isManager } = useMyAccess(restaurantId);
  const [form, setForm] = useState(blank);
  const q = useQuery({ queryKey: ["catering", restaurantId], queryFn: () => load({ data: { restaurantId } }) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["catering", restaurantId] });

  const toPayload = (e: Any, patch: Partial<{ status: Status; checklist: { label: string; done: boolean }[] }>) => ({
    restaurantId, id: e.id, clientName: e.client_name, phone: e.phone, eventAt: e.event_at, guests: e.guests, venue: e.venue,
    venueAddress: e.venue_address, menuNotes: e.menu_notes, estimatedValue: Number(e.estimated_value), deposit: Number(e.deposit),
    checklist: e.checklist ?? [], status: e.status, ...patch,
  });
  const updateM = useMutation({
    mutationFn: (payload: Any) => save({ data: payload }),
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e.message),
  });
  const createM = useMutation({
    mutationFn: () => save({ data: {
      restaurantId, clientName: form.clientName, phone: form.phone, eventAt: form.eventAt, guests: Number(form.guests), venue: form.venue,
      venueAddress: form.venueAddress, menuNotes: form.menuNotes, estimatedValue: Number(form.estimatedValue), deposit: Number(form.deposit),
      checklist: form.checklistText.split("\n").map((l) => l.trim()).filter(Boolean).map((label) => ({ label, done: false })), status: "enquiry",
    } }),
    onSuccess: () => { toast.success("Event added"); setOpen(false); setForm(blank); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });

  const events = (q.data ?? []) as Any[];
  const upcoming = events.filter((e) => new Date(e.event_at).getTime() >= Date.now() - 86400000 && e.status !== "cancelled");
  const pipeline = upcoming.reduce((s, e) => s + Number(e.estimated_value), 0);
  const guests = upcoming.reduce((s, e) => s + e.guests, 0);

  return (
    <StaffShell title="Events & catering" subtitle="Large orders and events to plan" actions={isManager ? <Button className="h-11" onClick={() => setOpen(true)}><Plus /> New event</Button> : null}>
      {q.isError && <p role="alert" className="mb-4 text-sm text-muted-foreground">Events and catering are visible to managers and owners only.</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card><div className="text-sm text-muted-foreground">Upcoming events</div><div className="text-3xl font-bold">{upcoming.length}</div></Card>
        <Card><div className="text-sm text-muted-foreground">Guests to cater</div><div className="text-3xl font-bold">{guests}</div></Card>
        <Card><div className="text-sm text-muted-foreground">Expected value</div><div className="text-3xl font-bold">{money(pipeline)}</div></Card>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {events.length === 0 && <p className="text-sm text-muted-foreground">No events yet.</p>}
        {events.map((e) => {
          const list = (e.checklist ?? []) as { label: string; done: boolean }[];
          const done = list.filter((c) => c.done).length;
          const days = Math.ceil((new Date(e.event_at).getTime() - Date.now()) / 86400000);
          return (
            <Card key={e.id} className={e.status === "cancelled" ? "opacity-60" : ""}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-lg font-semibold">{e.client_name}</div>
                  <div className="text-sm text-muted-foreground">
                    {new Date(e.event_at).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    {days >= 0 && ` · in ${days} day${days === 1 ? "" : "s"}`}
                  </div>
                </div>
                <select
                  aria-label="Event status"
                  disabled={!isManager}
                  value={e.status}
                  onChange={(ev) => updateM.mutate(toPayload(e, { status: ev.target.value as Status }))}
                  className={`h-10 rounded-full border-0 px-3 text-sm font-semibold ${STATUS[e.status as Status]?.cls ?? ""}`}
                >
                  {(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
                </select>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5"><Users className="size-4" />{e.guests} guests</span>
                <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5"><MapPin className="size-4" />{e.venue === "off_site" ? e.venue_address ?? "Off-site" : "In restaurant"}</span>
                <span className="rounded-full bg-secondary px-2 py-0.5">{money(e.estimated_value)} · deposit {money(e.deposit)}</span>
              </div>
              {e.menu_notes && <p className="mt-3 text-sm">{e.menu_notes}</p>}
              {list.length > 0 && (
                <div className="mt-4">
                  <div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>Prep checklist</span><span>{done}/{list.length}</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${(done / list.length) * 100}%` }} /></div>
                  <ul className="mt-2 space-y-1">
                    {list.map((c, i) => (
                      <li key={i}>
                        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                          <Checkbox
                            checked={c.done}
                            onCheckedChange={(v) => updateM.mutate(toPayload(e, { checklist: list.map((x, j) => (j === i ? { ...x, done: !!v } : x)) }))}
                          />
                          <span className={c.done ? "text-muted-foreground line-through" : ""}>{c.label}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New event or large order</DialogTitle></DialogHeader>
          <form className="grid gap-3" onSubmit={(ev) => { ev.preventDefault(); createM.mutate(); }}>
            <Input required placeholder="Client / event name" value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <Input required type="number" min={1} placeholder="Guests" value={form.guests} onChange={(e) => setForm({ ...form, guests: Number(e.target.value) })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input required type="datetime-local" value={form.eventAt} onChange={(e) => setForm({ ...form, eventAt: e.target.value })} />
              <select value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value as typeof form.venue })} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                <option value="in_house">In restaurant</option>
                <option value="off_site">Off-site catering</option>
              </select>
            </div>
            {form.venue === "off_site" && <Input placeholder="Venue address" value={form.venueAddress} onChange={(e) => setForm({ ...form, venueAddress: e.target.value })} />}
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-muted-foreground">Estimated value (AED)<Input type="number" min={0} value={form.estimatedValue} onChange={(e) => setForm({ ...form, estimatedValue: Number(e.target.value) })} /></label>
              <label className="text-xs text-muted-foreground">Deposit (AED)<Input type="number" min={0} value={form.deposit} onChange={(e) => setForm({ ...form, deposit: Number(e.target.value) })} /></label>
            </div>
            <Textarea placeholder="Menu notes" value={form.menuNotes} onChange={(e) => setForm({ ...form, menuNotes: e.target.value })} />
            <Textarea placeholder="Prep checklist — one task per line" value={form.checklistText} onChange={(e) => setForm({ ...form, checklistText: e.target.value })} />
            <Button type="submit" className="h-12" disabled={createM.isPending}>Save event</Button>
          </form>
        </DialogContent>
      </Dialog>
    </StaffShell>
  );
}
