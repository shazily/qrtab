import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { takeMenuFiles } from "@/lib/pending-menu-files";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Camera, FileUp, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PublicShell } from "@/components/PublicChrome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { claimMenuImport, extractMenu } from "@/lib/menu-import.functions";
import { IMPORT_MIME, MAX_IMPORT_FILES, type ImportedMenu } from "@/lib/menu-import";

export const Route = createFileRoute("/setup")({
  head: () => ({ meta: [
    { title: "Create your restaurant in 30 seconds — TableQR" },
    { name: "description", content: "Upload a photo or PDF of your menu. TableQR's AI builds your digital menu, tables and QR codes instantly." },
    { property: "og:title", content: "Create your restaurant in 30 seconds — TableQR" },
    { property: "og:description", content: "Upload your menu; AI builds your QR ordering restaurant instantly." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: SetupPage,
});

type Draft = { importId: string; claimToken: string; menu: ImportedMenu };
const DRAFT_KEY = "tableqr:menu-draft";

async function toPayload(file: File) {
  let blob: Blob = file;
  if (file.type.startsWith("image/")) {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.82));
  }
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { name: file.name, type: file.type.startsWith("image/") ? "image/jpeg" : file.type, data: btoa(bin) };
}

function SetupPage() {
  const extract = useServerFn(extractMenu);
  const claim = useServerFn(claimMenuImport);
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState<"" | "reading" | "creating">("");
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [name, setName] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const saved = localStorage.getItem(DRAFT_KEY);
    if (saved) try { const d = JSON.parse(saved) as Draft; setDraft(d); setName(d.menu.restaurant_name ?? ""); } catch { /* ignore */ }
    const handed = takeMenuFiles();
    if (handed.length) { setFiles(handed); void read(handed); }
    supabase.auth.getUser().then(({ data }) => setSignedIn(!!data.user));
  }, []);
  useEffect(() => { if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); }, [draft]);

  const addFiles = (list: FileList | null) => {
    const ok = Array.from(list ?? []).filter((f) => (IMPORT_MIME as readonly string[]).includes(f.type));
    setFiles((p) => [...p, ...ok].slice(0, MAX_IMPORT_FILES));
  };

  async function read(list: File[] = files) {
    setError(""); setBusy("reading");
    try {
      const payload = await Promise.all(list.map(toPayload));
      const res = await extract({ data: { files: payload } });
      setDraft(res); setName(res.menu.restaurant_name ?? "");
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(""); }
  }

  const edit = (fn: (m: ImportedMenu) => void) => setDraft((d) => { if (!d) return d; const m = structuredClone(d.menu); fn(m); return { ...d, menu: m }; });

  async function create() {
    if (!draft) return;
    setError(""); setNotice(""); setBusy("creating");
    try {
      if (!signedIn) {
        const up = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/setup` } });
        if (up.error && /registered|exists/i.test(up.error.message)) {
          const si = await supabase.auth.signInWithPassword({ email, password });
          if (si.error) throw si.error;
        } else if (up.error) throw up.error;
        else if (!up.data.session) { setNotice("Check your email to confirm your account, then come back here — your menu is saved."); return; }
        setSignedIn(true);
      }
      const res = await claim({ data: { importId: draft.importId, claimToken: draft.claimToken, restaurantName: name, menu: draft.menu } });
      localStorage.removeItem(DRAFT_KEY);
      navigate({ to: "/admin/$restaurantId/setup", params: { restaurantId: res.restaurantId } });
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(""); }
  }

  const dishes = draft?.menu.categories.reduce((n, c) => n + c.items.length, 0) ?? 0;
  const flagged = draft?.menu.categories.reduce((n, c) => n + c.items.filter((i) => i.needs_review).length, 0) ?? 0;

  return (
    <PublicShell>
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10">
        <p className="flex items-center gap-2 text-sm font-semibold text-primary"><Sparkles className="h-4 w-4" /> AI menu setup</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold sm:text-4xl">Create your restaurant in 30 seconds</h1>
        <p className="mt-2 text-lg text-muted-foreground">Upload photos or a PDF of your menu. We build your dishes, prices, tables and QR codes.</p>

        {!draft && (
          <section className="mt-8 rounded-2xl border-2 border-dashed border-border bg-card p-6 text-center"
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
            <input ref={input} type="file" multiple accept={IMPORT_MIME.join(",")} className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            <div className="flex flex-wrap justify-center gap-3">
              <Button size="lg" onClick={() => input.current?.click()}><Camera className="mr-2 h-5 w-5" /> Take or choose photos</Button>
              <Button size="lg" variant="outline" onClick={() => input.current?.click()}><FileUp className="mr-2 h-5 w-5" /> Upload PDF</Button>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">Up to {MAX_IMPORT_FILES} pages · JPG, PNG, WebP or PDF</p>
            {files.length > 0 && (
              <ul className="mx-auto mt-5 max-w-md space-y-2 text-left">
                {files.map((f, i) => (
                  <li key={i} className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-sm">
                    <span className="truncate">{f.name}</span>
                    <button aria-label="Remove file" onClick={() => setFiles((p) => p.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4 text-muted-foreground" /></button>
                  </li>
                ))}
              </ul>
            )}
            {files.length > 0 && (
              <Button size="lg" className="mt-5" disabled={!!busy} onClick={() => void read()}>
                {busy ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Reading your menu…</> : <><Sparkles className="mr-2 h-5 w-5" /> Build my menu</>}
              </Button>
            )}
          </section>
        )}

        {draft && (
          <section className="mt-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4 shadow-sm">
              <p className="text-base"><b>{dishes}</b> dishes in <b>{draft.menu.categories.length}</b> categories
                {flagged > 0 && <span className="ml-2 inline-flex items-center gap-1 text-destructive"><AlertTriangle className="h-4 w-4" /> {flagged} need a check</span>}</p>
              <Button variant="ghost" onClick={() => { localStorage.removeItem(DRAFT_KEY); setDraft(null); setFiles([]); }}>Start over</Button>
            </div>
            {draft.menu.warnings.length > 0 && <ul className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">{draft.menu.warnings.map((w, i) => <li key={i}>• {w}</li>)}</ul>}

            {draft.menu.categories.map((c, ci) => (
              <div key={ci} className="rounded-2xl border border-border bg-card p-4">
                <Input className="mb-3 font-serif text-lg font-semibold" value={c.name} onChange={(e) => edit((m) => { m.categories[ci]!.name = e.target.value; })} />
                <div className="space-y-2">
                  {c.items.map((it, ii) => (
                    <div key={ii} className={`grid grid-cols-[1fr_6rem_auto] items-center gap-2 rounded-lg p-1 ${it.needs_review ? "bg-destructive/10" : ""}`}>
                      <div>
                        <Input value={it.name} onChange={(e) => edit((m) => { m.categories[ci]!.items[ii]!.name = e.target.value; })} />
                        {(it.variants.length > 0 || it.review_reason) && <p className="mt-1 px-1 text-xs text-muted-foreground">
                          {it.variants.map((v) => `${v.name} ${v.price ?? "?"}`).join(" · ")}{it.review_reason && <span className="text-destructive"> {it.review_reason}</span>}</p>}
                      </div>
                      <Input inputMode="decimal" aria-label="Price" value={it.price ?? ""} placeholder="Price"
                        onChange={(e) => edit((m) => { const n = Number(e.target.value); const x = m.categories[ci]!.items[ii]!; x.price = e.target.value && Number.isFinite(n) ? n : null; x.needs_review = x.price == null; x.review_reason = x.price == null ? "price missing" : null; })} />
                      <button aria-label="Remove dish" onClick={() => edit((m) => { m.categories[ci]!.items.splice(ii, 1); })}><Trash2 className="h-4 w-4 text-muted-foreground" /></button>
                    </div>
                  ))}
                  <Button variant="ghost" size="sm" onClick={() => edit((m) => { m.categories[ci]!.items.push({ name: "New dish", description: null, price: null, variants: [], is_veg: false, is_spicy: false, needs_review: true, review_reason: "price missing" }); })}><Plus className="mr-1 h-4 w-4" /> Add dish</Button>
                </div>
              </div>
            ))}

            <div className="sticky bottom-4 space-y-3 rounded-2xl bg-card p-5 shadow-lg ring-1 ring-border">
              <h2 className="font-serif text-xl font-semibold">Save & go live</h2>
              <Input placeholder="Restaurant name" value={name} onChange={(e) => setName(e.target.value)} />
              {!signedIn && <div className="grid gap-3 sm:grid-cols-2">
                <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
                <Input type="password" placeholder="Password (8+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>}
              <p className="text-sm text-muted-foreground">Includes 10 tables with QR codes, AED pricing and 5% UAE VAT. Dishes without a price stay hidden until you add one.</p>
              <Button size="lg" className="w-full" disabled={!!busy || !name.trim() || (!signedIn && (!email.includes("@") || password.length < 8))} onClick={create}>
                {busy === "creating" ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Creating your restaurant…</> : "Create my restaurant"}
              </Button>
              {notice && <p className="text-sm font-medium text-primary">{notice}</p>}
            </div>
          </section>
        )}
        {error && <p role="alert" className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm font-medium text-destructive">{error}</p>}
      </main>
    </PublicShell>
  );
}
