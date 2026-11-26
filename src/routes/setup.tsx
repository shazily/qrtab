import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { takeMenuFiles } from "@/lib/pending-menu-files";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, Camera, Check, FileUp, Loader2, Plus, Sparkles, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PublicShell } from "@/components/PublicChrome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { claimMenuImport, extractMenu } from "@/lib/menu-import.functions";
import { MENU_FILE_ACCEPT, isSupportedMenuFile, MAX_IMPORT_FILES, type ImportedMenu } from "@/lib/menu-import";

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

function isPdf(file: File) { return file.type === "application/pdf" || /\.pdf$/i.test(file.name); }
async function decodeImage(file: File): Promise<{ src: CanvasImageSource; w: number; h: number }> {
  try { const b = await createImageBitmap(file); return { src: b, w: b.width, h: b.height }; } catch { /* fall back */ }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("decode")); i.src = url; });
    return { src: img, w: img.naturalWidth, h: img.naturalHeight };
  } catch {
    throw new Error(`Could not read "${file.name}". Please take a clear photo or upload a JPG, PNG or PDF.`);
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

async function toPayload(file: File) {
  let blob: Blob = file;
  if (!isPdf(file)) {
    const { src, w, h } = await decodeImage(file);
    const scale = Math.min(1, 1800 / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
    c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height);
    blob = await new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error(`Could not process "${file.name}".`))), "image/jpeg", 0.85));
  }
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { name: file.name, type: isPdf(file) ? "application/pdf" : "image/jpeg", data: btoa(bin) };
}

type Stage = "menu" | "details" | "account";
const STEPS: { id: Stage; label: string }[] = [{ id: "menu", label: "Your menu" }, { id: "details", label: "Restaurant" }, { id: "account", label: "Go live" }];
const SUGGESTED = ["Café", "Levantine", "Indian", "Italian", "Grill", "Fast casual", "Bakery", "Fine dining"];
const MAGIC = ["Reading your pages…", "Finding dishes and categories…", "Parsing prices and portion sizes…", "Spotting veg and spicy dishes…", "Polishing your digital menu…"];

function SetupPage() {
  const extract = useServerFn(extractMenu);
  const claim = useServerFn(claimMenuImport);
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState<"" | "reading" | "creating">("");
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [stage, setStage] = useState<Stage>("menu");
  const [name, setName] = useState("");
  const [cuisine, setCuisine] = useState<string[]>([]);
  const [customCuisine, setCustomCuisine] = useState("");
  const [tables, setTables] = useState(10);
  const [signedIn, setSignedIn] = useState(false);
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [magicStep, setMagicStep] = useState(0);

  const adopt = (d: Draft) => { setDraft(d); setName(d.menu.restaurant_name ?? ""); setCuisine(d.menu.cuisine ?? []); setStage("menu"); };

  useEffect(() => {
    const handed = takeMenuFiles();
    if (handed.length) {
      // New upload wins: never flash an older saved menu over it.
      localStorage.removeItem(DRAFT_KEY);
      setFiles(handed); void read(handed);
    } else {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) try { adopt(JSON.parse(saved) as Draft); } catch { /* ignore */ }
    }
    supabase.auth.getUser().then(({ data }) => setSignedIn(!!data.user));
  }, []);
  useEffect(() => { if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); }, [draft]);
  // Advance the status line as reading proceeds; real completion replaces this view.
  useEffect(() => {
    if (busy !== "reading") return;
    setMagicStep(0);
    const t = setInterval(() => setMagicStep((n) => Math.min(n + 1, MAGIC.length - 1)), 3500);
    return () => clearInterval(t);
  }, [busy]);
  useEffect(() => { window.scrollTo({ top: 0, behavior: "smooth" }); }, [stage]);

  const addFiles = (list: FileList | null) => {
    const all = Array.from(list ?? []);
    const ok = all.filter(isSupportedMenuFile);
    if (all.length && !ok.length) { setError("Please choose a menu photo (JPG, PNG, WebP, HEIC) or a PDF."); return; }
    setError("");
    setFiles((p) => [...p, ...ok].slice(0, MAX_IMPORT_FILES));
  };

  async function read(list: File[] = files) {
    setError(""); setDraft(null); setStage("menu"); setBusy("reading");
    try {
      const payload = await Promise.all(list.map(toPayload));
      adopt(await extract({ data: { files: payload } }));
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
      const res = await claim({ data: { importId: draft.importId, claimToken: draft.claimToken, restaurantName: name, menu: draft.menu, cuisine, tableCount: tables } });
      localStorage.removeItem(DRAFT_KEY);
      navigate({ to: "/admin/$restaurantId/setup", params: { restaurantId: res.restaurantId } });
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(""); }
  }

  const dishes = draft?.menu.categories.reduce((n, c) => n + c.items.length, 0) ?? 0;
  const flagged = draft?.menu.categories.reduce((n, c) => n + c.items.filter((i) => i.needs_review).length, 0) ?? 0;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "your-restaurant";
  const toggleCuisine = (c: string) => setCuisine((p) => p.includes(c) ? p.filter((x) => x !== c) : [...p, c].slice(0, 5));
  const stageIdx = STEPS.findIndex((s) => s.id === stage);

  return (
    <PublicShell>
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10">
        {!draft && busy === "reading" ? (
          <section className="flex min-h-[60vh] flex-col items-center justify-center text-center" aria-live="polite">
            <div className="relative grid h-24 w-24 place-items-center rounded-full bg-primary/10">
              <span className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
              <Sparkles className="h-10 w-10 text-primary" />
            </div>
            <h1 className="mt-8 font-serif text-3xl font-semibold">Turning your menu into magic</h1>
            <p className="mt-3 text-lg text-muted-foreground">{MAGIC[magicStep]}</p>
            <ul className="mt-8 space-y-2 text-left text-sm">
              {MAGIC.map((m, i) => (
                <li key={m} className={`flex items-center gap-2 ${i <= magicStep ? "text-foreground" : "text-muted-foreground/50"}`}>
                  {i < magicStep ? <Check className="h-4 w-4 text-primary" /> : i === magicStep ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : <span className="h-4 w-4" />}{m}
                </li>
              ))}
            </ul>
            <p className="mt-8 text-sm text-muted-foreground">{files.length} page{files.length === 1 ? "" : "s"} · usually under a minute</p>
          </section>
        ) : !draft ? (
          <>
            <p className="flex items-center gap-2 text-sm font-semibold text-primary"><Sparkles className="h-4 w-4" /> AI menu setup</p>
            <h1 className="mt-2 font-serif text-3xl font-semibold sm:text-4xl">See your menu go digital</h1>
            <p className="mt-2 text-lg text-muted-foreground">Upload photos or a PDF of your menu. No account needed until you're happy with it.</p>
            <section className="mt-8 rounded-2xl border-2 border-dashed border-border bg-card p-6 text-center"
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
              <input ref={input} type="file" multiple accept={MENU_FILE_ACCEPT} className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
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
              {files.length > 0 && <Button size="lg" className="mt-5" onClick={() => void read()}><Sparkles className="mr-2 h-5 w-5" /> Build my menu</Button>}
            </section>
          </>
        ) : (
          <>
            <ol className="mb-8 flex items-center gap-2 text-sm">
              {STEPS.map((s, i) => (
                <li key={s.id} className="flex flex-1 items-center gap-2">
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${i < stageIdx ? "bg-primary text-primary-foreground" : i === stageIdx ? "bg-primary/15 text-primary ring-2 ring-primary" : "bg-muted text-muted-foreground"}`}>
                    {i < stageIdx ? <Check className="h-4 w-4" /> : i + 1}</span>
                  <span className={`hidden sm:inline ${i === stageIdx ? "font-semibold" : "text-muted-foreground"}`}>{s.label}</span>
                  {i < STEPS.length - 1 && <span className="h-px flex-1 bg-border" />}
                </li>
              ))}
            </ol>

            {stage === "menu" && (
              <section className="space-y-6">
                <div>
                  <h1 className="font-serif text-3xl font-semibold">Here's your digital menu ✨</h1>
                  <p className="mt-1 text-muted-foreground">Check names and prices, fix anything highlighted, then confirm.</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4 shadow-sm">
                  <p className="text-base"><b>{dishes}</b> dishes in <b>{draft.menu.categories.length}</b> categories
                    {flagged > 0 && <span className="ml-2 inline-flex items-center gap-1 text-destructive"><AlertTriangle className="h-4 w-4" /> {flagged} need a check</span>}</p>
                  <Button variant="ghost" onClick={() => { localStorage.removeItem(DRAFT_KEY); setDraft(null); setFiles([]); }}>Start over</Button>
                </div>
                {draft.menu.warnings.length > 0 && <ul className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">{draft.menu.warnings.map((w, i) => <li key={i}>• {w}</li>)}</ul>}
                {draft.menu.categories.map((c, ci) => (
                  <div key={ci} className="rounded-2xl border border-border bg-card p-4">
                    <div className="mb-3 flex items-center gap-2">
                      <Input className="font-serif text-lg font-semibold" value={c.name} onChange={(e) => edit((m) => { m.categories[ci]!.name = e.target.value; })} />
                      <button aria-label="Remove category" onClick={() => edit((m) => { m.categories.splice(ci, 1); })}><Trash2 className="h-4 w-4 text-muted-foreground" /></button>
                    </div>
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
                <Button variant="outline" onClick={() => edit((m) => { m.categories.push({ name: "New category", items: [] }); })}><Plus className="mr-1 h-4 w-4" /> Add category</Button>
                <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4 shadow-lg ring-1 ring-border">
                  <p className="text-sm text-muted-foreground">{flagged > 0 ? "Dishes without a price stay hidden until you add one." : "Looking good!"}</p>
                  <Button size="lg" disabled={!dishes} onClick={() => setStage("details")}>Confirm menu & continue →</Button>
                </div>
              </section>
            )}

            {stage === "details" && (
              <section className="space-y-6">
                <h1 className="font-serif text-3xl font-semibold">Tell us about your restaurant</h1>
                <div className="space-y-2 rounded-2xl border border-border bg-card p-5">
                  <label htmlFor="rname" className="font-semibold">Restaurant name</label>
                  <Input id="rname" placeholder="e.g. Zaatar House" value={name} onChange={(e) => setName(e.target.value)} />
                  <p className="text-sm text-muted-foreground">Your menu link: …/r/<b>{slug}</b></p>
                </div>
                <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
                  <p className="font-semibold">Cuisine</p>
                  <div className="flex flex-wrap gap-2">
                    {[...new Set([...cuisine, ...SUGGESTED])].map((c) => (
                      <button key={c} onClick={() => toggleCuisine(c)} aria-pressed={cuisine.includes(c)}
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm ${cuisine.includes(c) ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted"}`}>
                        {cuisine.includes(c) && <Check className="h-3.5 w-3.5" />}{c}</button>
                    ))}
                  </div>
                  <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = customCuisine.trim(); if (v && !cuisine.includes(v)) toggleCuisine(v); setCustomCuisine(""); }}>
                    <Input placeholder="Add your own" value={customCuisine} onChange={(e) => setCustomCuisine(e.target.value)} />
                    <Button type="submit" variant="outline">Add</Button>
                  </form>
                  {cuisine.length > 0 && <p className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">Selected: {cuisine.map((c) => <span key={c} className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5">{c}<button aria-label={`Remove ${c}`} onClick={() => toggleCuisine(c)}><X className="h-3 w-3" /></button></span>)}</p>}
                </div>
                <div className="space-y-2 rounded-2xl border border-border bg-card p-5">
                  <label htmlFor="tables" className="font-semibold">How many tables? <span className="text-primary">{tables}</span></label>
                  <input id="tables" type="range" min={1} max={20} value={tables} onChange={(e) => setTables(Number(e.target.value))} className="w-full accent-primary" />
                  <p className="text-sm text-muted-foreground">We'll create a QR code for each table. You can add more later. Prices in {draft.menu.currency} with 5% UAE VAT.</p>
                </div>
                <div className="flex justify-between gap-3">
                  <Button variant="ghost" onClick={() => setStage("menu")}><ArrowLeft className="mr-1 h-4 w-4" /> Back to menu</Button>
                  <Button size="lg" disabled={!name.trim()} onClick={() => setStage("account")}>Next: go live →</Button>
                </div>
              </section>
            )}

            {stage === "account" && (
              <section className="mx-auto max-w-lg space-y-6">
                <div className="rounded-2xl bg-primary/10 p-5">
                  <p className="text-sm font-semibold text-primary">Ready to launch</p>
                  <p className="mt-1 text-lg"><b>{name}</b> with <b>{dishes}</b> dishes in <b>{draft.menu.categories.length}</b> categories and <b>{tables}</b> table QR codes.</p>
                </div>
                <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
                  <h1 className="font-serif text-2xl font-semibold">{signedIn ? "Launch your restaurant" : "Create your account to save it"}</h1>
                  {!signedIn && <>
                    <Input type="email" autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
                    <Input type="password" autoComplete="new-password" placeholder="Password (8+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} />
                    <p className="text-xs text-muted-foreground">Already have an account? Enter your details and we'll sign you in.</p>
                  </>}
                  <Button size="lg" className="w-full" disabled={!!busy || !name.trim() || (!signedIn && (!email.includes("@") || password.length < 8))} onClick={create}>
                    {busy === "creating" ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Creating your restaurant…</> : "Launch restaurant"}
                  </Button>
                  {notice && <p className="text-sm font-medium text-primary">{notice}</p>}
                </div>
                <Button variant="ghost" onClick={() => setStage("details")}><ArrowLeft className="mr-1 h-4 w-4" /> Back</Button>
              </section>
            )}
          </>
        )}
        {error && <p role="alert" className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm font-medium text-destructive">{error}</p>}
      </main>
    </PublicShell>
  );
}
