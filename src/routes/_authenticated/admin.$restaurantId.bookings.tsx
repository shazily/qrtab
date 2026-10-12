import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Phone, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { StaffShell, Card } from "@/components/StaffShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useMyAccess } from "@/components/useMyAccess";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getBookings, saveBooking, setBookingStatus } from "@/lib/manager.functions";
import type { Any } from "@/components/floor";
import { useBranchPicker } from "./admin.$restaurantId.live";

export const Route = createFileRoute("/_authenticated/admin/$restaurantId/bookings")({
  head: () => ({
    meta: [
      { title: "Bookings & large parties · TableQR manager" },
      { name: "description", content: "Reservations and large groups arriving today and this week." },
      { property: "og:title", content: "Bookings & large parties · TableQR manager" },
      { property: "og:description", content: "Plan for every reservation and large party." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Bookings,
});

const STATUSES = ["expected", "arrived", "seated", "no_show", "cancelled"] as const;
const statusLabel: Record<string, string> = { expected: "Expected", arrived: "Arrived", seated: "Seated", no_show: "No-show", cancelled: "Cancelled" };
const kindLabel: Record<string, string> = { reservation: "Reservation", large_group: "Large group", event: "Event" };

const blank = { guestName: "", phone: "", partySize: 2, bookingAt: "", tablesNote: "", kind: "reservation" as "reservation" | "large_group" | "event", notes: "" };

function Bookings() {
  const { restaurantId } = Route.useParams();
  const { branchId, restaurant } = useBranchPicker(restaurantId);
  const qc = useQueryClient();
  const load = useServerFn(getBookings);
  const save = useServerFn(saveBooking);
  const setStatus = useServerFn(setBookingStatus);
  const [open, setOpen] = useState(false);
  const { isManager } = useMyAccess(restaurantId);
  const [form, setForm] = useState(blank);
  const q = useQuery({ queryKey: ["bookings", restaurantId], queryFn: () => load({ data: { restaurantId } }) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["bookings", restaurantId] });

  const saveM = useMutation({
    mutationFn: () => save({ data: { restaurantId, branchId: branchId || null, ...form, partySize: Number(form.partySize) } }),
    onSuccess: () => { toast.success("Booking saved"); setOpen(false); setForm(blank); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const statusM = useMutation({
    mutationFn: (v: { id: string; status: string }) => setStatus({ data: { restaurantId, ...v } }),
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e.message),
  });

  const all = (q.data ?? []) as Any[];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dayMs = 86400000;
  const groups = [
    { title: "Today", rows: all.filter((b) => { const t = new Date(b.booking_at).getTime(); return t >= today.getTime() && t < today.getTime() + dayMs; }) },
    { title: "This week", rows: all.filter((b) => { const t = new Date(b.booking_at).getTime(); return t >= today.getTime() + dayMs && t < today.getTime() + 7 * dayMs; }) },
    { title: "Later", rows: all.filter((b) => new Date(b.booking_at).getTime() >= today.getTime() + 7 * dayMs) },
  ];
  const largeToday = groups[0]!.rows.filter((b) => b.party_size >= 8 && b.status !== "cancelled");
  const guestsToday = groups[0]!.rows.filter((b) => !["cancelled", "no_show"].includes(b.status)).reduce((s, b) => s + b.party_size, 0);

  return (
    <StaffShell
      title="Bookings & large parties"
      subtitle={restaurant?.name}
      actions={isManager ? <Button className="h-11" onClick={() => setOpen(true)}><Plus /> New booking</Button> : <span className="text-sm text-muted-foreground">View only</span>}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Card><div className="text-sm text-muted-foreground">Bookings today</div><div className="text-3xl font-bold">{groups[0]!.rows.length}</div></Card>
        <Card><div className="text-sm text-muted-foreground">Guests expected today</div><div className="text-3xl font-bold">{guestsToday}</div></Card>
        <Card className={largeToday.length ? "border-primary bg-primary/5" : ""}><div className="text-sm text-muted-foreground">Large parties today (8+)</div><div className="text-3xl font-bold">{largeToday.length}</div></Card>
      </div>

      {groups.map((g) => (
        <section key={g.title} className="mt-6">
          <h2 className="mb-2 text-lg font-semibold">{g.title} <span className="text-sm font-normal text-muted-foreground">({g.rows.length})</span></h2>
          {g.rows.length === 0 ? <p className="text-sm text-muted-foreground">No bookings.</p> : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {g.rows.map((b) => (
                <Card key={b.id} className={`${b.party_size >= 8 ? "border-primary/60" : ""} ${["cancelled", "no_show"].includes(b.status) ? "opacity-60" : ""}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold">{b.guest_name}</div>
                      <div className="text-sm text-muted-foreground">
                        {new Date(b.booking_at).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </div>
                    </div>
                    <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-sm font-bold"><Users className="size-4" />{b.party_size}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1 text-xs">
                    <span className="rounded-full bg-secondary px-2 py-0.5">{kindLabel[b.kind] ?? b.kind}</span>
                    {b.tables_note && <span className="rounded-full bg-secondary px-2 py-0.5">{b.tables_note}</span>}
                    {b.phone && <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5"><Phone className="size-3" />{b.phone}</span>}
                  </div>
                  {b.notes && <p className="mt-2 text-sm">{b.notes}</p>}
                  <select
                    aria-label="Booking status"
                    disabled={!isManager}
                    value={b.status}
                    onChange={(e) => statusM.mutate({ id: b.id, status: e.target.value })}
                    className="mt-3 h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {STATUSES.map((s) => <option key={s} value={s}>{statusLabel[s]}</option>)}
                  </select>
                </Card>
              ))}
            </div>
          )}
        </section>
      ))}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New booking</DialogTitle></DialogHeader>
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); saveM.mutate(); }}>
            <Input required placeholder="Guest or group name" value={form.guestName} onChange={(e) => setForm({ ...form, guestName: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <Input required type="number" min={1} placeholder="Guests" value={form.partySize} onChange={(e) => setForm({ ...form, partySize: Number(e.target.value) })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input required type="datetime-local" value={form.bookingAt} onChange={(e) => setForm({ ...form, bookingAt: e.target.value })} />
              <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as typeof form.kind })} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                <option value="reservation">Reservation</option>
                <option value="large_group">Large group</option>
                <option value="event">Event</option>
              </select>
            </div>
            <Input placeholder="Tables (e.g. 9–11 joined)" value={form.tablesNote} onChange={(e) => setForm({ ...form, tablesNote: e.target.value })} />
            <Textarea placeholder="Notes — allergies, occasion, set menu…" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            <Button type="submit" className="h-12" disabled={saveM.isPending}>Save booking</Button>
          </form>
        </DialogContent>
      </Dialog>
    </StaffShell>
  );
}
