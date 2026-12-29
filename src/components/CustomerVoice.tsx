import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MessageSquare, RefreshCw, Star } from "lucide-react";
import { getCustomerVoice, setGoogleAutoSync } from "@/lib/feedback.functions";
import type { Feedback } from "@/lib/customer-feedback";
import { Button } from "./ui/button";
import { Switch } from "./ui/switch";
import { GOOGLE_SYNC_INTERVAL, googleSyncDue } from "@/lib/google-sync";

function Evidence({ reviews }: { reviews: Feedback[] }) {
  return <ul className="mt-3 space-y-3">{reviews.map((r) => <li key={r.id} className="border-l-2 border-border pl-3 text-sm"><p className="break-words">“{r.text}”</p><p className="mt-1 text-xs text-muted-foreground">{r.source === "google" ? "Google · " : "TableQR guest · "}{r.authorUrl?.startsWith("https://") ? <a href={r.authorUrl} target="_blank" rel="noopener noreferrer" className="underline">{r.author}</a> : r.author} {r.rating}★ · {new Date(r.date).toLocaleDateString()}</p></li>)}</ul>;
}

export function CustomerVoice({ restaurantId, days, branchId }: { restaurantId: string; days: number; branchId: string }) {
  const load = useServerFn(getCustomerVoice);
  const qc = useQueryClient();
  const saveSync = useServerFn(setGoogleAutoSync);
  const autoSync = useMutation({ mutationFn: (enabled: boolean) => saveSync({ data: { restaurantId, enabled } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["customer-voice", restaurantId] }) });
  const refresh = useMutation({ mutationFn: () => load({ data: { restaurantId, days, ...(branchId ? { branchId } : {}), refreshGoogle: true } }), onSuccess: (result) => qc.setQueryData(["customer-voice", restaurantId, days, branchId], result) });
  const q = useQuery({ queryKey: ["customer-voice", restaurantId, days, branchId], queryFn: () => load({ data: { restaurantId, days, ...(branchId ? { branchId } : {}) } }), staleTime: 300000, retry: false });
  const data = q.data;
  const refreshError = autoSync.error ?? refresh.error ?? q.error;
  const nextAttempt = data?.sync.lastAttempt ? new Date(Date.parse(data.sync.lastAttempt) + GOOGLE_SYNC_INTERVAL).toLocaleString() : null;
  const refreshReady = googleSyncDue(data?.sync.lastAttempt ?? null) && googleSyncDue(data?.google?.fetchedAt ?? null);
  const avg = data?.guest.length ? data.guest.reduce((sum, r) => sum + r.rating, 0) / data.guest.length : null;
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-xl font-semibold"><MessageSquare className="size-5 text-primary" />Voice of customer</h2><Button variant="outline" disabled={q.isFetching || refresh.isPending || !data?.canSync || !refreshReady} onClick={() => refresh.mutate()}><RefreshCw className={q.isFetching || refresh.isPending ? "animate-spin" : ""} />Refresh ratings</Button></div>
    {q.isLoading && <p className="text-sm text-muted-foreground">Loading customer feedback…</p>}
    {refreshError && <p role="alert" className="text-sm text-destructive">{refreshError.message}</p>}
    {data && <>
      <section className="rounded-xl border border-primary/20 bg-primary/5 p-4"><h3 className="flex items-center gap-2 text-lg font-semibold"><MessageSquare className="size-5 shrink-0 text-primary" aria-hidden="true" />Private guest feedback</h3><p className="mt-1 text-sm text-muted-foreground">Notes shared with your restaurant team, not posted to Google.</p><Evidence reviews={data.guest.filter((r) => r.text.trim())} />{!data.guest.some((r) => r.text.trim()) && <p className="mt-3 text-sm text-muted-foreground">No private notes in this date range.</p>}</section>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div><label htmlFor="google-daily-sync" className="font-semibold">Daily Google sync</label><p className="mt-1 text-sm text-muted-foreground">{data.sync.enabled ? "On" : "Off"}{nextAttempt ? ` · Next eligible refresh ${nextAttempt}` : " · No scheduled refresh yet"}</p></div>
        <Switch id="google-daily-sync" checked={data.sync.enabled} disabled={!data.canSync || autoSync.isPending || q.isFetching} onCheckedChange={(enabled) => autoSync.mutate(enabled)} />
        <p className="w-full text-sm text-muted-foreground">Google usage charges may apply. Up to five selected reviews per listing; not the complete review history.</p>
      </div>
      {data.linked && !data.canSync && <p className="text-sm text-muted-foreground">Your Google link is connected and works for guests. Rating sync needs a Place ID. <a href={data.listingUrl ?? undefined} target="_blank" rel="noopener noreferrer" className="underline">Open link</a></p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="border-t-2 border-primary py-4"><h3 className="font-semibold">TableQR guest ratings</h3><p className="mt-3 flex items-center gap-2 text-3xl font-semibold">{avg?.toFixed(1) ?? "—"}<Star className="size-6 text-primary" /></p><p className="mt-2 text-sm text-muted-foreground">{data.guest.length} ratings · Last {days} days · {branchId ? "Selected branch" : "All branches"}</p></section>
        <section className="border-t-2 border-secondary py-4"><h3 className="font-semibold">Google ratings</h3><p className="mt-3 flex items-center gap-2 text-3xl font-semibold">{data.google?.rating?.toFixed(1) ?? "—"}<Star className="size-6 text-secondary" /></p>{data.google ? <><p className="mt-2 text-sm text-muted-foreground">{data.google.count.toLocaleString()} lifetime ratings · {data.google.name}</p><p className="mt-1 text-xs text-muted-foreground">{data.google.address} · Snapshot {new Date(data.google.fetchedAt).toLocaleString()}</p>{data.google.url.startsWith("https://") && <a href={data.google.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm text-primary underline">View on Google Maps</a>}</> : <p className="mt-2 text-sm text-muted-foreground">{data.linked ? (data.canSync ? "Google snapshot unavailable." : "Google link connected. Ratings are not synced yet.") : "Select your Google listing in Setup & admin → Branding."}</p>}</section>
      </div>
      <p className="text-xs text-muted-foreground">Google provides up to five selected review snippets, not complete history. Its lifetime rating and linked location differ from date-filtered TableQR feedback. Snapshots refresh at most daily; themes reflect available comments only.</p>
      {data.googleError && <p role="alert" className="text-sm text-destructive">{data.googleError}</p>}
      <section><h3 className="text-lg font-semibold">Recurring themes & improvements</h3><div className="mt-4 grid gap-4 lg:grid-cols-2">{data.themes.map((t) => <article key={t.title} className="rounded-lg border border-border p-4"><h4 className="font-semibold">{t.title}</h4><p className="mt-1 text-xs text-muted-foreground">{t.mentions} mentions · {t.concerns} improvement signals · {t.guest} guest / {t.google} Google</p>{t.action ? <p className="mt-3 text-sm font-medium text-primary">{t.action}</p> : <p className="mt-3 text-xs text-muted-foreground">Not enough repeated improvement evidence yet.</p>}<Evidence reviews={t.evidence} /></article>)}</div>{!data.themes.length && <p className="mt-3 text-sm text-muted-foreground">No recurring themes identified in the available comments.</p>}</section>
      <section><h3 className="text-lg font-semibold">Dishes customers mention</h3><div className="mt-4 grid gap-4 lg:grid-cols-2">{data.dishes.map((d) => <article key={d.name} className="rounded-lg border border-border p-4"><h4 className="font-semibold">{d.name}</h4><p className="mt-1 text-xs text-muted-foreground">{d.mentions} mentions · {d.concerns} improvement signals</p>{d.action && <p className="mt-3 text-sm font-medium text-primary">{d.action}</p>}<Evidence reviews={d.evidence} /></article>)}</div>{!data.dishes.length && <p className="mt-3 text-sm text-muted-foreground">No menu dishes named in the available comments.</p>}</section>
      {data.google?.reviews.length ? <section><h3 className="text-lg font-semibold">Google review sample</h3><Evidence reviews={data.google.reviews} /></section> : null}
    </>}
  </div>;
}