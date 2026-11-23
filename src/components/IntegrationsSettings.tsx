import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Bike, Pause, Play, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

const PROVIDERS = [
  { id: "whatsapp", kind: "messaging", name: "WhatsApp Business", hint: "Verification codes, reward points and offers to diners", ref: "WhatsApp number (+971…)" },
  { id: "deliverect", kind: "delivery", name: "Deliverect", hint: "One link for Talabat, Deliveroo, Noon and Careem", ref: "Deliverect location ID" },
  { id: "urbanpiper", kind: "delivery", name: "UrbanPiper", hint: "Aggregator middleware", ref: "Store ID" },
  { id: "talabat", kind: "delivery", name: "Talabat", hint: "Direct partner link", ref: "Talabat vendor ID" },
  { id: "deliveroo", kind: "delivery", name: "Deliveroo", hint: "Direct partner link", ref: "Deliveroo site ID" },
  { id: "noon", kind: "delivery", name: "Noon Food", hint: "Direct partner link", ref: "Noon outlet ID" },
  { id: "careem", kind: "delivery", name: "Careem Food", hint: "Direct partner link", ref: "Careem branch ID" },
  { id: "keeta", kind: "delivery", name: "Keeta", hint: "Direct partner link", ref: "Store ID" },
] as const;

type Row = { id: string; provider: string; status: string; external_ref: string | null; contact_email: string | null };
const STATUS: Record<string, string> = { requested: "Requested — we'll set it up", active: "Live", paused: "Paused" };

export function IntegrationsSettings({ restaurantId }: { restaurantId: string }) {
  const qc = useQueryClient();
  const key = ["integrations", restaurantId];
  const { data: rows = [] } = useQuery({ queryKey: key, queryFn: async () => {
    const { data, error } = await supabase.from("restaurant_integrations").select("id,provider,status,external_ref,contact_email").eq("restaurant_id", restaurantId);
    if (error) throw error; return data as Row[];
  } });
  const done = () => qc.invalidateQueries({ queryKey: key });
  const req = useMutation({ mutationFn: async (v: { provider: string; kind: string; ref: string; email: string }) => {
    const { error } = await supabase.from("restaurant_integrations").insert({ restaurant_id: restaurantId, provider: v.provider, kind: v.kind, external_ref: v.ref.trim() || null, contact_email: v.email.trim() || null });
    if (error) throw error;
  }, onSuccess: done });
  const upd = useMutation({ mutationFn: async (v: { id: string; status?: string; remove?: boolean }) => {
    const q = supabase.from("restaurant_integrations");
    const { error } = v.remove ? await q.delete().eq("id", v.id) : await q.update({ status: v.status! }).eq("id", v.id);
    if (error) throw error;
  }, onSuccess: done });
  const err = req.error ?? upd.error;

  return <div className="space-y-6">
    <p className="text-sm text-muted-foreground">Connect messaging and delivery platforms. You never paste passwords or API keys here — TableQR links each platform with you and switches it live once the partner approves it. Until then, keep entering delivery orders manually.</p>
    {err && <p role="alert" className="text-sm text-destructive">{err.message}</p>}
    {(["messaging", "delivery"] as const).map((kind) => <section key={kind} className="space-y-3">
      <h2 className="flex items-center gap-2 font-semibold">{kind === "messaging" ? <MessageCircle className="size-4" /> : <Bike className="size-4" />}{kind === "messaging" ? "Messaging" : "Delivery platforms"}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {PROVIDERS.filter((p) => p.kind === kind).map((p) => <ProviderCard key={p.id} p={p} row={rows.find((r) => r.provider === p.id)} busy={req.isPending || upd.isPending}
          onRequest={(ref, email) => req.mutate({ provider: p.id, kind: p.kind, ref, email })}
          onStatus={(id, status) => upd.mutate({ id, status })} onRemove={(id) => upd.mutate({ id, remove: true })} />)}
      </div>
    </section>)}
  </div>;
}

function ProviderCard({ p, row, busy, onRequest, onStatus, onRemove }: { p: (typeof PROVIDERS)[number]; row: Row | undefined; busy: boolean; onRequest: (ref: string, email: string) => void; onStatus: (id: string, s: string) => void; onRemove: (id: string) => void }) {
  const [ref, setRef] = useState(""); const [email, setEmail] = useState("");
  return <div className="space-y-3 rounded-xl border border-border bg-card p-4">
    <div className="flex items-start justify-between gap-2">
      <div><p className="font-semibold">{p.name}</p><p className="text-xs text-muted-foreground">{p.hint}</p></div>
      {row && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${row.status === "active" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>{STATUS[row.status]}</span>}
    </div>
    {row ? <div className="flex flex-wrap items-center gap-2 text-sm">
      {row.external_ref && <span className="text-muted-foreground">{row.external_ref}</span>}
      <span className="flex-1" />
      {row.status === "active" && <Button size="sm" variant="outline" disabled={busy} onClick={() => onStatus(row.id, "paused")}><Pause /> Pause</Button>}
      {row.status === "paused" && <Button size="sm" variant="outline" disabled={busy} onClick={() => onStatus(row.id, "requested")}><Play /> Resume</Button>}
      {row.status !== "active" && <Button size="sm" variant="ghost" disabled={busy} aria-label={`Remove ${p.name}`} onClick={() => onRemove(row.id)}><Trash2 /></Button>}
    </div> : <div className="space-y-2">
      <Input placeholder={p.ref} value={ref} maxLength={120} onChange={(e) => setRef(e.target.value)} />
      <Input type="email" placeholder="Contact email for setup" value={email} maxLength={200} onChange={(e) => setEmail(e.target.value)} />
      <Button size="sm" className="w-full" disabled={busy} onClick={() => onRequest(ref, email)}>Request connection</Button>
    </div>}
  </div>;
}
